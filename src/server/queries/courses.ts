import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { DURATION_BUCKETS, siteConfig } from "@/config/site";
import type { CatalogFilters } from "@/lib/validations/catalog";

/** Fields needed to render a course card. */
export const courseCardSelect = {
  id: true,
  slug: true,
  title: true,
  subtitle: true,
  imageUrl: true,
  level: true,
  price: true,
  currency: true,
  durationSeconds: true,
  lessonCount: true,
  enrollmentCount: true,
  avgRating: true,
  ratingCount: true,
  category: { select: { name: true, slug: true } },
  instructor: { select: { name: true } },
} satisfies Prisma.CourseSelect;

export type CourseCardData = Prisma.CourseGetPayload<{ select: typeof courseCardSelect }>;

function buildCatalogWhere(f: CatalogFilters): Prisma.CourseWhereInput {
  const and: Prisma.CourseWhereInput[] = [{ status: "PUBLISHED" }];

  if (f.q) {
    const contains = { contains: f.q, mode: "insensitive" as const };
    and.push({
      OR: [
        { title: contains },
        { subtitle: contains },
        { description: contains },
        { category: { name: contains } },
        { instructor: { name: contains } },
      ],
    });
  }
  if (f.category.length) and.push({ category: { slug: { in: f.category } } });
  if (f.level.length) and.push({ level: { in: f.level } });
  if (f.duration.length) {
    and.push({
      OR: f.duration.map((key) => {
        const { min, max } = DURATION_BUCKETS[key];
        return { durationSeconds: max === null ? { gte: min } : { gte: min, lt: max } };
      }),
    });
  }
  if (f.rating) and.push({ avgRating: { gte: f.rating } });
  if (f.price === "free") and.push({ price: 0 });
  if (f.price === "paid") and.push({ price: { gt: 0 } });

  return { AND: and };
}

function buildCatalogOrder(f: CatalogFilters): Prisma.CourseOrderByWithRelationInput[] {
  switch (f.sort) {
    case "rating":
      return [{ avgRating: "desc" }, { ratingCount: "desc" }];
    case "newest":
      return [{ publishedAt: "desc" }];
    case "popular":
    default:
      // "Relevance" without full-text search: popular courses first.
      return [{ enrollmentCount: "desc" }, { avgRating: "desc" }];
  }
}

export async function searchCourses(filters: CatalogFilters) {
  const where = buildCatalogWhere(filters);
  const pageSize = siteConfig.catalogPageSize;

  const [total, courses] = await db.$transaction([
    db.course.count({ where }),
    db.course.findMany({
      where,
      orderBy: buildCatalogOrder(filters),
      skip: (filters.page - 1) * pageSize,
      take: pageSize,
      select: courseCardSelect,
    }),
  ]);

  return { courses, total, page: filters.page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Categories with their number of published courses, for the filter sidebar. */
export const getCatalogCategories = cache(async () => {
  const categories = await db.category.findMany({
    orderBy: { name: "asc" },
    select: {
      name: true,
      slug: true,
      _count: { select: { courses: { where: { status: "PUBLISHED" } } } },
    },
  });
  return categories
    .filter((c) => c._count.courses > 0)
    .map((c) => ({ name: c.name, slug: c.slug, count: c._count.courses }));
});

export async function getFeaturedCourses(take = 8) {
  return db.course.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ enrollmentCount: "desc" }, { avgRating: "desc" }],
    take,
    select: courseCardSelect,
  });
}

// ── Course landing page ───────────────────────────────────────────────────

export const getCourseBySlug = cache(async (slug: string) => {
  return db.course.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: {
      category: { select: { name: true, slug: true } },
      instructor: {
        select: {
          id: true,
          name: true,
          imageUrl: true,
          instructorProfile: true,
        },
      },
      modules: {
        where: { isPublished: true },
        orderBy: { position: "asc" },
        select: {
          id: true,
          title: true,
          description: true,
          lessons: {
            where: { isPublished: true },
            orderBy: { position: "asc" },
            select: { id: true, title: true, type: true, durationSeconds: true, isFreePreview: true },
          },
          quiz: {
            where: { isPublished: true },
            select: { id: true, title: true, _count: { select: { questions: true } } },
          },
        },
      },
      attachments: {
        where: { lessonId: null },
        select: { id: true, name: true, url: true, sizeBytes: true },
      },
    },
  });
});

export type CourseDetail = NonNullable<Awaited<ReturnType<typeof getCourseBySlug>>>;

/** Learner statistics shown on the landing page. */
export async function getCourseStats(courseId: string, enrollmentCount: number, completionCount: number) {
  const distribution = await db.review.groupBy({
    by: ["rating"],
    where: { courseId, isHidden: false },
    _count: { _all: true },
  });

  const ratingCounts = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: distribution.find((d) => d.rating === stars)?._count._all ?? 0,
  }));

  return {
    completionRate: enrollmentCount > 0 ? Math.round((completionCount / enrollmentCount) * 100) : null,
    ratingCounts,
  };
}

export async function getCourseReviews(courseId: string, take = 6) {
  return db.review.findMany({
    where: { courseId, isHidden: false, comment: { not: null } },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      rating: true,
      comment: true,
      createdAt: true,
      user: { select: { name: true, imageUrl: true } },
    },
  });
}

/** Totals across all of an instructor's published courses. */
export async function getInstructorStats(instructorId: string) {
  const agg = await db.course.aggregate({
    where: { instructorId, status: "PUBLISHED" },
    _count: { _all: true },
    _sum: { enrollmentCount: true, ratingCount: true },
  });
  return {
    courseCount: agg._count._all,
    studentCount: agg._sum.enrollmentCount ?? 0,
    reviewCount: agg._sum.ratingCount ?? 0,
  };
}

export async function getEnrollment(userId: string, courseId: string) {
  return db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { status: true, progressPercent: true, accessExpiresAt: true },
  });
}
