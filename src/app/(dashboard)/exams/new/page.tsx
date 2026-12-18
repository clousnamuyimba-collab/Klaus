import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireRole } from "@/lib/auth/rbac";
import { createExam } from "@/server/actions/exams";

export const metadata: Metadata = { title: "New exam" };

export default async function NewExamPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireRole("INSTRUCTOR");
  const { error } = await searchParams;
  return (
    <form action={createExam} className="max-w-md space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">New exam</h1>
      <div className="space-y-2">
        <Label htmlFor="title">Exam title</Label>
        <Input id="title" name="title" placeholder="e.g. Term 1 Mathematics — Paper 1" required minLength={3} autoFocus />
        {error && <p className="text-sm text-destructive">The title needs at least 3 characters.</p>}
      </div>
      <Button type="submit">Create and add questions</Button>
    </form>
  );
}
