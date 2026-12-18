import { notFound } from "next/navigation";
import { getLearnContext } from "@/server/queries/learn";
import { getCourseOutline } from "@/server/services/progress";
import { ClassroomShell } from "@/components/player/classroom-shell";

type Props = { children: React.ReactNode; params: Promise<{ courseSlug: string }> };

export default async function ClassroomLayout({ children, params }: Props) {
  const ctx = await getLearnContext((await params).courseSlug);
  if (!ctx) notFound();

  const outline = await getCourseOutline(ctx.course.id, ctx.user.id);

  return (
    <ClassroomShell
      course={{ slug: ctx.course.slug, title: ctx.course.title }}
      outline={outline}
      hasFullAccess={ctx.hasFullAccess}
      isEnrolled={ctx.isEnrolled}
    >
      {children}
    </ClassroomShell>
  );
}
