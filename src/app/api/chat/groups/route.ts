import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/rbac";

/** My groups, newest activity first, with unread counts and the last message. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const memberships = await db.chatMember.findMany({
    where: { userId: user.id },
    orderBy: { group: { lastMessageAt: "desc" } },
    take: 200,
    select: {
      lastReadAt: true,
      group: {
        select: {
          id: true,
          name: true,
          avatarUrl: true,
          lastMessageAt: true,
          messages: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { type: true, body: true, deletedAt: true, isAi: true, sender: { select: { name: true } } },
          },
        },
      },
    },
  });

  const groups = await Promise.all(
    memberships.map(async (m) => {
      const last = m.group.messages[0];
      const unread = await db.chatMessage.count({
        where: { groupId: m.group.id, createdAt: { gt: m.lastReadAt }, OR: [{ senderId: { not: user.id } }, { senderId: null }] },
      });
      const preview = !last
        ? ""
        : last.deletedAt
          ? "Message deleted"
          : last.type === "TEXT" || last.type === "SYSTEM" || last.type === "POLL"
            ? `${last.type === "POLL" ? "📊 " : ""}${last.body ?? ""}`
            : { IMAGE: "📷 Photo", VIDEO: "🎬 Video", AUDIO: "🎤 Voice note", FILE: "📎 File" }[last.type];
      const who = last && last.type !== "SYSTEM" ? (last.isAi ? "AI" : last.sender?.name?.split(" ")[0]) : null;
      return {
        id: m.group.id,
        name: m.group.name,
        avatarUrl: m.group.avatarUrl,
        lastMessageAt: m.group.lastMessageAt.toISOString(),
        preview: who ? `${who}: ${preview}` : preview,
        unread,
      };
    }),
  );
  return NextResponse.json({ groups }, { headers: { "Cache-Control": "no-store" } });
}
