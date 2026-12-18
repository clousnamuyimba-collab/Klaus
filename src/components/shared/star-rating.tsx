import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function StarRating({ value, className, size = "sm" }: { value: number; className?: string; size?: "sm" | "md" }) {
  const px = size === "sm" ? "size-3.5" : "size-5";
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`Rated ${value.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        return (
          <span key={i} className={cn("relative", px)}>
            <Star className={cn("absolute inset-0 text-warning/40", px)} />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className={cn("fill-warning text-warning", px)} />
            </span>
          </span>
        );
      })}
    </span>
  );
}
