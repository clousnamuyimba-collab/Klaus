import { Badge } from "@/components/ui/badge";

const STATUS = {
  DRAFT: { label: "Draft", variant: "secondary" },
  IN_REVIEW: { label: "In review", variant: "warning" },
  PUBLISHED: { label: "Published", variant: "success" },
  ARCHIVED: { label: "Archived", variant: "outline" },
} as const;

export function CourseStatusBadge({ status }: { status: keyof typeof STATUS }) {
  const s = STATUS[status];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}
