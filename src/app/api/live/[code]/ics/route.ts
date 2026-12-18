import { db } from "@/lib/db";
import { absoluteUrl } from "@/lib/utils";
import { siteConfig } from "@/config/site";

const ics = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

/** Calendar invite (.ics) that opens in Google Calendar, Outlook or Apple Calendar. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const s = await db.liveSession.findUnique({ where: { inviteCode: code }, include: { host: { select: { name: true } } } });
  if (!s) return new Response("Not found", { status: 404 });
  const url = absoluteUrl(`/meet/${s.inviteCode}`);
  const end = new Date(s.scheduledAt.getTime() + s.durationMinutes * 60_000);
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${siteConfig.name}//Live classes//EN`,
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${s.id}@${new URL(url).hostname}`,
    `DTSTAMP:${ics(new Date())}`,
    `DTSTART:${ics(s.scheduledAt)}`,
    `DTEND:${ics(end)}`,
    `SUMMARY:${esc(s.title)}`,
    `DESCRIPTION:${esc(`${s.description ? s.description + "\n\n" : ""}Join: ${url}\nHost: ${s.host.name ?? ""}`)}`,
    `URL:${url}`,
    `LOCATION:${url}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT10M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Live class starts in 10 minutes",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return new Response(body, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="class-${s.inviteCode}.ics"` },
  });
}
