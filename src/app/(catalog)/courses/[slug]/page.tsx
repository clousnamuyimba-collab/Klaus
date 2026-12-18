import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  FileDown,
  FileText,
  Globe,
  HelpCircle,
  PlayCircle,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StarRating } from "@/components/shared/star-rating";
import { CourseThumbnail } from "@/components/catalog/course-thumbnail";
import { EnrollButton } from "@/components/catalog/enroll-button";
import { ReviewForm } from "@/components/catalog/review-form";
import { db } from "@/lib/db";
import { LEVEL_LABELS } from "@/config/site";
import { getCurrentUser } from "@/lib/auth/rbac";
import { formatCount, formatDuration, formatPrice, formatTimestamp } from "@/lib/utils";
import {
  getCourseBySlug,
  getCourseReviews,
  getCourseStats,
  getEnrollment,
  getInstructorStats,
} from "@/server/queries/courses";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const course = await getCourseBySlug((await params).slug);
  if (!course) return { title: "Course not found" };
  return {
    title: course.title,
    description: course.subtitle ?? undefined,
    openGraph: { title: course.title, description: course.subtitle ?? undefined, images: course.imageUrl ? [course.imageUrl] : [] },
  };
}

export default async function CoursePage({ params }: PageProps) {
  const course = await getCourseBySlug((await params).slug);
  if (!course) notFound();

  const user = await getCurrentUser();
  const [stats, reviews, instructorStats, enrollment] = await Promise.all([
    getCourseStats(course.id, course.enrollmentCount, course.completionCount),
    getCourseReviews(course.id),
    getInstructorStats(course.instructor.id),
    user ? getEnrollment(user.id, course.id) : null,
  ]);

  const rating = Number(course.avgRating);
  const myReview =
    user && enrollment && enrollment.progressPercent >= 20
      ? await db.review.findUnique({ where: { userId_courseId: { userId: user.id, courseId: course.id } }, select: { rating: true, comment: true } })
      : null;
  const canReview = !!user && !!enrollment && enrollment.progressPercent >= 20 && enrollment.status !== "REFUNDED";
  const isEnrolled =
    !!enrollment &&
    (enrollment.status === "ACTIVE" || enrollment.status === "COMPLETED") &&
    (!enrollment.accessExpiresAt || enrollment.accessExpiresAt > new Date());
  const quizCount = course.modules.filter((m) => m.quiz).length;
  const profile = course.instructor.instructorProfile;
  const maxRatingCount = Math.max(1, ...stats.ratingCounts.map((r) => r.count));

  return (
    <div>
      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="bg-slate-950 text-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            {course.category && (
              <Badge variant="secondary" className="bg-white/10 text-white">
                {course.category.name}
              </Badge>
            )}
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{course.title}</h1>
            {course.subtitle && <p className="text-lg text-slate-300">{course.subtitle}</p>}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {course.ratingCount > 0 && (
                <span className="flex items-center gap-1.5">
                  <span className="font-semibold text-warning">{rating.toFixed(1)}</span>
                  <StarRating value={rating} />
                  <span className="text-slate-300">({formatCount(course.ratingCount)} ratings)</span>
                </span>
              )}
              <span className="flex items-center gap-1.5 text-slate-300">
                <Users className="size-4" /> {formatCount(course.enrollmentCount)} learners
              </span>
            </div>

            <p className="text-sm text-slate-300">
              Taught by <span className="font-medium text-white">{course.instructor.name}</span>
              {profile?.headline && <> · {profile.headline}</>}
            </p>

            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-300">
              <span className="flex items-center gap-1.5">
                <BarChart3 className="size-4" /> {LEVEL_LABELS[course.level]}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="size-4" /> {formatDuration(course.durationSeconds)} total
              </span>
              <span className="flex items-center gap-1.5">
                <Globe className="size-4" /> {new Intl.DisplayNames(["en"], { type: "language" }).of(course.language) ?? course.language}
              </span>
              <span>Updated {course.updatedAt.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</span>
            </div>
          </div>

          {/* ── Purchase card ─────────────────────────────────── */}
          <Card className="h-fit gap-0 overflow-hidden py-0 text-card-foreground lg:row-span-2">
            <CourseThumbnail title={course.title} imageUrl={course.imageUrl} />
            <CardContent className="space-y-4 p-6">
              <p className="text-3xl font-bold">{formatPrice(course.price, course.currency)}</p>
              {enrollment && isEnrolled && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-sm">
                    <span>Your progress</span>
                    <span className="font-medium">{enrollment.progressPercent}%</span>
                  </div>
                  <Progress value={enrollment.progressPercent} />
                </div>
              )}
              <EnrollButton
                courseId={course.id}
                courseSlug={course.slug}
                isEnrolled={isEnrolled}
                isSignedIn={!!user}
                isFree={course.price === 0}
                priceLabel={formatPrice(course.price, course.currency)}
              />
              <ul className="space-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <PlayCircle className="size-4 text-muted-foreground" /> {course.lessonCount} lessons ·{" "}
                  {formatDuration(course.durationSeconds)} of video
                </li>
                {quizCount > 0 && (
                  <li className="flex items-center gap-2">
                    <HelpCircle className="size-4 text-muted-foreground" /> {quizCount} graded{" "}
                    {quizCount === 1 ? "quiz" : "quizzes"}
                  </li>
                )}
                <li className="flex items-center gap-2">
                  <Award className="size-4 text-muted-foreground" /> Verifiable certificate of completion
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-muted-foreground" /> Learn at your own pace
                </li>
              </ul>
              {(course.syllabusPdfUrl || course.attachments.length > 0) && (
                <div className="space-y-2 border-t pt-4">
                  {course.syllabusPdfUrl && (
                    <a href={course.syllabusPdfUrl} className="flex items-center gap-2 text-sm text-primary hover:underline" download>
                      <FileDown className="size-4" /> Download syllabus (PDF)
                    </a>
                  )}
                  {course.attachments.map((a) => (
                    <a key={a.id} href={a.url} className="flex items-center gap-2 text-sm text-primary hover:underline" download>
                      <FileDown className="size-4" /> {a.name}
                    </a>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-12">
          {/* ── What you'll learn ─────────────────────────────── */}
          {course.learningOutcomes.length > 0 && (
            <section className="rounded-xl border p-6">
              <h2 className="mb-4 text-xl font-semibold">What you&apos;ll learn</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {course.learningOutcomes.map((o) => (
                  <li key={o} className="flex gap-2 text-sm">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> {o}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* ── Learner statistics ────────────────────────────── */}
          <section>
            <h2 className="mb-4 text-xl font-semibold">Learner outcomes</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <StatTile label="Learners enrolled" value={formatCount(course.enrollmentCount)} />
              <StatTile
                label="Completion rate"
                value={stats.completionRate === null ? "—" : `${stats.completionRate}%`}
                hint={stats.completionRate === null ? "Not enough data yet" : `${formatCount(course.completionCount)} finished`}
              />
              <StatTile
                label="Average rating"
                value={course.ratingCount > 0 ? rating.toFixed(1) : "—"}
                hint={course.ratingCount > 0 ? `${formatCount(course.ratingCount)} ratings` : "No ratings yet"}
              />
            </div>
          </section>

          {/* ── Syllabus ──────────────────────────────────────── */}
          <section>
            <div className="mb-4 flex items-end justify-between gap-4">
              <h2 className="text-xl font-semibold">Syllabus</h2>
              <p className="text-sm text-muted-foreground">
                {course.modules.length} modules · {course.lessonCount} lessons · {formatDuration(course.durationSeconds)}
              </p>
            </div>
            <Accordion type="multiple" defaultValue={course.modules[0] ? [course.modules[0].id] : []} className="rounded-xl border">
              {course.modules.map((m, i) => {
                const moduleSeconds = m.lessons.reduce((sum, l) => sum + l.durationSeconds, 0);
                return (
                  <AccordionItem key={m.id} value={m.id} className="px-5">
                    <AccordionTrigger className="hover:no-underline">
                      <div>
                        <p className="text-xs font-normal text-muted-foreground">Module {i + 1}</p>
                        <p className="text-base">{m.title}</p>
                        <p className="mt-1 text-xs font-normal text-muted-foreground">
                          {m.lessons.length} lessons · {formatDuration(moduleSeconds)}
                          {m.quiz && " · 1 quiz"}
                        </p>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      {m.description && <p className="mb-3 text-muted-foreground">{m.description}</p>}
                      <ul className="divide-y">
                        {m.lessons.map((l) => (
                          <li key={l.id} className="flex items-center gap-3 py-2.5">
                            {l.type === "VIDEO" || l.type === "YOUTUBE" ? (
                              <PlayCircle className="size-4 shrink-0 text-muted-foreground" />
                            ) : (
                              <FileText className="size-4 shrink-0 text-muted-foreground" />
                            )}
                            <span className="flex-1">{l.title}</span>
                            {l.isFreePreview && (
                              <Badge variant="outline" className="text-primary">
                                Preview
                              </Badge>
                            )}
                            {l.durationSeconds > 0 && (
                              <span className="text-xs text-muted-foreground tabular-nums">{formatTimestamp(l.durationSeconds)}</span>
                            )}
                          </li>
                        ))}
                        {m.quiz && (
                          <li className="flex items-center gap-3 py-2.5">
                            <HelpCircle className="size-4 shrink-0 text-muted-foreground" />
                            <span className="flex-1">{m.quiz.title}</span>
                            <span className="text-xs text-muted-foreground">{m.quiz._count.questions} questions</span>
                          </li>
                        )}
                      </ul>
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
          </section>

          {/* ── Description & requirements ───────────────────── */}
          {course.description && (
            <section>
              <h2 className="mb-3 text-xl font-semibold">About this course</h2>
              <div className="space-y-3 whitespace-pre-line text-muted-foreground">{course.description}</div>
            </section>
          )}
          {course.requirements.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-semibold">Requirements</h2>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                {course.requirements.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </section>
          )}

          {/* ── Instructor ───────────────────────────────────── */}
          <section>
            <h2 className="mb-4 text-xl font-semibold">Your instructor</h2>
            <div className="flex flex-col gap-5 rounded-xl border p-6 sm:flex-row">
              <Avatar className="size-20">
                <AvatarImage src={course.instructor.imageUrl ?? undefined} alt="" />
                <AvatarFallback className="text-xl">{course.instructor.name?.[0] ?? "?"}</AvatarFallback>
              </Avatar>
              <div className="flex-1 space-y-3">
                <div>
                  <p className="flex items-center gap-2 text-lg font-semibold">
                    {course.instructor.name}
                    {profile?.isVerified && (
                      <Badge variant="success">
                        <ShieldCheck /> Verified
                      </Badge>
                    )}
                  </p>
                  {profile?.headline && <p className="text-sm text-muted-foreground">{profile.headline}</p>}
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                  <span>{formatCount(instructorStats.studentCount)} learners</span>
                  <span>{instructorStats.courseCount} courses</span>
                  <span>{formatCount(instructorStats.reviewCount)} reviews</span>
                </div>
                {profile && profile.credentials.length > 0 && (
                  <ul className="space-y-1 text-sm">
                    {profile.credentials.map((c) => (
                      <li key={c} className="flex gap-2">
                        <Award className="mt-0.5 size-4 shrink-0 text-primary" /> {c}
                      </li>
                    ))}
                  </ul>
                )}
                {profile?.bio && <p className="text-sm whitespace-pre-line text-muted-foreground">{profile.bio}</p>}
              </div>
            </div>
          </section>

          {/* ── Reviews ──────────────────────────────────────── */}
          <section>
            <h2 className="mb-4 text-xl font-semibold">Learner reviews</h2>
            {canReview && (
              <div className="mb-6">
                <ReviewForm courseId={course.id} initial={myReview ?? undefined} />
              </div>
            )}
            {course.ratingCount === 0 ? (
              <p className="text-muted-foreground">No reviews yet. Enrolled learners can leave the first one.</p>
            ) : (
              <div className="grid gap-8 md:grid-cols-[220px_1fr]">
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="text-4xl font-bold">{rating.toFixed(1)}</span>
                    <div>
                      <StarRating value={rating} size="md" />
                      <p className="text-xs text-muted-foreground">{formatCount(course.ratingCount)} ratings</p>
                    </div>
                  </div>
                  {stats.ratingCounts.map((r) => (
                    <div key={r.stars} className="flex items-center gap-2 text-sm">
                      <span className="w-12 shrink-0">{r.stars} stars</span>
                      <Progress value={(r.count / maxRatingCount) * 100} className="h-1.5" />
                      <span className="w-8 shrink-0 text-right text-xs text-muted-foreground">{r.count}</span>
                    </div>
                  ))}
                </div>
                <ul className="space-y-5">
                  {reviews.map((r) => (
                    <li key={r.id} className="space-y-1.5 border-b pb-5 last:border-0">
                      <div className="flex items-center gap-2">
                        <Avatar className="size-7">
                          <AvatarImage src={r.user.imageUrl ?? undefined} alt="" />
                          <AvatarFallback className="text-xs">{r.user.name?.[0] ?? "?"}</AvatarFallback>
                        </Avatar>
                        <span className="text-sm font-medium">{r.user.name ?? "Learner"}</span>
                        <StarRating value={r.rating} />
                        <span className="text-xs text-muted-foreground">
                          {r.createdAt.toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">{r.comment}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
