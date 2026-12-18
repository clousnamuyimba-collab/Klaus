import type { Metadata } from "next";
import { NewGroupForm } from "@/components/chat/new-group-form";

export const metadata: Metadata = { title: "New group" };

export default function NewGroupPage() {
  return (
    <div className="mx-auto max-w-md space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">New group</h1>
        <p className="text-sm text-muted-foreground">You&apos;ll get an invite link to share right after.</p>
      </div>
      <NewGroupForm />
    </div>
  );
}
