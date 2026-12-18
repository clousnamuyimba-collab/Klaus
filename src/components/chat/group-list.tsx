"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Group = { id: string; name: string; avatarUrl: string | null; lastMessageAt: string; preview: string; unread: number };

function timeLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const diff = (today.getTime() - d.getTime()) / 86_400_000;
  return diff < 7 ? d.toLocaleDateString([], { weekday: "short" }) : d.toLocaleDateString([], { day: "numeric", month: "short" });
}

export function GroupAvatar({ name, url, className }: { name: string; url?: string | null; className?: string }) {
  const hue = [...name].reduce((h, c) => h + c.charCodeAt(0), 0) % 360;
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={cn("size-11 shrink-0 rounded-full object-cover", className)} />
  ) : (
    <span
      className={cn("flex size-11 shrink-0 items-center justify-center rounded-full font-semibold text-white", className)}
      style={{ background: `hsl(${hue} 55% 45%)` }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Left-hand list of groups. Refreshes every few seconds for unread counts. */
export function GroupList() {
  const pathname = usePathname();
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [filter, setFilter] = useState("");
  const inConversation = /^\/chat\/(?!new)[^/]+/.test(pathname);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const res = await fetch("/api/chat/groups", { cache: "no-store" }).catch(() => null);
      if (res?.ok && alive) setGroups(((await res.json()) as { groups: Group[] }).groups);
    };
    void load();
    const id = setInterval(load, 6000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [pathname]);

  const shown = (groups ?? []).filter((g) => g.name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <aside className={cn("flex w-full flex-col border-r md:w-80 md:shrink-0", inConversation && "hidden md:flex")}>
      <div className="flex items-center gap-2 border-b p-3">
        <h1 className="flex-1 text-lg font-semibold">Chats</h1>
        <Button size="sm" asChild>
          <Link href="/chat/new">
            <Plus /> New group
          </Link>
        </Button>
      </div>
      <div className="relative p-3">
        <Search className="pointer-events-none absolute top-1/2 left-6 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search groups" className="pl-9" aria-label="Search groups" />
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto" aria-label="Groups">
        {groups === null && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
        {groups?.length === 0 && (
          <p className="p-4 text-sm text-muted-foreground">No groups yet. Create one, or open an invite link someone shared with you.</p>
        )}
        {shown.map((g) => {
          const active = pathname === `/chat/${g.id}`;
          return (
            <Link key={g.id} href={`/chat/${g.id}`} className={cn("flex items-center gap-3 px-3 py-2.5 hover:bg-accent", active && "bg-accent")}>
              <GroupAvatar name={g.name} url={g.avatarUrl} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="flex-1 truncate font-medium">{g.name}</span>
                  <span className={cn("text-xs", g.unread ? "font-medium text-success" : "text-muted-foreground")}>{timeLabel(g.lastMessageAt)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="flex-1 truncate text-sm text-muted-foreground">{g.preview}</span>
                  {g.unread > 0 && !active && (
                    <span className="rounded-full bg-success px-1.5 text-xs font-semibold text-white">{g.unread > 99 ? "99+" : g.unread}</span>
                  )}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
