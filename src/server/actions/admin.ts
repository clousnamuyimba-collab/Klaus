"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertRole } from "@/lib/auth/rbac";
import { syncRoleToClerk } from "@/lib/auth/sync-user";
import { recomputeCourseContentStats, recomputeCourseRating } from "@/server/services/course-stats";
import { refundPayment } from "@/server/services/payments";
import { runAction, UserFacingError } from "./result";

const id = z.cuid();

export async function setUserRole(userId: string, role: unknown) {
  return runAction(async () => {
    const admin = await assertRole("ADMIN");
    const newRole = z.enum(["STUDENT", "INSTRUCTOR", "ADMIN"]).parse(role);
    if (userId === admin.id) throw new UserFacingError("You can't change your own role.");
    const user = await db.user.update({ where: { id: id.parse(userId) }, data: { role: newRole }, select: { clerkId: true } });
    await syncRoleToClerk(user.clerkId, newRole);
    revalidatePath("/admin/users");
  });
}

export async function setUserSuspended(userId: string, suspended: boolean) {
  return runAction(async () => {
    const admin = await assertRole("ADMIN");
    if (userId === admin.id) throw new UserFacingError("You can't suspend yourself.");
    await db.user.update({ where: { id: id.parse(userId) }, data: { isSuspended: z.boolean().parse(suspended) } });
    revalidatePath("/admin/users");
  });
}

/** Approve (publish), send back to draft, or archive a course. */
export async function moderateCourse(courseId: string, decision: unknown) {
  return runAction(async () => {
    await assertRole("ADMIN");
    const d = z.enum(["publish", "reject", "archive"]).parse(decision);
    const course = await db.course.findUniqueOrThrow({ where: { id: id.parse(courseId) }, select: { publishedAt: true } });
    await db.course.update({
      where: { id: courseId },
      data:
        d === "publish"
          ? { status: "PUBLISHED", publishedAt: course.publishedAt ?? new Date() }
          : d === "reject"
            ? { status: "DRAFT" }
            : { status: "ARCHIVED" },
    });
    if (d === "publish") await recomputeCourseContentStats(courseId);
    revalidatePath("/admin", "layout");
    revalidatePath("/courses", "layout");
  });
}

export async function setReviewHidden(reviewId: string, hidden: boolean) {
  return runAction(async () => {
    await assertRole("ADMIN");
    const review = await db.review.update({ where: { id: id.parse(reviewId) }, data: { isHidden: hidden }, select: { courseId: true } });
    await recomputeCourseRating(review.courseId);
    revalidatePath("/admin/reviews");
  });
}

/**
 * For refunds made outside Stripe (e.g. Mobile Money reversals done in the
 * Flutterwave dashboard): records the refund and removes course access.
 */
export async function markPaymentRefunded(paymentId: string) {
  return runAction(async () => {
    await assertRole("ADMIN");
    const payment = await db.payment.findUniqueOrThrow({ where: { id: id.parse(paymentId) }, select: { status: true } });
    if (payment.status !== "SUCCEEDED") throw new UserFacingError("Only successful payments can be refunded.");
    await refundPayment(paymentId, true);
    revalidatePath("/admin/payments");
  });
}

export async function revokeCertificate(code: string, reason: string) {
  return runAction(async () => {
    await assertRole("ADMIN");
    const r = z.string().trim().min(3, "Give a reason").max(300).parse(reason);
    await db.certificate.update({ where: { verificationCode: z.string().max(30).parse(code) }, data: { revokedAt: new Date(), revokeReason: r } });
    revalidatePath(`/verify/${code}`);
  });
}
