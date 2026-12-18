import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/rbac";
import { confirmFlutterwavePayment, confirmStripeSession } from "@/server/services/payment-confirmation";

export const metadata: Metadata = { title: "Payment status", robots: { index: false } };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ provider?: string; session_id?: string; tx_ref?: string; status?: string }> };

export default async function CheckoutSuccessPage({ searchParams }: Props) {
  const user = await requireUser();
  const sp = await searchParams;

  let result: { status: "succeeded" | "pending" | "failed" | "unknown"; courseId?: string | null } = { status: "unknown" };
  try {
    if (sp.provider === "stripe" && sp.session_id) result = await confirmStripeSession(sp.session_id, user.id);
    else if (sp.provider === "flutterwave" && sp.tx_ref) {
      result = sp.status === "cancelled" ? { status: "failed" } : await confirmFlutterwavePayment(sp.tx_ref, user.id);
    }
  } catch (e) {
    console.error("Payment confirmation failed", e);
    result = { status: "pending" };
  }

  const course = result.courseId ? await db.course.findUnique({ where: { id: result.courseId }, select: { slug: true, title: true } }) : null;

  return (
    <div className="mx-auto max-w-lg space-y-5 rounded-xl border bg-background p-8 text-center">
      {result.status === "succeeded" ? (
        <>
          <CheckCircle2 className="mx-auto size-14 text-success" />
          <h1 className="text-2xl font-bold">Payment successful</h1>
          <p className="text-muted-foreground">{course ? `You now have full access to “${course.title}”.` : "Your subscription is active."}</p>
          <Button size="lg" asChild>
            <Link href={course ? `/learn/${course.slug}` : "/courses"}>{course ? "Start learning" : "Browse courses"}</Link>
          </Button>
        </>
      ) : result.status === "failed" ? (
        <>
          <XCircle className="mx-auto size-14 text-destructive" />
          <h1 className="text-2xl font-bold">Payment didn&apos;t go through</h1>
          <p className="text-muted-foreground">You haven&apos;t been charged. You can try again with another method.</p>
          <Button variant="outline" asChild>
            <Link href="/courses">Back to courses</Link>
          </Button>
        </>
      ) : (
        <>
          <Clock className="mx-auto size-14 text-warning" />
          <h1 className="text-2xl font-bold">We&apos;re confirming your payment</h1>
          <p className="text-muted-foreground">
            Mobile Money payments can take a minute. You&apos;ll get access automatically as soon as it&apos;s confirmed — you can safely leave this page.
          </p>
          <Button variant="outline" asChild>
            <Link href="/dashboard">Go to My learning</Link>
          </Button>
        </>
      )}
    </div>
  );
}
