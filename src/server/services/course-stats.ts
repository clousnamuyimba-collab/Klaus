import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

/** Refreshes the cached lesson count and total duration shown in the catalog. */
export async function recomputeCourseContentStats(courseId: string, tx: Prisma.TransactionClient = db) {
  const agg = await tx.lesson.aggregate({
    where: { isPublished: true, module: { courseId, isPublished: true } },
    _count: { _all: true },
    _sum: { durationSeconds: true },
  });
  await tx.course.update({
    where: { id: courseId },
    data: { lessonCount: agg._count._all, durationSeconds: agg._sum.durationSeconds ?? 0 },
  });
}

/** Refreshes the cached average rating after a review changes. */
export async function recomputeCourseRating(courseId: string, tx: Prisma.TransactionClient = db) {
  const agg = await tx.review.aggregate({
    where: { courseId, isHidden: false },
    _avg: { rating: true },
    _count: { _all: true },
  });
  await tx.course.update({
    where: { id: courseId },
    data: { avgRating: agg._avg.rating ?? 0, ratingCount: agg._count._all },
  });
}
