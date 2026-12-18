import "server-only";
import { db } from "@/lib/db";

/** Classes I host, plus classes in my groups, plus open classes I've attended. */
export async function getMyLiveClasses(userId: string) {
  const groupIds = (await db.chatMember.findMany({ where: { userId }, select: { groupId: true } })).map((m) => m.groupId);
  return db.liveSession.findMany({
    where: {
      status: { in: ["SCHEDULED", "LIVE"] },
      OR: [{ hostId: userId }, { groupId: { in: groupIds } }, { attendance: { some: { userId } } }],
    },
    orderBy: { scheduledAt: "asc" },
    take: 50,
    select: {
      id: true,
      title: true,
      inviteCode: true,
      scheduledAt: true,
      durationMinutes: true,
      status: true,
      hostId: true,
      host: { select: { name: true } },
      group: { select: { name: true } },
    },
  });
}

export async function getPastHostedClasses(userId: string) {
  return db.liveSession.findMany({
    where: { hostId: userId, status: { in: ["ENDED", "CANCELED"] } },
    orderBy: { scheduledAt: "desc" },
    take: 20,
    select: { id: true, title: true, inviteCode: true, scheduledAt: true, status: true, _count: { select: { attendance: true } } },
  });
}
