import "server-only";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { getStripe } from "@/lib/payments/stripe";
import { methodFromFlutterwave, verifyFlutterwaveTransaction } from "@/lib/payments/flutterwave";
import { toMajorUnits } from "@/lib/utils";
import { extendSubscriptionAccess, fulfillPayment } from "./payments";

/**
 * Re-checks the transaction with Flutterwave and fulfils it only if the status,
 * amount and currency all match what we asked for. Used by the webhook and the
 * success page.
 */
export async function confirmFlutterwavePayment(txRef: string, userId?: string) {
  const payment = await db.payment.findUnique({ where: { providerRef: txRef } });
  if (!payment || payment.provider !== "FLUTTERWAVE") return { status: "unknown" as const };
  // From the success page, only the payer may trigger a check.
  if (userId && payment.userId !== userId) return { status: "unknown" as const };
  if (payment.status === "SUCCEEDED") return { status: "succeeded" as const, courseId: payment.courseId };

  const tx = await verifyFlutterwaveTransaction(txRef);
  const expected = toMajorUnits(payment.amount, payment.currency);
  if (tx.status === "successful" && tx.currency === payment.currency && tx.amount >= expected) {
    await fulfillPayment(txRef, {
      providerTransactionId: String(tx.id),
      method: methodFromFlutterwave(tx.payment_type),
      phoneNumber: tx.customer?.phone_number ?? null,
    });
    return { status: "succeeded" as const, courseId: payment.courseId };
  }
  if (tx.status === "failed") {
    await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
    return { status: "failed" as const };
  }
  return { status: "pending" as const };
}

const STATUS: Record<string, "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED" | "EXPIRED"> = {
  trialing: "TRIALING",
  active: "ACTIVE",
  past_due: "PAST_DUE",
  unpaid: "PAST_DUE",
  canceled: "CANCELED",
  incomplete_expired: "EXPIRED",
};

/** Mirrors a Stripe subscription into our table and extends course access to its period end. */
export async function syncSubscription(s: Stripe.Subscription) {
  const userId = s.metadata.userId;
  const planId = s.metadata.planId;
  const status = STATUS[s.status];
  const item = s.items.data[0];
  if (!userId || !planId || !status || !item) return null;

  const data = {
    status,
    currentPeriodStart: new Date(item.current_period_start * 1000),
    currentPeriodEnd: new Date(item.current_period_end * 1000),
    cancelAtPeriodEnd: s.cancel_at_period_end,
    canceledAt: s.canceled_at ? new Date(s.canceled_at * 1000) : null,
  };
  const sub = await db.subscription.upsert({
    where: { providerSubscriptionId: s.id },
    create: { userId, planId, provider: "STRIPE", providerSubscriptionId: s.id, ...data },
    update: data,
  });
  if (status === "ACTIVE" || status === "TRIALING") {
    await db.$transaction((tx) => extendSubscriptionAccess(tx, userId, data.currentPeriodEnd));
  }
  return sub;
}

/**
 * Called from the Stripe success redirect, so access appears immediately even
 * if the webhook hasn't arrived yet. Only acts on sessions belonging to `userId`.
 */
export async function confirmStripeSession(sessionId: string, userId: string) {
  const session = await getStripe().checkout.sessions.retrieve(sessionId);
  if (session.metadata?.userId !== userId) return { status: "unknown" as const };
  if (session.mode === "payment") {
    if (session.payment_status !== "paid") return { status: "pending" as const };
    const result = await fulfillPayment(session.id, {
      providerTransactionId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
      method: "CARD",
    });
    return { status: "succeeded" as const, courseId: result.payment.courseId };
  }
  if (session.mode === "subscription" && typeof session.subscription === "string") {
    await syncSubscription(await getStripe().subscriptions.retrieve(session.subscription));
    return { status: "succeeded" as const, courseId: null };
  }
  return { status: "pending" as const };
}
