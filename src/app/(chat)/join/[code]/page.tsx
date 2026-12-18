import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/rbac";
import { joinGroup } from "@/server/actions/chat";

export const metadata: Metadata = { title: "Join group", robots: { index: false } };

export default async function JoinGroupPage({ params }: { params: Promise<{ code: string }> }) {
  const user = await requireUser();
  const { code } = await params;
  const group = await db.chatGroup.findUnique({
    where: { inviteCode: code },
    select: { id: true, name: true, description: true, _count: { select: { members: true } }, members: { where: { userId: user.id }, select: { id: true } } },
  });
  if (!group) redirect("/chat?invalid=1");
  if (group.members.length) redirect(`/chat/${group.id}`);

  return (
    <div className="flex h-full items-center justify-center p-6">
      <form action={joinGroup.bind(null, code)} className="w-full max-w-sm space-y-4 rounded-2xl border p-8 text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-primary/10 text-2xl font-semibold text-primary">
          {group.name.slice(0, 1).toUpperCase()}
        </span>
        <h1 className="text-xl font-semibold">{group.name}</h1>
        {group.description && <p className="text-sm text-muted-foreground">{group.description}</p>}
        <p className="flex items-center justify-center gap-1 text-sm text-muted-foreground">
          <Users className="size-4" /> {group._count.members} members
        </p>
        <Button type="submit" size="lg" className="w-full">
          Join group
        </Button>
      </form>
    </div>
  );
}
