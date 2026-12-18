"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveInstructorProfile } from "@/server/actions/community";

type Values = { headline: string; bio: string; credentials: string[]; expertise: string[]; websiteUrl: string; linkedinUrl: string };

export function InstructorProfileForm({ initial }: { initial: Values }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [isPending, startTransition] = useTransition();

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await saveInstructorProfile(v);
          if (!res.ok) return void toast.error(res.message);
          toast.success("Profile saved. Welcome to the Instructor Studio!");
          router.push("/studio");
          router.refresh();
        });
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="headline">Headline</Label>
        <Input id="headline" placeholder="e.g. Senior Accountant & small-business coach" value={v.headline} onChange={(e) => setV({ ...v, headline: e.target.value })} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="bio">About you</Label>
        <Textarea id="bio" rows={5} value={v.bio} onChange={(e) => setV({ ...v, bio: e.target.value })} required minLength={50} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="credentials">Credentials (one per line)</Label>
        <Textarea id="credentials" rows={3} placeholder={"BSc Computer Science, Makerere University\nAWS Certified Developer"} value={v.credentials.join("\n")} onChange={(e) => setV({ ...v, credentials: e.target.value.split("\n") })} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="expertise">Areas of expertise (comma-separated)</Label>
        <Input id="expertise" value={v.expertise.join(", ")} onChange={(e) => setV({ ...v, expertise: e.target.value.split(",").map((s) => s.trim()) })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="web">Website</Label>
          <Input id="web" type="url" placeholder="https://" value={v.websiteUrl} onChange={(e) => setV({ ...v, websiteUrl: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="li">LinkedIn</Label>
          <Input id="li" type="url" placeholder="https://linkedin.com/in/…" value={v.linkedinUrl} onChange={(e) => setV({ ...v, linkedinUrl: e.target.value })} />
        </div>
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending && <Loader2 className="animate-spin" />} Save and open the Studio
      </Button>
    </form>
  );
}
