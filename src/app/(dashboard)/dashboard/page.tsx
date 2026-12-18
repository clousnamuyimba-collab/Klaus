import type { Metadata } from "next";
import Link from "next/link";
import { Award, BookOpen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CourseThumbnail } from "@/components/catalog/course-thumbnail";
import { requireUser } from "@/lib/auth/rbac";
import { getMyEnrollments } from "@/server/queries/dashboard";

export const metadata: Metadata = { title: "My learning" };

export default async function DashboardPage() {
  const user = await requireUser();
  const enrollments = await getMyEnrollments(user.id);
  const inProgress = enrollments.filter((e) => e.status === "ACTIVE");
  const completed = enrollments.filter((e) => e.status === "COMPLETED");

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Welcome back{user.name ? `, ${user.name.split(" ")[0]}` : ""}</h1>
        <p className="mt-1 text-muted-foreground">Pick up where you left off.</p>
      </div>

      {enrollments.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-16 text-center">
          <BookOpen className="size-10 text-muted-foreground" />
          <p className="font-medium">You haven&apos;t enrolled in any courses yet</p>
          <Button asChild>
            <Link href="/courses">Explore courses</Link>
          </Button>
        </div>
      ) : (
        <>
          <EnrollmentList title="In progress" items={inProgress} />
          <EnrollmentList title="Completed" items={completed} />
        </>
      )}
    </div>
  );
}

function EnrollmentList({ title, items }: { title: string; items: Awaited<ReturnType<typeof getMyEnrollments>> }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold">{title}</h2>
      <ul className="grid gap-4 md:grid-cols-2">
        {items.map((e) => (
          <li key={e.id} className="flex gap-4 rounded-xl border p-3">
            <CourseThumbnail title={e.course.title} imageUrl={e.course.imageUrl} className="w-36 shrink-0 rounded-lg" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Link href={`/learn/${e.course.slug}`} className="line-clamp-2 font-semibold hover:text-primary">
                {e.course.title}
              </Link>
              <p className="text-xs text-muted-foreground">{e.course.instructor.name}</p>
              <div className="mt-auto flex items-center gap-2">
                <Progress value={e.progressPercent} className="h-1.5" />
                <span className="text-xs font-medium tabular-nums">{e.progressPercent}%</span>
              </div>
              {e.certificate ? (
                <Badge variant="success">
                  <Award /> Certificate earned
                </Badge>
              ) : (
                <Link href={`/learn/${e.course.slug}`} className="text-sm font-medium text-primary hover:underline">
                  {e.progressPercent > 0 ? "Continue learning" : "Start course"}
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
