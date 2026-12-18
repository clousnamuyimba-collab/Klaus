import type { Metadata } from "next";
import Link from "next/link";
import { BookPlus, Star, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CourseThumbnail } from "@/components/catalog/course-thumbnail";
import { CourseStatusBadge } from "@/components/studio/course-status-badge";
import { requireRole } from "@/lib/auth/rbac";
import { getStudioCourses } from "@/server/queries/studio";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Instructor Studio" };

export default async function StudioHomePage() {
  const user = await requireRole("INSTRUCTOR");
  const courses = await getStudioCourses(user);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My courses</h1>
          <p className="text-muted-foreground">Build, publish and track your courses.</p>
        </div>
        <Button asChild>
          <Link href="/studio/new">
            <BookPlus /> New course
          </Link>
        </Button>
      </div>

      {courses.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-16 text-center">
          <BookPlus className="size-10 text-muted-foreground" />
          <p className="font-medium">Create your first course</p>
          <p className="max-w-sm text-sm text-muted-foreground">Start with a title. You can add modules, lessons, videos and quizzes next.</p>
          <Button asChild>
            <Link href="/studio/new">New course</Link>
          </Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {courses.map((c) => (
            <li key={c.id}>
              <Link href={`/studio/courses/${c.id}`} className="flex items-center gap-4 rounded-xl border p-3 transition hover:bg-accent/50">
                <CourseThumbnail title={c.title} imageUrl={c.imageUrl} className="w-32 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold">{c.title}</p>
                    <CourseStatusBadge status={c.status} />
                  </div>
                  <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" /> {c.enrollmentCount} learners
                    </span>
                    {c.ratingCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Star className="size-3.5" /> {c.avgRating.toFixed(1)}
                      </span>
                    )}
                    <span>{c.lessonCount} lessons</span>
                    <span>{formatPrice(c.price, c.currency)}</span>
                  </p>
                </div>
                <div className="hidden text-right text-sm sm:block">
                  <p className="text-muted-foreground">Your earnings</p>
                  <p className="font-semibold">
                    {c.revenue.length ? c.revenue.map((r) => formatPrice(r.amount, r.currency)).join(" + ") : "—"}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
