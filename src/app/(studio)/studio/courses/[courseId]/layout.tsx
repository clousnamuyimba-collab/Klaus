import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/rbac";
import { CourseStatusBadge } from "@/components/studio/course-status-badge";
import { CourseTabs } from "@/components/studio/course-tabs";
import { PublishControls } from "@/components/studio/publish-controls";

type Props = { children: React.ReactNode; params: Promise<{ courseId: string }> };

export default async function CourseEditorLayout({ children, params }: Props) {
  const user = await requireRole("INSTRUCTOR");
  const { courseId } = await params;
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { id: true, slug: true, title: true, status: true, instructorId: true },
  });
  if (!course || (course.instructorId !== user.id && user.role !== "ADMIN")) notFound();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <CourseStatusBadge status={course.status} />
          </div>
          <h1 className="mt-1 truncate text-2xl font-bold tracking-tight">{course.title}</h1>
        </div>
        <PublishControls courseId={course.id} slug={course.slug} status={course.status} isAdmin={user.role === "ADMIN"} />
      </div>
      <CourseTabs courseId={course.id} />
      {children}
    </div>
  );
}
