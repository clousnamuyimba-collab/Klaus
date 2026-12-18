import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/rbac";
import { loadMessages } from "@/server/services/chat";

/**
 * Latest messages for an open conversation. The client polls this every few
 * seconds while the tab is visible; reading also marks the group as read.
 */
export async function GET(req: Request, { params }: { params: Promise<{ groupId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { groupId } = await params;

  const member = await db.chatMember.findUnique({ where: { groupId_userId: { groupId, userId: user.id } }, select: { id: true } });
  if (!member) return NextResponse.json({ error: "Not a member" }, { status: 403 });

  const beforeParam = new URL(req.url).searchParams.get("before");
  const before = beforeParam ? new Date(beforeParam) : undefined;
  const messages = await loadMessages(groupId, user.id, before && !isNaN(before.getTime()) ? before : undefined);

  if (!before) await db.chatMember.update({ where: { id: member.id }, data: { lastReadAt: new Date() } });
  return NextResponse.json({ messages }, { headers: { "Cache-Control": "no-store" } });
}
