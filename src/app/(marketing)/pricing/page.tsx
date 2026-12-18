import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Pricing", description: "Unlimited access to every Plus course." };

export default async function PricingPage() {
  const plans = await db.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { price: "asc" } });

  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <div className="mb-12 text-center">
        <h1 className="text-4xl font-bold tracking-tight">Learn without limits</h1>
        <p className="mt-3 text-lg text-muted-foreground">
          One subscription unlocks every course included in Plus. Or buy single courses — your choice.
        </p>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {plans.map((p, i) => (
          <div key={p.id} className={`flex flex-col rounded-2xl border bg-card p-8 ${i === plans.length - 1 ? "ring-2 ring-primary" : ""}`}>
            <p className="font-semibold">{p.name}</p>
            <p className="mt-3 text-4xl font-bold">
              {formatPrice(p.price, p.currency)}
              <span className="text-base font-normal text-muted-foreground">/{p.interval === "MONTH" ? "month" : "year"}</span>
            </p>
            {p.description && <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>}
            <ul className="my-6 flex-1 space-y-2 text-sm">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> {f}
                </li>
              ))}
            </ul>
            <Button size="lg" asChild>
              <Link href={`/checkout/plan/${p.id}`}>Get {p.name}</Link>
            </Button>
          </div>
        ))}
      </div>
      {plans.length === 0 && <p className="text-center text-muted-foreground">Subscriptions are coming soon.</p>}
    </div>
  );
}
