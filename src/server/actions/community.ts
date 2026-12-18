"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth/rbac";
import { syncRoleToClerk } from "@/lib/auth/sync-user";
import { recomputeCourseRating } from "@/server/services/course-stats";
import { runAction, UserFacingError } from "./result";

/** Minimum progress before a learner can review, so ratings reflect real experience. */
const MIN_PROGRESS_TO_REVIEW = 20;

const reviewSchema = z.object({
  courseId: z.cuid(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional().transform((v) => v || null),
});

export async function submitReview(input: unknown) {
  return runAction(async () => {
    const user = await assertUser();
    const { courseId, rating, comment } = reviewSchema.parse(input);
    const enrollment = await db.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } },
      select: { progressPercent: true, status: true, course: { select: { slug: true } } },
    });
    if (!enrollment || enrollment.status === "REFUNDED") throw new UserFacingError("Only enrolled learners can review this course.");
    if (enrollment.progressPercent < MIN_PROGRESS_TO_REVIEW) {
      throw new UserFacingError(`Complete at least ${MIN_PROGRESS_TO_REVIEW}% of the course before leaving a review.`);
    }
    await db.review.upsert({
      where: { userId_courseId: { userId: user.id, courseId } },
      create: { userId: user.id, courseId, rating, comment },
      update: { rating, comment },
    });
    await recomputeCourseRating(courseId);
    revalidatePath(`/courses/${enrollment.course.slug}`);
  });
}

const instructorSchema = z.object({
  headline: z.string().trim().min(5, "Add a short headline").max(120),
  bio: z.string().trim().min(50, "Tell learners a bit more about yourself (at least 50 characters)").max(3000),
  credentials: z.array(z.string().trim().max(200)).max(10).transform((a) => a.filter(Boolean)),
  expertise: z.array(z.string().trim().max(50)).max(15).transform((a) => a.filter(Boolean)),
  websiteUrl: z.url().max(300).optional().or(z.literal("").transform(() => undefined)),
  linkedinUrl: z.url().max(300).optional().or(z.literal("").transform(() => undefined)),
});

/** Creates or updates an instructor profile. New instructors' courses still need admin approval to go live. */
export async function saveInstructorProfile(input: unknown) {
  return runAction(async () => {
    const user = await assertUser();
    const data = instructorSchema.parse(input);
    await db.instructorProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
    if (user.role === "STUDENT") {
      await db.user.update({ where: { id: user.id }, data: { role: "INSTRUCTOR" } });
      await syncRoleToClerk(user.clerkId, "INSTRUCTOR");
    }
    revalidatePath("/", "layout");
  });
}
