import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { CourseStatusBadge } from "@/components/studio/course-status-badge";
import { ActionButton } from "@/components/admin/action-button";
import { moderateCourse } from "@/server/actions/admin";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Courses · Admin" };
const STATUSES = ["ALL", "IN_REVIEW", "PUBLISHED", "DRAFT", "ARCHIVED"] as const;

export default async function AdminCoursesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: raw } = await searchParams;
  const status = STATUSES.find((s) => s === raw) ?? "ALL";
  const courses = await db.course.findMany({
    where: status === "ALL" ? {} : { status },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: { id: true, slug: true, title: true, status: true, enrollmentCount: true, instructor: { select: { name: true, email: true } } },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Courses</h1>
      <nav className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <Link key={s} href={s === "ALL" ? "?" : `?status=${s}`} className={cn("rounded-full border px-3 py-1 text-sm", s === status && "border-primary bg-primary/10 font-medium")}>
            {s === "ALL" ? "All" : s.replace("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
          </Link>
        ))}
      </nav>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <tbody>
            {courses.map((c) => (
              <tr key={c.id} className="border-b last:border-0">
                <td className="p-3">
                  <p className="font-medium">{c.title}</p>
                  <p className="text-xs text-muted-foreground">{c.instructor.name ?? c.instructor.email}</p>
                </td>
                <td className="p-3"><CourseStatusBadge status={c.status} /></td>
                <td className="p-3 text-right tabular-nums text-muted-foreground">{c.enrollmentCount} learners</td>
                <td className="space-x-2 p-3 text-right whitespace-nowrap">
                  <Link href={`/studio/courses/${c.id}`} className="text-primary hover:underline">Edit</Link>
                  {c.status !== "PUBLISHED" && <ActionButton action={moderateCourse.bind(null, c.id, "publish")} label="Publish" variant="default" success="Published" />}
                  {c.status === "IN_REVIEW" && <ActionButton action={moderateCourse.bind(null, c.id, "reject")} label="Send back" success="Sent back" />}
                  {c.status !== "ARCHIVED" && (
                    <ActionButton action={moderateCourse.bind(null, c.id, "archive")} label="Archive" variant="ghost" confirmText="Archive this course? It leaves the catalog; enrolled learners keep access." success="Archived" />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
