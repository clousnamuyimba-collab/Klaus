import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/rbac";
import { ScheduleForm } from "@/components/live/schedule-form";

export const metadata: Metadata = { title: "Schedule a live class" };

export default async function NewLivePage({ searchParams }: { searchParams: Promise<{ group?: string; now?: string }> }) {
  const user = await requireUser();
  const { group, now } = await searchParams;
  const groups = await db.chatGroup.findMany({
    where: { members: { some: { userId: user.id, role: { in: ["OWNER", "ADMIN"] } } } },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">{now ? "Start a live class" : "Schedule a live class"}</h1>
      <ScheduleForm groups={groups} defaultGroupId={group} startNow={!!now} />
    </div>
  );
}
