import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Clock, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/rbac";
import { CopyLinkButton } from "@/components/shared/copy-link-button";
import { ActionButton } from "@/components/admin/action-button";
import { cancelLiveClass } from "@/server/actions/live";

export const metadata: Metadata = { title: "Live class" };

export default async function LiveDetailsPage({ params }: { params: Promise<{ code: string }> }) {
  const user = await requireUser();
  const { code } = await params;
  const s = await db.liveSession.findUnique({
    where: { inviteCode: code },
    include: {
      host: { select: { name: true } },
      group: { select: { name: true } },
      attendance: { orderBy: { firstJoinedAt: "asc" }, include: { user: { select: { name: true, email: true } } } },
    },
  });
  if (!s) notFound();
  const isHost = s.hostId === user.id || user.role === "ADMIN";

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {s.status === "LIVE" && <Badge variant="destructive">● Live now</Badge>}
          {s.status === "ENDED" && <Badge variant="secondary">Ended</Badge>}
          {s.status === "CANCELED" && <Badge variant="secondary">Cancelled</Badge>}
          {s.group && <Badge variant="outline">{s.group.name}</Badge>}
        </div>
        <h1 className="text-3xl font-bold tracking-tight">{s.title}</h1>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1"><CalendarDays className="size-4" /> {s.scheduledAt.toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short" })}</span>
          <span className="flex items-center gap-1"><Clock className="size-4" /> {s.durationMinutes} min</span>
          <span>Host: {s.host.name}</span>
        </p>
        {s.description && <p className="whitespace-pre-line">{s.description}</p>}
      </div>

      {(s.status === "SCHEDULED" || s.status === "LIVE") && (
        <div className="flex flex-wrap gap-2">
          <Button size="lg" asChild>
            <Link href={`/meet/${s.inviteCode}`}>{isHost ? (s.status === "LIVE" ? "Rejoin class" : "Start class") : "Join class"}</Link>
          </Button>
          <CopyLinkButton path={`/meet/${s.inviteCode}`} label="Copy invite link" title={s.title} />
          <Button variant="outline" asChild>
            <a href={`/api/live/${s.inviteCode}/ics`}>Add to calendar</a>
          </Button>
          {isHost && s.status === "SCHEDULED" && (
            <ActionButton action={cancelLiveClass.bind(null, s.inviteCode)} label="Cancel class" variant="ghost" confirmText="Cancel this class?" success="Class cancelled" />
          )}
        </div>
      )}

      {isHost && (
        <section className="rounded-xl border">
          <h2 className="flex items-center gap-2 border-b p-4 font-semibold">
            <Users className="size-4" /> Attendance ({s.attendance.length})
          </h2>
          {s.attendance.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">Nobody has joined yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr className="border-b">
                  <th className="p-3 font-medium">Name</th>
                  <th className="p-3 font-medium">First joined</th>
                  <th className="p-3 text-right font-medium">Times joined</th>
                </tr>
              </thead>
              <tbody>
                {s.attendance.map((a) => (
                  <tr key={a.id} className="border-b last:border-0">
                    <td className="p-3">{a.user.name ?? a.user.email}</td>
                    <td className="p-3 text-muted-foreground">{a.firstJoinedAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="p-3 text-right tabular-nums">{a.joinCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
