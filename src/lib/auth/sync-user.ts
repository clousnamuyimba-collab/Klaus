import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { isRole, type AppRole } from "./roles";

export type ClerkUserInput = {
  clerkId: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  imageUrl?: string | null;
  publicRole?: unknown;
};

/** Emails in ADMIN_EMAILS (comma-separated) become admins on first sign-in. */
function bootstrapRole(email: string): AppRole | null {
  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.toLowerCase()) ? "ADMIN" : null;
}

/**
 * Create or update our User row from Clerk data. The database role is the
 * source of truth; it is pushed back to Clerk's publicMetadata so the session
 * token (and therefore proxy.ts) always agrees with it.
 */
export async function upsertUserFromClerk(input: ClerkUserInput) {
  const name = [input.firstName, input.lastName].filter(Boolean).join(" ") || null;
  const existing = await db.user.findUnique({ where: { clerkId: input.clerkId } });

  const role: AppRole =
    existing?.role ?? bootstrapRole(input.email) ?? (isRole(input.publicRole) ? input.publicRole : "STUDENT");

  const user = await db.user.upsert({
    where: { clerkId: input.clerkId },
    create: { clerkId: input.clerkId, email: input.email, name, imageUrl: input.imageUrl, role },
    update: { email: input.email, name, imageUrl: input.imageUrl },
  });

  if (input.publicRole !== user.role) {
    await syncRoleToClerk(user.clerkId, user.role);
  }
  return user;
}

export async function syncRoleToClerk(clerkId: string, role: AppRole) {
  const client = await clerkClient();
  await client.users.updateUserMetadata(clerkId, { publicMetadata: { role } });
}
