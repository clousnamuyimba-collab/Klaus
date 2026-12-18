import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/rbac";
import { openBillingPortal } from "@/server/actions/checkout";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Billing" };

const PAYMENT_BADGE = {
  SUCCEEDED: { label: "Paid", variant: "success" },
  PENDING: { label: "Pending", variant: "warning" },
  FAILED: { label: "Failed", variant: "destructive" },
  REFUNDED: { label: "Refunded", variant: "secondary" },
  PARTIALLY_REFUNDED: { label: "Partly refunded", variant: "secondary" },
} as const;

export default async function BillingPage() {
  const user = await requireUser();
  const [subscription, payments] = await Promise.all([
    db.subscription.findFirst({
      where: { userId: user.id, currentPeriodEnd: { gt: new Date() } },
      orderBy: { currentPeriodEnd: "desc" },
      include: { plan: true },
    }),
    db.payment.findMany({
      where: { userId: user.id, status: { not: "PENDING" } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, amount: true, currency: true, status: true, method: true, createdAt: true, course: { select: { title: true } }, subscription: { select: { plan: { select: { name: true } } } } },
    }),
  ]);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">Billing</h1>

      <section className="rounded-xl border p-6">
        <h2 className="mb-3 font-semibold">Subscription</h2>
        {subscription ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-medium">{subscription.plan.name}</p>
              <p className="text-sm text-muted-foreground">
                {subscription.cancelAtPeriodEnd ? "Access until" : "Renews on"}{" "}
                {subscription.currentPeriodEnd.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
                {subscription.provider === "FLUTTERWAVE" && " · Mobile Money (prepaid)"}
              </p>
            </div>
            {subscription.provider === "STRIPE" ? (
              <form action={openBillingPortal}>
                <Button variant="outline">Manage subscription</Button>
              </form>
            ) : (
              <Button variant="outline" asChild>
                <Link href={`/checkout/plan/${subscription.planId}`}>Add more time</Link>
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">You don&apos;t have a subscription.</p>
            <Button asChild>
              <Link href="/pricing">See plans</Link>
            </Button>
          </div>
        )}
      </section>

      <section className="rounded-xl border">
        <h2 className="border-b p-5 font-semibold">Payment history</h2>
        {payments.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">No payments yet.</p>
        ) : (
          <table className="w-full text-sm">
            <tbody>
              {payments.map((p) => {
                const badge = PAYMENT_BADGE[p.status];
                return (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="p-4">
                      <p className="font-medium">{p.course?.title ?? p.subscription?.plan.name ?? "Subscription"}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · {p.method.replace("_", " ").toLowerCase()}
                      </p>
                    </td>
                    <td className="p-4"><Badge variant={badge.variant}>{badge.label}</Badge></td>
                    <td className="p-4 text-right font-medium tabular-nums">{formatPrice(p.amount, p.currency)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
