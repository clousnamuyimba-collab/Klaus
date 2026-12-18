import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { getStripe } from "@/lib/payments/stripe";
import { fulfillPayment, refundPayment } from "@/server/services/payments";
import { syncSubscription } from "@/server/services/payment-confirmation";

/**
 * Stripe dashboard → Developers → Webhooks → https://<domain>/api/webhooks/stripe
 * Events: checkout.session.completed, invoice.paid, customer.subscription.updated,
 * customer.subscription.deleted, charge.refunded
 */
export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature || !secret) return NextResponse.json({ error: "Missing signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = await getStripe().webhooks.constructEventAsync(await req.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (await db.webhookEvent.findUnique({ where: { id: event.id } })) return NextResponse.json({ received: true });

  try {
    await handle(event);
  } catch (e) {
    console.error(`Stripe webhook ${event.type} failed`, e);
    // 500 → Stripe retries later. The event is not marked processed.
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }

  await db.webhookEvent.create({ data: { id: event.id, provider: "stripe", type: event.type } });
  return NextResponse.json({ received: true });
}

async function handle(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      if (session.mode === "payment" && session.payment_status === "paid") {
        await fulfillPayment(session.id, {
          providerTransactionId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
          method: "CARD",
        });
      }
      if (session.mode === "subscription" && typeof session.subscription === "string") {
        await syncSubscription(await getStripe().subscriptions.retrieve(session.subscription));
      }
      break;
    }
    case "invoice.paid": {
      const invoice = event.data.object;
      const subId = invoice.parent?.subscription_details?.subscription;
      const subscriptionId = typeof subId === "string" ? subId : subId?.id;
      if (!subscriptionId || !invoice.id) break;
      const sub = await syncSubscription(await getStripe().subscriptions.retrieve(subscriptionId));
      if (!sub) break;
      // Record the renewal as a payment (once per invoice).
      await db.payment.upsert({
        where: { providerRef: invoice.id },
        create: {
          userId: sub.userId,
          subscriptionId: sub.id,
          provider: "STRIPE",
          method: "CARD",
          providerRef: invoice.id,
          amount: invoice.amount_paid,
          currency: invoice.currency.toUpperCase(),
          status: "SUCCEEDED",
          platformFee: invoice.amount_paid,
          paidAt: new Date(),
        },
        update: {},
      });
      break;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncSubscription(event.data.object);
      break;
    case "charge.refunded": {
      const charge = event.data.object;
      const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      if (!pi) break;
      const payment = await db.payment.findFirst({ where: { providerTransactionId: pi }, select: { id: true } });
      if (payment) await refundPayment(payment.id, charge.amount_refunded >= charge.amount);
      break;
    }
  }
}
