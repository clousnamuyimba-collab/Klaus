import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { auth, currentUser } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { hasRole, type AppRole } from "./roles";
import { upsertUserFromClerk } from "./sync-user";

export class AuthError extends Error {
  constructor(
    message: string,
    public status: 401 | 403 = 403,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * The signed-in user's database row, or null when signed out.
 * Cached per request. If the Clerk webhook hasn't created the row yet
 * (e.g. right after sign-up), it is created on the spot.
 */
export const getCurrentUser = cache(async () => {
  const { userId } = await auth();
  if (!userId) return null;

  const user = await db.user.findUnique({ where: { clerkId: userId } });
  if (user) return user;

  const clerkUser = await currentUser();
  const email = clerkUser?.primaryEmailAddress?.emailAddress;
  if (!clerkUser || !email) return null;

  return upsertUserFromClerk({
    clerkId: clerkUser.id,
    email,
    firstName: clerkUser.firstName,
    lastName: clerkUser.lastName,
    imageUrl: clerkUser.imageUrl,
    publicRole: clerkUser.publicMetadata?.role,
  });
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

// ── For pages and layouts: redirect on failure ─────────────────────────────

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (user.isSuspended) redirect("/suspended");
  return user;
}

export async function requireRole(role: AppRole) {
  const user = await requireUser();
  if (!hasRole(user.role, role)) notFound();
  return user;
}

// ── For server actions and API routes: throw on failure ────────────────────

export async function assertUser() {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("You need to sign in.", 401);
  if (user.isSuspended) throw new AuthError("Your account is suspended.");
  return user;
}

export async function assertRole(role: AppRole) {
  const user = await assertUser();
  if (!hasRole(user.role, role)) throw new AuthError("You don't have permission to do that.");
  return user;
}

/** Instructors may manage only their own courses; admins may manage any. */
export async function assertCanManageCourse(courseId: string) {
  const user = await assertRole("INSTRUCTOR");
  const course = await db.course.findUnique({ where: { id: courseId }, select: { instructorId: true } });
  if (!course) throw new AuthError("Course not found.", 403);
  if (user.role !== "ADMIN" && course.instructorId !== user.id) {
    throw new AuthError("You can only manage your own courses.");
  }
  return user;
}

/** Whether the user may watch a course's paid lessons. */
export async function hasCourseAccess(userId: string, courseId: string) {
  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { status: true, accessExpiresAt: true },
  });
  if (!enrollment) return false;
  if (enrollment.status !== "ACTIVE" && enrollment.status !== "COMPLETED") return false;
  return !enrollment.accessExpiresAt || enrollment.accessExpiresAt > new Date();
}
