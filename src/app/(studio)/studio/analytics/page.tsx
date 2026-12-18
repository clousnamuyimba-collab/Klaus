import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/rbac";
import { getAnalyticsOverview, getCourseDeepDive } from "@/server/queries/analytics";
import { DropOffChart, EnrollmentsChart, LessonCompletionChart } from "@/components/studio/charts";
import { AnalyticsFilters } from "@/components/studio/analytics-filters";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Analytics" };

type Props = { searchParams: Promise<{ course?: string; lesson?: string }> };

export default async function AnalyticsPage({ searchParams }: Props) {
  const user = await requireRole("INSTRUCTOR");
  const { course: courseId, lesson } = await searchParams;

  const myCourses = await db.course.findMany({ where: { instructorId: user.id }, orderBy: { title: "asc" }, select: { id: true, title: true } });
  const overview = await getAnalyticsOverview(user, courseId);
  const deepDive = courseId && overview.courses.length ? await getCourseDeepDive(courseId, lesson) : null;

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">Analytics</h1>
        <AnalyticsFilters courses={myCourses} lessons={deepDive?.videoLessons} />
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Key numbers">
        <Stat label="Total enrollments" value={overview.enrollments.toLocaleString()} />
        <Stat label="Completion rate" value={overview.completionRate === null ? "—" : `${overview.completionRate}%`} />
        <Stat
          label="Your earnings"
          value={overview.revenue.length ? overview.revenue.map((r) => formatPrice(r.earnings, r.currency)).join(" + ") : "—"}
          hint={overview.revenue.length ? `Gross sales ${overview.revenue.map((r) => formatPrice(r.gross, r.currency)).join(" + ")}` : "No paid sales yet"}
        />
        <Stat
          label="Quiz average"
          value={overview.quizAverage === null ? "—" : `${overview.quizAverage}%`}
          hint={overview.quizPassRate === null ? "No attempts yet" : `${overview.quizPassRate}% of ${overview.quizAttempts} attempts passed`}
        />
      </section>

      <section className="rounded-xl border p-5">
        <h2 className="font-semibold">New enrollments</h2>
        <p className="mb-4 text-sm text-muted-foreground">Last 30 days</p>
        <EnrollmentsChart data={overview.enrollmentsByDay} />
      </section>

      {!deepDive && overview.courses.length > 0 && (
        <section className="rounded-xl border">
          <h2 className="border-b p-5 font-semibold">Courses</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="p-3 font-medium">Course</th>
                <th className="p-3 text-right font-medium">Learners</th>
                <th className="p-3 text-right font-medium">Completed</th>
                <th className="p-3 text-right font-medium">Rating</th>
              </tr>
            </thead>
            <tbody>
              {overview.courses.map((c) => (
                <tr key={c.id} className="border-b last:border-0">
                  <td className="p-3">
                    <a href={`?course=${c.id}`} className="font-medium hover:text-primary hover:underline">
                      {c.title}
                    </a>
                  </td>
                  <td className="p-3 text-right tabular-nums">{c.enrollmentCount}</td>
                  <td className="p-3 text-right tabular-nums">
                    {c.enrollmentCount ? Math.round((c.completionCount / c.enrollmentCount) * 100) : 0}%
                  </td>
                  <td className="p-3 text-right tabular-nums">{c.ratingCount ? c.avgRating.toFixed(1) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {deepDive && (
        <>
          <div className="grid gap-6 xl:grid-cols-2">
            <section className="rounded-xl border p-5">
              <h2 className="font-semibold">Video drop-off</h2>
              <p className="mb-4 text-sm text-muted-foreground">Share of viewers who reached each point of the selected video</p>
              {deepDive.dropOff.length ? (
                <>
                  <DropOffChart data={deepDive.dropOff} />
                  <table className="mt-4 w-full text-xs text-muted-foreground">
                    <caption className="sr-only">Drop-off data</caption>
                    <tbody>
                      <tr>
                        {deepDive.dropOff.map((p) => (
                          <td key={p.percent} className="text-center">
                            <div>{p.percent}%</div>
                            <div className="font-medium text-foreground tabular-nums">{p.viewers}%</div>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No processed video lessons yet.</p>
              )}
            </section>

            <section className="rounded-xl border p-5">
              <h2 className="font-semibold">Quizzes</h2>
              <p className="mb-4 text-sm text-muted-foreground">How learners perform on each module quiz</p>
              {deepDive.quizzes.length === 0 ? (
                <p className="text-sm text-muted-foreground">This course has no quizzes yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr className="border-b">
                      <th className="py-2 font-medium">Quiz</th>
                      <th className="py-2 text-right font-medium">Attempts</th>
                      <th className="py-2 text-right font-medium">Avg score</th>
                      <th className="py-2 text-right font-medium">Pass rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deepDive.quizzes.map((q) => (
                      <tr key={q.id} className="border-b align-top last:border-0">
                        <td className="py-2 pr-2">
                          <p className="font-medium">{q.title}</p>
                          {q.hardest && (
                            <p className="text-xs text-muted-foreground">
                              Hardest: “{q.hardest.prompt.slice(0, 60)}
                              {q.hardest.prompt.length > 60 ? "…" : ""}” ({q.hardest.correctRate}% correct)
                            </p>
                          )}
                        </td>
                        <td className="py-2 text-right tabular-nums">{q.attempts}</td>
                        <td className="py-2 text-right tabular-nums">{q.averageScore === null ? "—" : `${q.averageScore}%`}</td>
                        <td className="py-2 text-right tabular-nums">{q.passRate === null ? "—" : `${q.passRate}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <section className="rounded-xl border p-5">
            <h2 className="font-semibold">Lesson completion</h2>
            <p className="mb-4 text-sm text-muted-foreground">Share of the {deepDive.enrolled} enrolled learners who completed each lesson</p>
            <LessonCompletionChart data={deepDive.lessons.map((l) => ({ title: l.title, completionRate: l.completionRate }))} />
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-muted-foreground">Show as table</summary>
              <table className="mt-2 w-full">
                <thead className="text-left text-muted-foreground">
                  <tr className="border-b">
                    <th className="py-2 font-medium">Lesson</th>
                    <th className="py-2 text-right font-medium">Started</th>
                    <th className="py-2 text-right font-medium">Completed</th>
                    <th className="py-2 text-right font-medium">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {deepDive.lessons.map((l) => (
                    <tr key={l.id} className="border-b last:border-0">
                      <td className="py-1.5">
                        {l.title} <span className="text-xs text-muted-foreground">· {l.module}</span>
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{l.started}</td>
                      <td className="py-1.5 text-right tabular-nums">{l.completed}</td>
                      <td className="py-1.5 text-right tabular-nums">{l.completionRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
