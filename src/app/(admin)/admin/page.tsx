import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { ActionButton } from "@/components/admin/action-button";
import { moderateCourse } from "@/server/actions/admin";
import { daysAgo, formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminOverviewPage() {
  const since = daysAgo(30);
  const [users, instructors, published, enrollments, recentEnrollments, revenue, pending] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { role: "INSTRUCTOR" } }),
    db.course.count({ where: { status: "PUBLISHED" } }),
    db.enrollment.count(),
    db.enrollment.count({ where: { enrolledAt: { gte: since } } }),
    db.payment.groupBy({ by: ["currency"], where: { status: "SUCCEEDED", paidAt: { gte: since } }, _sum: { amount: true, platformFee: true } }),
    db.course.findMany({
      where: { status: "IN_REVIEW" },
      orderBy: { updatedAt: "asc" },
      select: { id: true, slug: true, title: true, lessonCount: true, instructor: { select: { name: true, email: true } } },
    }),
  ]);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">Platform overview</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Users" value={users.toLocaleString()} hint={`${instructors} instructors`} />
        <Stat label="Published courses" value={published.toLocaleString()} />
        <Stat label="Enrollments" value={enrollments.toLocaleString()} hint={`${recentEnrollments} in the last 30 days`} />
        <Stat
          label="Sales, last 30 days"
          value={revenue.length ? revenue.map((r) => formatPrice(r._sum.amount ?? 0, r.currency)).join(" + ") : "—"}
          hint={revenue.length ? `Platform share ${revenue.map((r) => formatPrice(r._sum.platformFee ?? 0, r.currency)).join(" + ")}` : undefined}
        />
      </div>

      <section className="rounded-xl border">
        <h2 className="border-b p-5 font-semibold">Waiting for review ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">Nothing to review right now.</p>
        ) : (
          <ul className="divide-y">
            {pending.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{c.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {c.instructor.name ?? c.instructor.email} · {c.lessonCount} lessons
                  </p>
                </div>
                <Link href={`/learn/${c.slug}`} target="_blank" className="text-sm text-primary hover:underline">
                  Preview
                </Link>
                <ActionButton action={moderateCourse.bind(null, c.id, "reject")} label="Send back" success="Sent back to the instructor" />
                <ActionButton action={moderateCourse.bind(null, c.id, "publish")} label="Publish" variant="default" success="Course published" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
