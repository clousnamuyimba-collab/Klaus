"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CHAT_POLL_MS } from "@/lib/chat";
import type { Msg } from "./types";

/**
 * Keeps an open conversation fresh by polling. Polling only runs while the
 * tab is visible, and the state only changes when something actually changed.
 */
export function useMessages(groupId: string) {
  const [messages, setMessages] = useState<Msg[] | null>(null);
  const [older, setOlder] = useState<Msg[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const lastJson = useRef("");

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/chat/${groupId}/messages`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const text = await res.text();
    if (text === lastJson.current) return;
    lastJson.current = text;
    setMessages((JSON.parse(text) as { messages: Msg[] }).messages);
  }, [groupId]);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, CHAT_POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const loadOlder = useCallback(async () => {
    const first = older[0] ?? messages?.[0];
    if (!first) return;
    const res = await fetch(`/api/chat/${groupId}/messages?before=${encodeURIComponent(first.createdAt)}`);
    if (!res.ok) return;
    const { messages: more } = (await res.json()) as { messages: Msg[] };
    if (more.length === 0) setHasMore(false);
    setOlder((o) => [...more, ...o]);
  }, [groupId, messages, older]);

  const all = messages ? [...older.filter((o) => !messages.some((m) => m.id === o.id)), ...messages] : null;
  return { messages: all, refresh, loadOlder, hasMore: hasMore && (messages?.length ?? 0) >= 60 };
}
