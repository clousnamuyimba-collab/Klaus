import { z } from "zod";
import { AuthError } from "@/lib/auth/rbac";

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; message: string; fieldErrors?: Record<string, string[]> };

/**
 * Runs a server-action body and turns expected failures (permission errors,
 * validation errors) into a plain result the client can show. Unexpected
 * errors are logged and reported generically, so internals never leak.
 */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, message: e.message };
    if (e instanceof z.ZodError) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of e.issues) {
        const key = issue.path.join(".") || "_";
        (fieldErrors[key] ??= []).push(issue.message);
      }
      return { ok: false, message: e.issues[0]?.message ?? "Please check the form.", fieldErrors };
    }
    if (e instanceof UserFacingError) return { ok: false, message: e.message };
    // Let Next.js redirects/notFound propagate.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
    console.error(e);
    return { ok: false, message: "Something went wrong. Please try again." };
  }
}

/** An error whose message is safe to show to the user. */
export class UserFacingError extends Error {}
