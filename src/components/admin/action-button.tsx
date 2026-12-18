"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type Props = {
  action: () => Promise<{ ok: boolean; message?: string }>;
  label: string;
  success?: string;
  confirmText?: string;
  variant?: "default" | "outline" | "ghost" | "destructive" | "secondary";
};

/** Runs a bound server action with a pending state and a toast. */
export function ActionButton({ action, label, success, confirmText, variant = "outline" }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant={variant}
      disabled={isPending}
      onClick={() => {
        if (confirmText && !confirm(confirmText)) return;
        startTransition(async () => {
          const res = await action();
          if (!res.ok) return void toast.error(res.message ?? "Something went wrong.");
          if (success) toast.success(success);
          router.refresh();
        });
      }}
    >
      {isPending && <Loader2 className="animate-spin" />} {label}
    </Button>
  );
}

export function RoleSelect({ action, value, disabled }: { action: (role: string) => Promise<{ ok: boolean; message?: string }>; value: string; disabled?: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <select
      aria-label="Role"
      className="h-8 rounded-md border bg-background px-2 text-sm"
      value={value}
      disabled={disabled || isPending}
      onChange={(e) => {
        const role = e.target.value;
        startTransition(async () => {
          const res = await action(role);
          if (!res.ok) return void toast.error(res.message ?? "Could not change role.");
          toast.success("Role updated");
          router.refresh();
        });
      }}
    >
      <option value="STUDENT">Student</option>
      <option value="INSTRUCTOR">Instructor</option>
      <option value="ADMIN">Admin</option>
    </select>
  );
}
