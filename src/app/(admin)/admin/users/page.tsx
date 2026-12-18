import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/rbac";
import { ActionButton, RoleSelect } from "@/components/admin/action-button";
import { setUserRole, setUserSuspended } from "@/server/actions/admin";

export const metadata: Metadata = { title: "Users · Admin" };

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const admin = await requireRole("ADMIN");
  const { q, page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);
  const where = q
    ? { OR: [{ email: { contains: q, mode: "insensitive" as const } }, { name: { contains: q, mode: "insensitive" as const } }] }
    : {};
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * 50,
      take: 50,
      select: { id: true, name: true, email: true, role: true, isSuspended: true, createdAt: true, _count: { select: { enrollments: true, coursesTaught: true } } },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Users</h1>
        <form className="w-72">
          <Input name="q" defaultValue={q} placeholder="Search name or email" aria-label="Search users" />
        </form>
      </div>
      <p className="text-sm text-muted-foreground">{total} users</p>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr className="border-b">
              <th className="p-3 font-medium">User</th>
              <th className="p-3 font-medium">Role</th>
              <th className="p-3 text-right font-medium">Enrolled</th>
              <th className="p-3 text-right font-medium">Teaches</th>
              <th className="p-3 font-medium">Joined</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b last:border-0">
                <td className="p-3">
                  <p className="font-medium">
                    {u.name ?? "—"} {u.isSuspended && <Badge variant="destructive">Suspended</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">{u.email}</p>
                </td>
                <td className="p-3">
                  <RoleSelect action={setUserRole.bind(null, u.id)} value={u.role} disabled={u.id === admin.id} />
                </td>
                <td className="p-3 text-right tabular-nums">{u._count.enrollments}</td>
                <td className="p-3 text-right tabular-nums">{u._count.coursesTaught}</td>
                <td className="p-3 text-muted-foreground">{u.createdAt.toLocaleDateString("en-GB")}</td>
                <td className="p-3 text-right">
                  {u.id !== admin.id && (
                    <ActionButton
                      action={setUserSuspended.bind(null, u.id, !u.isSuspended)}
                      label={u.isSuspended ? "Unsuspend" : "Suspend"}
                      variant={u.isSuspended ? "outline" : "ghost"}
                      confirmText={u.isSuspended ? undefined : `Suspend ${u.email}? They won't be able to use the platform.`}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={total} q={q} />
    </div>
  );
}

function Pager({ page, total, q }: { page: number; total: number; q?: string }) {
  const pages = Math.ceil(total / 50);
  if (pages <= 1) return null;
  const href = (p: number) => `?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;
  return (
    <div className="flex justify-center gap-3 text-sm">
      {page > 1 && <a href={href(page - 1)} className="text-primary hover:underline">Previous</a>}
      <span className="text-muted-foreground">Page {page} of {pages}</span>
      {page < pages && <a href={href(page + 1)} className="text-primary hover:underline">Next</a>}
    </div>
  );
}
