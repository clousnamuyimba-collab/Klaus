import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, Radio, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/rbac";
import { hasRole } from "@/lib/auth/roles";
import { getMyLiveClasses, getPastHostedClasses } from "@/server/queries/live";
import { CopyLinkButton } from "@/components/shared/copy-link-button";

export const metadata: Metadata = { title: "Live classes" };

export default async function LivePage() {
  const user = await requireUser();
  const [upcoming, past] = await Promise.all([getMyLiveClasses(user.id), getPastHostedClasses(user.id)]);
  const canHost = hasRole(user.role, "INSTRUCTOR");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Live classes</h1>
          <p className="text-muted-foreground">Video classes that adapt to slow connections.</p>
        </div>
        {canHost && (
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/live/new?now=1">
                <Radio /> Start now
              </Link>
            </Button>
            <Button asChild>
              <Link href="/live/new">
                <CalendarPlus /> Schedule
              </Link>
            </Button>
          </div>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold">Upcoming</h2>
        {upcoming.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-12 text-center">
            <Video className="size-10 text-muted-foreground" />
            <p className="text-muted-foreground">No upcoming classes. {canHost ? "Schedule one, or start one right now." : "Classes your teachers schedule will appear here."}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {upcoming.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-4 rounded-xl border p-4">
                <div className="w-20 shrink-0 text-center">
                  <p className="text-xs text-muted-foreground uppercase">{s.scheduledAt.toLocaleDateString("en-GB", { weekday: "short" })}</p>
                  <p className="text-2xl font-bold">{s.scheduledAt.getDate()}</p>
                  <p className="text-xs text-muted-foreground">{s.scheduledAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-semibold">
                    {s.title} {s.status === "LIVE" && <Badge variant="destructive">● Live</Badge>}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {s.hostId === user.id ? "You're hosting" : `Hosted by ${s.host.name ?? "instructor"}`}
                    {s.group && ` · ${s.group.name}`} · {s.durationMinutes} min
                  </p>
                </div>
                <CopyLinkButton path={`/meet/${s.inviteCode}`} />
                {s.hostId === user.id && (
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={`/live/${s.inviteCode}`}>Details</Link>
                  </Button>
                )}
                <Button asChild>
                  <Link href={`/meet/${s.inviteCode}`}>{s.hostId === user.id ? (s.status === "LIVE" ? "Rejoin" : "Start") : "Join"}</Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">Past classes you hosted</h2>
          <ul className="divide-y rounded-xl border">
            {past.map((s) => (
              <li key={s.id} className="flex items-center gap-3 p-3 text-sm">
                <span className="flex-1">
                  {s.title} <span className="text-muted-foreground">· {s.scheduledAt.toLocaleDateString("en-GB")}</span>
                </span>
                {s.status === "CANCELED" ? <Badge variant="secondary">Cancelled</Badge> : <span className="text-muted-foreground">{s._count.attendance} attended</span>}
                <Link href={`/live/${s.inviteCode}`} className="text-primary hover:underline">
                  Report
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
