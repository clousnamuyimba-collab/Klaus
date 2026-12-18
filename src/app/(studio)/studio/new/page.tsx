import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createCourse } from "@/server/actions/studio";

export const metadata: Metadata = { title: "New course" };

export default async function NewCoursePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Name your course</h1>
        <p className="text-muted-foreground">Don&apos;t worry — you can change it later.</p>
      </div>
      <form action={createCourse} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="title">Course title</Label>
          <Input id="title" name="title" placeholder="e.g. Introduction to Data Analysis" minLength={5} maxLength={120} required autoFocus />
          {error && <p className="text-sm text-destructive">The title must be between 5 and 120 characters.</p>}
        </div>
        <Button type="submit">Create course</Button>
      </form>
    </div>
  );
}
