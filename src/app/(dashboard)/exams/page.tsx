import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardList, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/rbac";
import { hasRole } from "@/lib/auth/roles";
import { CopyLinkButton } from "@/components/shared/copy-link-button";

export const metadata: Metadata = { title: "Exams" };

async function openByCode(formData: FormData) {
  "use server";
  const raw = String(formData.get("code") ?? "").trim();
  const code = raw.split("/").filter(Boolean).pop() ?? "";
  redirect(code ? `/exams/take/${encodeURIComponent(code)}` : "/exams");
}

export default async function ExamsPage() {
  const user = await requireUser();
  const isTeacher = hasRole(user.role, "INSTRUCTOR");
  const groupIds = (await db.chatMember.findMany({ where: { userId: user.id }, select: { groupId: true } })).map((m) => m.groupId);

  const [created, available, attempts] = await Promise.all([
    isTeacher
      ? db.exam.findMany({
          where: { creatorId: user.id },
          orderBy: { updatedAt: "desc" },
          select: { id: true, title: true, accessCode: true, isPublished: true, _count: { select: { questions: true, attempts: true } }, attempts: { where: { status: "SUBMITTED" }, select: { id: true } } },
        })
      : [],
    db.exam.findMany({
      where: { isPublished: true, groupId: { in: groupIds }, creatorId: { not: user.id }, OR: [{ closesAt: null }, { closesAt: { gt: new Date() } }] },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, accessCode: true, durationMinutes: true, closesAt: true, group: { select: { name: true } } },
    }),
    db.examAttempt.findMany({
      where: { userId: user.id, status: { not: "IN_PROGRESS" } },
      orderBy: { submittedAt: "desc" },
      take: 20,
      select: { id: true, status: true, score: true, passed: true, submittedAt: true, exam: { select: { title: true, accessCode: true, showResults: true } } },
    }),
  ]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Exams</h1>
          <p className="text-muted-foreground">Timed, interactive exams with instant results.</p>
        </div>
        {isTeacher && (
          <Button asChild>
            <Link href="/exams/new"><Plus /> New exam</Link>
          </Button>
        )}
      </div>

      <form action={openByCode} className="flex max-w-md gap-2">
        <Input name="code" placeholder="Paste an exam link or code" aria-label="Exam link or code" />
        <Button type="submit" variant="outline">Open</Button>
      </form>

      {isTeacher && (
        <section className="space-y-3">
          <h2 className="font-semibold">Exams you created</h2>
          {created.length === 0 ? (
            <p className="text-sm text-muted-foreground">None yet.</p>
          ) : (
            <ul className="space-y-2">
              {created.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-4">
                  <ClipboardList className="size-5 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{e.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {e._count.questions} questions · {e._count.attempts} attempts
                      {e.attempts.length > 0 && <span className="font-medium text-amber-600"> · {e.attempts.length} to mark</span>}
                    </p>
                  </div>
                  <Badge variant={e.isPublished ? "success" : "secondary"}>{e.isPublished ? "Published" : "Draft"}</Badge>
                  {e.isPublished && <CopyLinkButton path={`/exams/take/${e.accessCode}`} label="Share" title={e.title} />}
                  <Button variant="outline" size="sm" asChild><Link href={`/exams/${e.id}/results`}>Results</Link></Button>
                  <Button size="sm" asChild><Link href={`/exams/${e.id}/edit`}>Edit</Link></Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold">Available to you</h2>
        {available.length === 0 ? (
          <p className="text-sm text-muted-foreground">Exams shared in your groups appear here. You can also open an exam from a link.</p>
        ) : (
          <ul className="space-y-2">
            {available.map((e) => (
              <li key={e.id} className="flex items-center gap-3 rounded-xl border p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{e.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {e.group?.name}
                    {e.durationMinutes && ` · ${e.durationMinutes} min`}
                    {e.closesAt && ` · closes ${e.closesAt.toLocaleDateString("en-GB")}`}
                  </p>
                </div>
                <Button asChild><Link href={`/exams/take/${e.accessCode}`}>Start</Link></Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {attempts.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">Your results</h2>
          <ul className="divide-y rounded-xl border">
            {attempts.map((a) => (
              <li key={a.id} className="flex items-center gap-3 p-3 text-sm">
                <span className="flex-1">{a.exam.title}</span>
                {a.status === "SUBMITTED" ? (
                  <Badge variant="warning">Awaiting marking</Badge>
                ) : a.exam.showResults ? (
                  <Badge variant={a.passed ? "success" : "destructive"}>{a.score}% · {a.passed ? "Passed" : "Not passed"}</Badge>
                ) : (
                  <Badge variant="secondary">Submitted</Badge>
                )}
                <Link href={`/exams/take/${a.exam.accessCode}?attempt=${a.id}`} className="text-primary hover:underline">View</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
