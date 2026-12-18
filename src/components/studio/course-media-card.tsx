"use client";

import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { CourseThumbnail } from "@/components/catalog/course-thumbnail";
import { UploadButton } from "./uploads";

type Props = { courseId: string; title: string; imageUrl: string | null; syllabusPdfUrl: string | null };

export function CourseMediaCard({ courseId, title, imageUrl, syllabusPdfUrl }: Props) {
  const router = useRouter();
  const done = (what: string) => () => {
    toast.success(`${what} uploaded`);
    router.refresh();
  };
  const failed = (e: Error) => {
    toast.error(e.message);
  };

  return (
    <section className="space-y-5 rounded-xl border p-5">
      <div className="space-y-3">
        <h2 className="font-semibold">Course image</h2>
        <CourseThumbnail title={title} imageUrl={imageUrl} className="rounded-lg" />
        <UploadButton endpoint="courseImage" input={{ courseId }} onClientUploadComplete={done("Image")} onUploadError={failed} />
        <p className="text-xs text-muted-foreground">16:9, at least 1280×720. JPG or PNG up to 4 MB.</p>
      </div>
      <div className="space-y-3 border-t pt-5">
        <h2 className="font-semibold">Syllabus PDF</h2>
        {syllabusPdfUrl ? (
          <a href={syllabusPdfUrl} target="_blank" rel="noopener" className="flex items-center gap-2 text-sm text-primary hover:underline">
            <FileText className="size-4" /> View current syllabus
          </a>
        ) : (
          <p className="text-sm text-muted-foreground">Optional. Learners can download it from the course page.</p>
        )}
        <UploadButton endpoint="syllabusPdf" input={{ courseId }} onClientUploadComplete={done("Syllabus")} onUploadError={failed} />
      </div>
    </section>
  );
}
