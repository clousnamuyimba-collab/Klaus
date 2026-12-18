import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/rbac";
import { MeetRoom } from "@/components/live/meet-room";

export const metadata: Metadata = { title: "Live class", robots: { index: false } };

export default async function MeetPage({ params }: { params: Promise<{ code: string }> }) {
  const user = await requireUser();
  const { code } = await params;
  const s = await db.liveSession.findUnique({
    where: { inviteCode: code },
    select: { title: true, inviteCode: true, scheduledAt: true, status: true, hostId: true, host: { select: { name: true } } },
  });
  if (!s) notFound();
  return (
    <MeetRoom
      code={s.inviteCode}
      title={s.title}
      hostName={s.host.name ?? "Host"}
      scheduledAt={s.scheduledAt.toISOString()}
      status={s.status}
      isHost={s.hostId === user.id || user.role === "ADMIN"}
      userName={user.name ?? user.email.split("@")[0]!}
    />
  );
}
