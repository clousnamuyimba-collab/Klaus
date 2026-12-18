"use server";

import { redirect } from "next/navigation";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth/rbac";
import { absoluteUrl, toMajorUnits } from "@/lib/utils";
import { getStripe, isStripeEnabled } from "@/lib/payments/stripe";
import { createFlutterwavePayment, isFlutterwaveEnabled } from "@/lib/payments/flutterwave";
import { siteConfig } from "@/config/site";

const inputSchema = z.object({
  kind: z.enum(["course", "plan"]),
  id: z.cuid(),
  provider: z.enum(["stripe", "flutterwave"]),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ]{9,15}$/, "Enter a valid phone number")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

async function stripeCustomerFor(user: { id: string; email: string; name: string | null; stripeCustomerId: string | null }) {
  if (user.stripeCustomerId) return user.stripeCustomerId;
  const customer = await getStripe().customers.create({ email: user.email, name: user.name ?? undefined, metadata: { userId: user.id } });
  await db.user.update({ where: { id: user.id }, data: { stripeCustomerId: customer.id } });
  return customer.id;
}

/**
 * Creates a PENDING payment and sends the learner to the provider's hosted
 * checkout. Access is granted only after the provider confirms payment
 * (webhook or verified success redirect).
 */
export async function startCheckout(formData: FormData): Promise<{ error: string }> {
  const parsed = inputSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid request." };
  const { kind, id, provider, phone } = parsed.data;
  const user = await assertUser();

  if (provider === "stripe" && !isStripeEnabled()) return { error: "Card payments are not available right now." };
  if (provider === "flutterwave" && !isFlutterwaveEnabled()) return { error: "Mobile Money is not available right now." };

  let url: string;

  if (kind === "course") {
    const course = await db.course.findFirst({
      where: { id, status: "PUBLISHED" },
      select: { id: true, slug: true, title: true, price: true, currency: true },
    });
    if (!course || course.price <= 0) return { error: "This course can't be purchased." };
    const owned = await db.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: id } },
      select: { status: true, source: true },
    });
    if (owned?.source === "PURCHASE" && owned.status !== "REFUNDED") redirect(`/learn/${course.slug}`);

    if (provider === "stripe") {
      const session = await getStripe().checkout.sessions.create({
        mode: "payment",
        customer: await stripeCustomerFor(user),
        client_reference_id: user.id,
        line_items: [
          {
            quantity: 1,
            price_data: { currency: course.currency.toLowerCase(), unit_amount: course.price, product_data: { name: course.title } },
          },
        ],
        metadata: { userId: user.id, courseId: course.id },
        success_url: absoluteUrl(`/checkout/success?provider=stripe&session_id={CHECKOUT_SESSION_ID}`),
        cancel_url: absoluteUrl(`/checkout/${course.id}?canceled=1`),
      });
      await db.payment.create({
        data: { userId: user.id, courseId: course.id, provider: "STRIPE", method: "CARD", providerRef: session.id, amount: course.price, currency: course.currency },
      });
      url = session.url!;
    } else {
      const txRef = `lh_${nanoid(16)}`;
      await db.payment.create({
        data: {
          userId: user.id,
          courseId: course.id,
          provider: "FLUTTERWAVE",
          method: "MOBILE_MONEY",
          providerRef: txRef,
          amount: course.price,
          currency: course.currency,
          phoneNumber: phone,
        },
      });
      url = await createFlutterwavePayment({
        txRef,
        amountMajor: toMajorUnits(course.price, course.currency),
        currency: course.currency,
        redirectUrl: absoluteUrl("/checkout/success?provider=flutterwave"),
        customer: { email: user.email, name: user.name, phone },
        title: siteConfig.name,
        description: course.title,
        meta: { userId: user.id, courseId: course.id },
      });
    }
  } else {
    const plan = await db.subscriptionPlan.findFirst({ where: { id, isActive: true } });
    if (!plan) return { error: "This plan isn't available." };

    if (provider === "stripe") {
      if (!plan.stripePriceId) return { error: "Card billing isn't set up for this plan yet." };
      const session = await getStripe().checkout.sessions.create({
        mode: "subscription",
        customer: await stripeCustomerFor(user),
        client_reference_id: user.id,
        line_items: [{ price: plan.stripePriceId, quantity: 1 }],
        subscription_data: { metadata: { userId: user.id, planId: plan.id } },
        metadata: { userId: user.id, planId: plan.id },
        success_url: absoluteUrl(`/checkout/success?provider=stripe&session_id={CHECKOUT_SESSION_ID}`),
        cancel_url: absoluteUrl("/pricing?canceled=1"),
      });
      url = session.url!;
    } else {
      const txRef = `lh_${nanoid(16)}`;
      await db.payment.create({
        data: {
          userId: user.id,
          provider: "FLUTTERWAVE",
          method: "MOBILE_MONEY",
          providerRef: txRef,
          amount: plan.price,
          currency: plan.currency,
          phoneNumber: phone,
          metadata: { planId: plan.id },
        },
      });
      url = await createFlutterwavePayment({
        txRef,
        amountMajor: toMajorUnits(plan.price, plan.currency),
        currency: plan.currency,
        redirectUrl: absoluteUrl("/checkout/success?provider=flutterwave"),
        customer: { email: user.email, name: user.name, phone },
        title: siteConfig.name,
        description: `${plan.name} (one ${plan.interval === "MONTH" ? "month" : "year"} of access)`,
        meta: { userId: user.id, planId: plan.id },
      });
    }
  }

  redirect(url);
}

/** Opens Stripe's customer portal so learners can update cards or cancel. */
export async function openBillingPortal() {
  const user = await assertUser();
  if (!user.stripeCustomerId || !isStripeEnabled()) redirect("/dashboard/billing");
  const session = await getStripe().billingPortal.sessions.create({
    customer: user.stripeCustomerId,
    return_url: absoluteUrl("/dashboard/billing"),
  });
  redirect(session.url);
}
