import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/admin/action-button";
import { markPaymentRefunded } from "@/server/actions/admin";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Payments · Admin" };

const VARIANT = { SUCCEEDED: "success", PENDING: "warning", FAILED: "destructive", REFUNDED: "secondary", PARTIALLY_REFUNDED: "secondary" } as const;

export default async function AdminPaymentsPage() {
  const payments = await db.payment.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      provider: true,
      method: true,
      providerRef: true,
      amount: true,
      currency: true,
      status: true,
      platformFee: true,
      phoneNumber: true,
      createdAt: true,
      user: { select: { email: true } },
      course: { select: { title: true } },
      subscription: { select: { plan: { select: { name: true } } } },
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Payments</h1>
      <p className="text-sm text-muted-foreground">
        Card refunds made in Stripe update here automatically. For Mobile Money, reverse the payment in Flutterwave first, then mark it refunded here to remove access.
      </p>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr className="border-b">
              <th className="p-3 font-medium">Date</th>
              <th className="p-3 font-medium">Customer</th>
              <th className="p-3 font-medium">Item</th>
              <th className="p-3 font-medium">Method</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 text-right font-medium">Amount</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className="border-b last:border-0">
                <td className="p-3 whitespace-nowrap text-muted-foreground">{p.createdAt.toLocaleDateString("en-GB")}</td>
                <td className="p-3">
                  {p.user.email}
                  {p.phoneNumber && <p className="text-xs text-muted-foreground">{p.phoneNumber}</p>}
                </td>
                <td className="p-3">{p.course?.title ?? p.subscription?.plan.name ?? "Subscription"}</td>
                <td className="p-3 whitespace-nowrap">
                  {p.provider === "STRIPE" ? "Stripe" : "Flutterwave"} · {p.method.replace("_", " ").toLowerCase()}
                  <p className="font-mono text-xs text-muted-foreground">{p.providerRef.slice(0, 18)}</p>
                </td>
                <td className="p-3"><Badge variant={VARIANT[p.status]}>{p.status.replace("_", " ").toLowerCase()}</Badge></td>
                <td className="p-3 text-right font-medium tabular-nums whitespace-nowrap">{formatPrice(p.amount, p.currency)}</td>
                <td className="p-3 text-right">
                  {p.status === "SUCCEEDED" && p.provider === "FLUTTERWAVE" && (
                    <ActionButton action={markPaymentRefunded.bind(null, p.id)} label="Mark refunded" variant="ghost" confirmText="Mark this payment refunded and remove the learner's access?" success="Marked refunded" />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {payments.length === 0 && <p className="p-5 text-sm text-muted-foreground">No payments yet.</p>}
      </div>
    </div>
  );
}
