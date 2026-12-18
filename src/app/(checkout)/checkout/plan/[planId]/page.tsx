import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { db } from "@/lib/db";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { isStripeEnabled } from "@/lib/payments/stripe";
import { isFlutterwaveEnabled } from "@/lib/payments/flutterwave";
import { mobileMoneyLabel } from "@/lib/payments/labels";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Subscribe", robots: { index: false } };

export default async function PlanCheckoutPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  const plan = await db.subscriptionPlan.findFirst({ where: { id: planId, isActive: true } });
  if (!plan) notFound();
  const price = formatPrice(plan.price, plan.currency);
  const per = plan.interval === "MONTH" ? "month" : "year";

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <h1 className="text-3xl font-bold tracking-tight">Subscribe to {plan.name}</h1>
        <div className="rounded-xl border bg-background p-6">
          <CheckoutForm
            kind="plan"
            id={plan.id}
            priceLabel={`${price}/${per}`}
            stripeEnabled={isStripeEnabled() && !!plan.stripePriceId}
            flutterwaveEnabled={isFlutterwaveEnabled()}
            mobileMoneyLabel={mobileMoneyLabel(plan.currency)}
          />
          <p className="mt-4 text-xs text-muted-foreground">
            Card subscriptions renew automatically until you cancel. Mobile Money payments give you one {per} of access and don&apos;t renew automatically.
          </p>
        </div>
      </div>
      <aside className="h-fit space-y-3 rounded-xl border bg-background p-5">
        <p className="font-semibold">{plan.name}</p>
        <p className="text-2xl font-bold">
          {price}
          <span className="text-sm font-normal text-muted-foreground">/{per}</span>
        </p>
        <ul className="space-y-1.5 text-sm">
          {plan.features.map((f) => (
            <li key={f} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> {f}</li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
