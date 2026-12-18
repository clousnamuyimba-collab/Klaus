"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { enrollInCourse } from "@/server/actions/enrollment";

type Props = {
  courseId: string;
  courseSlug: string;
  isEnrolled: boolean;
  isSignedIn: boolean;
  priceLabel: string;
  isFree: boolean;
};

export function EnrollButton({ courseId, courseSlug, isEnrolled, isSignedIn, priceLabel, isFree }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  if (isEnrolled) {
    return (
      <Button size="lg" className="w-full" asChild>
        <Link href={`/learn/${courseSlug}`}>Go to course</Link>
      </Button>
    );
  }

  if (!isSignedIn) {
    return (
      <Button size="lg" className="w-full" asChild>
        <Link href={`/sign-up?redirect_url=${encodeURIComponent(`/courses/${courseSlug}`)}`}>
          {isFree ? "Enroll for free" : `Enroll · ${priceLabel}`}
        </Link>
      </Button>
    );
  }

  return (
    <Button
      size="lg"
      className="w-full"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const result = await enrollInCourse(courseId);
          if (result.ok) {
            toast.success("You're enrolled!");
            router.push(`/learn/${result.courseSlug}`);
          } else if (result.reason === "payment_required") {
            router.push(`/checkout/${courseId}`);
          } else {
            toast.error(result.message);
          }
        })
      }
    >
      {isPending && <Loader2 className="animate-spin" />}
      {isFree ? "Enroll for free" : `Enroll · ${priceLabel}`}
    </Button>
  );
}
