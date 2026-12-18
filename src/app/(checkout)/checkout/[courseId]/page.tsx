import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/rbac";
import { CourseThumbnail } from "@/components/catalog/course-thumbnail";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { isStripeEnabled } from "@/lib/payments/stripe";
import { isFlutterwaveEnabled } from "@/lib/payments/flutterwave";
import { mobileMoneyLabel } from "@/lib/payments/labels";
import { formatDuration, formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

type Props = { params: Promise<{ courseId: string }>; searchParams: Promise<{ canceled?: string }> };

export default async function CourseCheckoutPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const [{ courseId }, { canceled }] = await Promise.all([params, searchParams]);
  const course = await db.course.findFirst({
    where: { id: courseId, status: "PUBLISHED" },
    select: { id: true, slug: true, title: true, imageUrl: true, price: true, currency: true, lessonCount: true, durationSeconds: true, instructor: { select: { name: true } } },
  });
  if (!course) notFound();
  if (course.price === 0) redirect(`/courses/${course.slug}`);

  const owned = await db.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId } }, select: { source: true, status: true } });
  if (owned?.source === "PURCHASE" && owned.status !== "REFUNDED") redirect(`/learn/${course.slug}`);

  const price = formatPrice(course.price, course.currency);

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        <h1 className="text-3xl font-bold tracking-tight">Checkout</h1>
        {canceled && <p className="rounded-md bg-warning/15 px-3 py-2 text-sm">Payment was cancelled. You haven&apos;t been charged.</p>}
        <div className="rounded-xl border bg-background p-6">
          <CheckoutForm
            kind="course"
            id={course.id}
            priceLabel={price}
            stripeEnabled={isStripeEnabled()}
            flutterwaveEnabled={isFlutterwaveEnabled()}
            mobileMoneyLabel={mobileMoneyLabel(course.currency)}
          />
        </div>
      </div>
      <aside className="h-fit space-y-4 rounded-xl border bg-background p-5">
        <CourseThumbnail title={course.title} imageUrl={course.imageUrl} className="rounded-lg" />
        <div>
          <p className="font-semibold">{course.title}</p>
          <p className="text-sm text-muted-foreground">{course.instructor.name}</p>
        </div>
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          <li className="flex gap-2"><CheckCircle2 className="size-4 text-success" /> Lifetime access</li>
          <li className="flex gap-2"><CheckCircle2 className="size-4 text-success" /> {course.lessonCount} lessons · {formatDuration(course.durationSeconds)}</li>
          <li className="flex gap-2"><CheckCircle2 className="size-4 text-success" /> Certificate of completion</li>
        </ul>
        <div className="flex items-center justify-between border-t pt-4 font-semibold">
          <span>Total</span>
          <span className="text-xl">{price}</span>
        </div>
      </aside>
    </div>
  );
}
