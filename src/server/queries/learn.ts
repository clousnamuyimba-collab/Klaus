import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/rbac";

/**
 * Everything the classroom needs to decide what this user may see.
 * Instructors (their own courses) and admins can preview any course, even
 * unpublished ones.
 */
export const getLearnContext = cache(async (courseSlug: string) => {
  const user = await getCurrentUser();
  if (!user) return null;

  const course = await db.course.findUnique({
    where: { slug: courseSlug },
    select: { id: true, slug: true, title: true, status: true, instructorId: true },
  });
  if (!course) return null;

  const canManage = user.role === "ADMIN" || course.instructorId === user.id;
  if (course.status !== "PUBLISHED" && !canManage) return null;

  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId: course.id } },
    select: { id: true, status: true, accessExpiresAt: true, lastLessonId: true, progressPercent: true },
  });
  const isEnrolled =
    !!enrollment &&
    (enrollment.status === "ACTIVE" || enrollment.status === "COMPLETED") &&
    (!enrollment.accessExpiresAt || enrollment.accessExpiresAt > new Date());

  return { user, course, enrollment: isEnrolled ? enrollment : null, isEnrolled, canManage, hasFullAccess: isEnrolled || canManage };
});

export async function getLessonForPlayer(lessonId: string, courseId: string) {
  return db.lesson.findFirst({
    where: { id: lessonId, isPublished: true, module: { courseId, isPublished: true } },
    select: {
      id: true,
      title: true,
      description: true,
      type: true,
      content: true,
      durationSeconds: true,
      isFreePreview: true,
      youtubeVideoId: true,
      moduleId: true,
      video: { select: { status: true, muxPlaybackId: true } },
      attachments: { select: { id: true, name: true, url: true, sizeBytes: true } },
    },
  });
}
