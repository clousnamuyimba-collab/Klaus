import Image from "next/image";
import { BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";

/** Gradient placeholder picked from the title, so courses without an image still look distinct. */
const GRADIENTS = [
  "from-blue-500 to-indigo-600",
  "from-emerald-500 to-teal-600",
  "from-orange-400 to-rose-500",
  "from-violet-500 to-fuchsia-600",
  "from-sky-500 to-cyan-600",
  "from-amber-400 to-orange-600",
];

export function CourseThumbnail({ title, imageUrl, className }: { title: string; imageUrl: string | null; className?: string }) {
  if (imageUrl) {
    return (
      <div className={cn("relative aspect-video overflow-hidden bg-muted", className)}>
        <Image src={imageUrl} alt="" fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
      </div>
    );
  }
  const hash = [...title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (
    <div className={cn("flex aspect-video items-center justify-center bg-gradient-to-br", GRADIENTS[hash % GRADIENTS.length], className)}>
      <BookOpen className="size-10 text-white/80" />
    </div>
  );
}
