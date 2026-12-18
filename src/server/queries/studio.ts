import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/rbac";

export async function getStudioCourses(user: CurrentUser) {
  const courses = await db.course.findMany({
    where: { instructorId: user.id },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      imageUrl: true,
      status: true,
      price: true,
      currency: true,
      enrollmentCount: true,
      avgRating: true,
      ratingCount: true,
      lessonCount: true,
      updatedAt: true,
    },
  });
  const revenue = await db.payment.groupBy({
    by: ["courseId", "currency"],
    where: { status: "SUCCEEDED", courseId: { in: courses.map((c) => c.id) } },
    _sum: { instructorEarning: true },
  });
  return courses.map((c) => ({
    ...c,
    avgRating: Number(c.avgRating),
    revenue: revenue.filter((r) => r.courseId === c.id).map((r) => ({ currency: r.currency, amount: r._sum.instructorEarning ?? 0 })),
  }));
}

export async function getCourseForEditing(courseId: string) {
  return db.course.findUnique({
    where: { id: courseId },
    include: {
      modules: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          title: true,
          description: true,
          isPublished: true,
          lessons: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              title: true,
              type: true,
              isPublished: true,
              isFreePreview: true,
              durationSeconds: true,
              youtubeVideoId: true,
              video: { select: { status: true } },
            },
          },
          quiz: { select: { id: true, isPublished: true, _count: { select: { questions: true } } } },
        },
      },
    },
  });
}

export type EditableCourse = NonNullable<Awaited<ReturnType<typeof getCourseForEditing>>>;

export async function getCategories() {
  return db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
}

export async function getLessonForEditing(lessonId: string) {
  return db.lesson.findUnique({
    where: { id: lessonId },
    include: {
      video: true,
      attachments: { orderBy: { createdAt: "asc" } },
      module: { select: { id: true, title: true, courseId: true } },
    },
  });
}

export async function getQuizForEditing(moduleId: string) {
  return db.module.findUnique({
    where: { id: moduleId },
    select: {
      id: true,
      title: true,
      courseId: true,
      quiz: {
        include: {
          questions: { orderBy: { position: "asc" }, include: { options: { orderBy: { position: "asc" } } } },
          _count: { select: { attempts: true } },
        },
      },
    },
  });
}
