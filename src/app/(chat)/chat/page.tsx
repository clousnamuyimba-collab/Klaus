import type { Metadata } from "next";
import Link from "next/link";
import { MessagesSquare, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Chat" };

export default async function ChatHome({ searchParams }: { searchParams: Promise<{ invalid?: string }> }) {
  const { invalid } = await searchParams;
  return (
    <div className="hidden h-full flex-col items-center justify-center gap-4 p-8 text-center md:flex">
      <MessagesSquare className="size-14 text-primary" />
      <h1 className="text-2xl font-semibold">Group chats</h1>
      <p className="max-w-sm text-muted-foreground">
        Create a group and share its invite link. Send photos, videos, voice notes, polls and YouTube links — or type <b>@ai</b> to ask the AI assistant.
      </p>
      {invalid && <p className="text-sm text-destructive">That invite link is no longer valid.</p>}
      <Button asChild>
        <Link href="/chat/new">
          <Plus /> New group
        </Link>
      </Button>
    </div>
  );
}
