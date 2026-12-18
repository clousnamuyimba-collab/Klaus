/**
 * Role logic with no server dependencies, so it can be used in proxy.ts,
 * server code and client components alike.
 *
 * Roles are hierarchical: an ADMIN can do everything an INSTRUCTOR can,
 * and an INSTRUCTOR can do everything a STUDENT can.
 */
export const ROLES = ["STUDENT", "INSTRUCTOR", "ADMIN"] as const;
export type AppRole = (typeof ROLES)[number];

const RANK: Record<AppRole, number> = { STUDENT: 0, INSTRUCTOR: 1, ADMIN: 2 };

export function isRole(value: unknown): value is AppRole {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** True when `role` is at least `required` (e.g. ADMIN satisfies INSTRUCTOR). */
export function hasRole(role: AppRole | undefined | null, required: AppRole) {
  return RANK[role ?? "STUDENT"] >= RANK[required];
}

export const ROLE_LABELS: Record<AppRole, string> = {
  STUDENT: "Student",
  INSTRUCTOR: "Instructor",
  ADMIN: "Admin",
};
