import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/rbac";
import { hasRole } from "@/lib/auth/roles";
import { isAiEnabled } from "@/lib/ai";
import { Conversation } from "@/components/chat/conversation";

export const metadata: Metadata = { title: "Chat" };

export default async function GroupPage({ params }: { params: Promise<{ groupId: string }> }) {
  const user = await requireUser();
  const { groupId } = await params;
  const group = await db.chatGroup.findUnique({
    where: { id: groupId },
    include: {
      members: { orderBy: [{ role: "asc" }, { joinedAt: "asc" }], include: { user: { select: { id: true, name: true, email: true, imageUrl: true } } } },
    },
  });
  const me = group?.members.find((m) => m.userId === user.id);
  if (!group || !me) notFound();
  const isAdmin = me.role === "OWNER" || me.role === "ADMIN";

  return (
    <Conversation
      key={group.id}
      me={{ id: user.id, role: me.role, canHostLive: isAdmin || hasRole(user.role, "INSTRUCTOR") }}
      aiEnabled={isAiEnabled()}
      group={{
        id: group.id,
        name: group.name,
        description: group.description,
        avatarUrl: group.avatarUrl,
        inviteCode: isAdmin ? group.inviteCode : null,
        onlyAdminsCanPost: group.onlyAdminsCanPost,
        members: group.members.map((m) => ({ userId: m.userId, role: m.role, name: m.user.name ?? m.user.email.split("@")[0]!, imageUrl: m.user.imageUrl })),
      }}
    />
  );
}
