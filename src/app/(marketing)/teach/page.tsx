import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, Upload, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/rbac";
import { InstructorProfileForm } from "@/components/studio/instructor-profile-form";

export const metadata: Metadata = { title: "Teach on HubTeacher", description: "Share what you know and earn from every enrollment." };

export default async function TeachPage() {
  const user = await getCurrentUser();
  const profile = user ? await db.instructorProfile.findUnique({ where: { userId: user.id } }) : null;

  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-16 sm:px-6">
      <div className="space-y-4 text-center">
        <h1 className="text-4xl font-bold tracking-tight">Teach what you know</h1>
        <p className="mx-auto max-w-2xl text-lg text-muted-foreground">
          Build a course with video lessons and quizzes, and earn 70% of every sale — paid by card or Mobile Money.
        </p>
      </div>
      <div className="grid gap-6 sm:grid-cols-3">
        {[
          { icon: Upload, title: "Build your course", text: "Drag-and-drop curriculum builder with HD video hosting." },
          { icon: BarChart3, title: "See what works", text: "Track enrollments, video drop-off and quiz results." },
          { icon: Wallet, title: "Get paid", text: "Earn from every enrollment, in your currency." },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="space-y-2 rounded-xl border p-6">
            <Icon className="size-7 text-primary" />
            <p className="font-semibold">{title}</p>
            <p className="text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </div>

      <section className="mx-auto max-w-2xl rounded-xl border p-6 sm:p-8">
        {!user ? (
          <div className="space-y-4 text-center">
            <p className="font-medium">Create a free account to start teaching.</p>
            <Button asChild>
              <Link href="/sign-up?redirect_url=/teach">Get started</Link>
            </Button>
          </div>
        ) : (
          <>
            <h2 className="mb-1 text-xl font-semibold">{profile ? "Your instructor profile" : "Set up your instructor profile"}</h2>
            <p className="mb-6 text-sm text-muted-foreground">
              This appears on your course pages. Your courses go live after a quick review by our team.
            </p>
            <InstructorProfileForm
              initial={{
                headline: profile?.headline ?? "",
                bio: profile?.bio ?? "",
                credentials: profile?.credentials ?? [],
                expertise: profile?.expertise ?? [],
                websiteUrl: profile?.websiteUrl ?? "",
                linkedinUrl: profile?.linkedinUrl ?? "",
              }}
            />
          </>
        )}
      </section>
    </div>
  );
}
