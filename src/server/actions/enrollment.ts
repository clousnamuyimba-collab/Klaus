"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser, AuthError } from "@/lib/auth/rbac";

export type EnrollResult =
  | { ok: true; courseSlug: string }
  | { ok: false; reason: "unauthenticated" | "payment_required" | "not_found" | "error"; message: string };

/**
 * Enrolls the signed-in user in a free course, or in a paid course their
 * active subscription covers. Paid one-off purchases go through checkout and
 * are enrolled by the payment webhook instead.
 */
export async function enrollInCourse(rawCourseId: unknown): Promise<EnrollResult> {
  const parsed = z.cuid().safeParse(rawCourseId);
  if (!parsed.success) return { ok: false, reason: "not_found", message: "Course not found." };
  const courseId = parsed.data;

  let user;
  try {
    user = await assertUser();
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, reason: "unauthenticated", message: e.message };
    throw e;
  }

  const course = await db.course.findFirst({
    where: { id: courseId, status: "PUBLISHED" },
    select: { id: true, slug: true, price: true, includedInSubscription: true },
  });
  if (!course) return { ok: false, reason: "not_found", message: "Course not found." };

  const existing = await db.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId } },
    select: { status: true },
  });
  if (existing && existing.status !== "EXPIRED" && existing.status !== "REFUNDED") {
    return { ok: true, courseSlug: course.slug };
  }

  let source: "FREE" | "SUBSCRIPTION";
  let accessExpiresAt: Date | null = null;

  if (course.price === 0) {
    source = "FREE";
  } else {
    const subscription = course.includedInSubscription
      ? await db.subscription.findFirst({
          where: { userId: user.id, status: { in: ["ACTIVE", "TRIALING"] }, currentPeriodEnd: { gt: new Date() } },
          orderBy: { currentPeriodEnd: "desc" },
          select: { currentPeriodEnd: true },
        })
      : null;
    if (!subscription) {
      return { ok: false, reason: "payment_required", message: "This course requires purchase." };
    }
    source = "SUBSCRIPTION";
    accessExpiresAt = subscription.currentPeriodEnd;
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.enrollment.upsert({
        where: { userId_courseId: { userId: user.id, courseId } },
        create: { userId: user.id, courseId, source, accessExpiresAt },
        update: { status: "ACTIVE", source, accessExpiresAt, enrolledAt: new Date() },
      });
      if (!existing) {
        await tx.course.update({ where: { id: courseId }, data: { enrollmentCount: { increment: 1 } } });
      }
    });
  } catch (e) {
    console.error("enrollInCourse failed", e);
    return { ok: false, reason: "error", message: "Something went wrong. Please try again." };
  }

  revalidatePath(`/courses/${course.slug}`);
  revalidatePath("/dashboard");
  return { ok: true, courseSlug: course.slug };
}
