"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Link2, LogOut, Megaphone, RefreshCw, Shield, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { CopyLinkButton } from "@/components/shared/copy-link-button";
import { leaveGroup, removeMember, resetInviteLink, setMemberRole, updateGroup } from "@/server/actions/chat";
import { GroupAvatar } from "./group-list";
import type { GroupInfo } from "./types";

export function GroupInfoPanel({ group, me }: { group: GroupInfo; me: { id: string; role: string } }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [invite, setInvite] = useState(group.inviteCode);
  const isAdmin = me.role === "OWNER" || me.role === "ADMIN";
  const act = (p: () => Promise<{ ok: boolean; message?: string }>, success?: string) =>
    startTransition(async () => {
      const res = await p();
      if (!res.ok) return void toast.error(res.message ?? "Something went wrong.");
      if (success) toast.success(success);
      router.refresh();
    });

  return (
    <div className="h-full space-y-6 overflow-y-auto p-5">
      <div className="space-y-2 text-center">
        <GroupAvatar name={group.name} url={group.avatarUrl} className="mx-auto size-20 text-2xl" />
        <h2 className="text-xl font-semibold">{group.name}</h2>
        {group.description && <p className="text-sm text-muted-foreground">{group.description}</p>}
        <p className="text-xs text-muted-foreground">{group.members.length} members</p>
      </div>

      {isAdmin && invite && (
        <section className="space-y-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Link2 className="size-4" /> Invite link</h3>
          <p className="rounded-md bg-muted px-2 py-1.5 font-mono text-xs break-all">/join/{invite}</p>
          <div className="flex gap-2">
            <CopyLinkButton path={`/join/${invite}`} label="Copy / share" title={group.name} />
            <Button
              variant="ghost"
              size="sm"
              disabled={isPending}
              onClick={() => {
                if (!confirm("Reset the link? The old link will stop working.")) return;
                startTransition(async () => {
                  const res = await resetInviteLink(group.id);
                  if (!res.ok) return void toast.error(res.message);
                  setInvite(res.data.inviteCode);
                  toast.success("New link created");
                });
              }}
            >
              <RefreshCw /> Reset
            </Button>
          </div>
        </section>
      )}

      {isAdmin && (
        <label className="flex items-start gap-3 text-sm">
          <Switch
            checked={group.onlyAdminsCanPost}
            disabled={isPending}
            onCheckedChange={(v) => act(() => updateGroup(group.id, { onlyAdminsCanPost: v }))}
            className="mt-0.5"
          />
          <span>
            <span className="flex items-center gap-1 font-medium"><Megaphone className="size-4" /> Announcement mode</span>
            <span className="text-muted-foreground">Only admins can send messages.</span>
          </span>
        </label>
      )}

      <section className="space-y-1">
        <h3 className="mb-2 text-sm font-semibold">Members</h3>
        {group.members.map((m) => (
          <div key={m.userId} className="flex items-center gap-2 rounded-lg px-1 py-1.5 hover:bg-accent">
            <GroupAvatar name={m.name} url={m.imageUrl} className="size-8 text-sm" />
            <span className="min-w-0 flex-1 truncate text-sm">
              {m.name} {m.userId === me.id && <span className="text-muted-foreground">(you)</span>}
            </span>
            {m.role !== "MEMBER" && <span className="rounded bg-primary/10 px-1.5 text-[11px] font-medium text-primary">{m.role === "OWNER" ? "Owner" : "Admin"}</span>}
            {isAdmin && m.userId !== me.id && m.role !== "OWNER" && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  title={m.role === "ADMIN" ? "Remove admin" : "Make admin"}
                  aria-label={m.role === "ADMIN" ? `Remove ${m.name} as admin` : `Make ${m.name} an admin`}
                  onClick={() => act(() => setMemberRole(group.id, m.userId, m.role === "ADMIN" ? "MEMBER" : "ADMIN"), "Updated")}
                >
                  <Shield className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-destructive"
                  aria-label={`Remove ${m.name}`}
                  onClick={() => confirm(`Remove ${m.name} from the group?`) && act(() => removeMember(group.id, m.userId), "Removed")}
                >
                  <UserMinus className="size-3.5" />
                </Button>
              </>
            )}
          </div>
        ))}
      </section>

      <form action={leaveGroup.bind(null, group.id)} onSubmit={(e) => !confirm("Leave this group?") && e.preventDefault()}>
        <Button variant="outline" className="w-full text-destructive" type="submit">
          <LogOut /> Leave group
        </Button>
      </form>
    </div>
  );
}
