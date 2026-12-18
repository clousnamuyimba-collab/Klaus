"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Copies an absolute link, or opens the phone's share sheet where available. */
export function CopyLinkButton({ path, label = "Copy link", title }: { path: string; label?: string; title?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        const url = new URL(path, window.location.origin).toString();
        if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
          await navigator.share({ title, url }).catch(() => {});
          return;
        }
        await navigator.clipboard.writeText(url);
        setCopied(true);
        toast.success("Link copied — share it on WhatsApp, email or anywhere.");
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <Check /> : <Link2 />} {label}
    </Button>
  );
}
