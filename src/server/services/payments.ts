import "server-only";
import { db } from "@/lib/db";
import type { Prisma, PaymentMethod } from "@/generated/prisma/client";
import { splitRevenue } from "@/lib/analytics";

const DEFAULT_SHARE_BP = 7000;

/**
 * Marks a PENDING payment as paid and gives the learner what they bought.
 * Safe to call any number of times (webhook retries, the success page and the
 * webhook racing each other): only the first call does anything.
 */
export async function fulfillPayment(
  providerRef: string,
  details: { providerTransactionId?: string; method?: PaymentMethod; phoneNumber?: string | null } = {},
) {
  return db.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { providerRef },
      include: { course: { select: { id: true, instructor: { select: { instructorProfile: { select: { revenueShareBp: true } } } } } } },
    });
    if (!payment) throw new Error(`Unknown payment ${providerRef}`);

    // Atomically claim the payment; a concurrent second call sees count === 0.
    const split = payment.course
      ? splitRevenue(payment.amount, payment.course.instructor.instructorProfile?.revenueShareBp ?? DEFAULT_SHARE_BP)
      : { instructorEarning: 0, platformFee: payment.amount };
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: {
        status: "SUCCEEDED",
        paidAt: new Date(),
        ...split,
        ...(details.providerTransactionId ? { providerTransactionId: details.providerTransactionId } : {}),
        ...(details.method ? { method: details.method } : {}),
        ...(details.phoneNumber ? { phoneNumber: details.phoneNumber } : {}),
      },
    });
    if (claimed.count === 0) return { alreadyProcessed: true, payment };

    if (payment.courseId) {
      await grantCourseAccess(tx, payment.userId, payment.courseId, payment.id);
    } else {
      const planId = (payment.metadata as { planId?: string } | null)?.planId;
      if (planId) await grantPrepaidSubscription(tx, payment.userId, planId, payment.providerRef, payment.id);
    }
    return { alreadyProcessed: false, payment };
  });
}

async function grantCourseAccess(tx: Prisma.TransactionClient, userId: string, courseId: string, paymentId: string) {
  const existing = await tx.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } }, select: { id: true } });
  await tx.enrollment.upsert({
    where: { userId_courseId: { userId, courseId } },
    create: { userId, courseId, source: "PURCHASE", paymentId },
    // A purchase upgrades a subscription/expired enrollment to permanent access.
    update: { status: "ACTIVE", source: "PURCHASE", accessExpiresAt: null, paymentId },
  });
  if (!existing) await tx.course.update({ where: { id: courseId }, data: { enrollmentCount: { increment: 1 } } });
}

/**
 * Mobile Money can't be charged automatically every month, so Flutterwave
 * subscriptions are prepaid: each payment adds one billing period of access.
 */
async function grantPrepaidSubscription(tx: Prisma.TransactionClient, userId: string, planId: string, txRef: string, paymentId: string) {
  const plan = await tx.subscriptionPlan.findUniqueOrThrow({ where: { id: planId } });
  const current = await tx.subscription.findFirst({
    where: { userId, provider: "FLUTTERWAVE", status: "ACTIVE", currentPeriodEnd: { gt: new Date() } },
    orderBy: { currentPeriodEnd: "desc" },
  });
  const start = current?.currentPeriodEnd ?? new Date();
  const end = new Date(start);
  if (plan.interval === "MONTH") end.setMonth(end.getMonth() + 1);
  else end.setFullYear(end.getFullYear() + 1);

  const sub = await tx.subscription.create({
    data: {
      userId,
      planId,
      provider: "FLUTTERWAVE",
      providerSubscriptionId: txRef,
      status: "ACTIVE",
      currentPeriodStart: start,
      currentPeriodEnd: end,
      cancelAtPeriodEnd: true,
    },
  });
  await tx.payment.update({ where: { id: paymentId }, data: { subscriptionId: sub.id } });
  await extendSubscriptionAccess(tx, userId, end);
}

/** Subscription-based enrollments last as long as the subscription period. */
export async function extendSubscriptionAccess(tx: Prisma.TransactionClient, userId: string, until: Date) {
  await tx.enrollment.updateMany({
    where: { userId, source: "SUBSCRIPTION", OR: [{ accessExpiresAt: null }, { accessExpiresAt: { lt: until } }] },
    data: { accessExpiresAt: until, status: "ACTIVE" },
  });
}

/** Full refund → access removed. Partial refund → access kept. */
export async function refundPayment(paymentId: string, full: boolean) {
  await db.$transaction(async (tx) => {
    const payment = await tx.payment.update({
      where: { id: paymentId },
      data: { status: full ? "REFUNDED" : "PARTIALLY_REFUNDED" },
      select: { enrollment: { select: { id: true } } },
    });
    if (full && payment.enrollment) {
      await tx.enrollment.update({ where: { id: payment.enrollment.id }, data: { status: "REFUNDED" } });
    }
  });
}
