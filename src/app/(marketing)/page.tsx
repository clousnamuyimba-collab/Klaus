import Link from "next/link";
import { Award, ClipboardList, MessagesSquare, PlayCircle, Smartphone, Sparkles, Users, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CourseCard } from "@/components/catalog/course-card";
import { getCatalogCategories, getFeaturedCourses } from "@/server/queries/courses";

export default async function HomePage() {
  const [featured, categories] = await Promise.all([getFeaturedCourses(8), getCatalogCategories()]);

  return (
    <>
      <section className="border-b bg-gradient-to-b from-primary/10 to-background">
        <div className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 py-20 sm:px-6">
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">
            Teach, learn and meet — all in one place
          </h1>
          <p className="max-w-2xl text-lg text-muted-foreground">
            Courses, live video classes that work on slow internet, group chats, interactive exams and an AI tutor — built for teachers and learners in Africa and everywhere.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/courses">Explore courses</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/sign-up">Join for free</Link>
            </Button>
          </div>
        </div>
      </section>

      {categories.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <h2 className="mb-4 text-xl font-semibold">Browse by category</h2>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Button key={c.slug} variant="outline" className="rounded-full" asChild>
                <Link href={`/courses?category=${c.slug}`}>
                  {c.name} <span className="text-muted-foreground">{c.count}</span>
                </Link>
              </Button>
            ))}
          </div>
        </section>
      )}

      {featured.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="mb-6 flex items-end justify-between">
            <h2 className="text-2xl font-semibold">Most popular courses</h2>
            <Link href="/courses?sort=popular" className="text-sm font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        </section>
      )}

      <section className="border-t bg-muted/40">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {[
            { icon: Video, title: "Live classes", text: "Zoom-style classes with screen sharing, hand raise and reactions — plus a data-saver and audio-only mode for weak networks." },
            { icon: MessagesSquare, title: "Group chats", text: "Photos, videos, voice notes, polls, YouTube links and an AI helper in every group. Join with one link." },
            { icon: ClipboardList, title: "Interactive exams", text: "Timed exams with instant marking, essay questions and AI-written question banks." },
            { icon: Sparkles, title: "AI tutor", text: "Ask about any lesson and get clear, step-by-step help — day or night." },
            { icon: PlayCircle, title: "Video courses", text: "Upload videos or paste YouTube links. Progress, quizzes and resume built in." },
            { icon: Award, title: "Certificates", text: "Verifiable certificates with a QR code when learners finish a course." },
            { icon: Users, title: "For every teacher", text: "Anyone can apply to teach and build courses in minutes." },
            { icon: Smartphone, title: "Pay your way", text: "Cards worldwide, plus MTN and Airtel Mobile Money." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="space-y-2">
              <Icon className="size-8 text-primary" />
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
