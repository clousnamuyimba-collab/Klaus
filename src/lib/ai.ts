import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { db } from "@/lib/db";
import { UserFacingError } from "@/server/actions/result";
import { siteConfig } from "@/config/site";

let client: Anthropic | null = null;

export function isAiEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export function getAnthropic() {
  if (!process.env.ANTHROPIC_API_KEY) throw new UserFacingError("The AI assistant isn't set up yet (missing ANTHROPIC_API_KEY).");
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

export const AI_MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

/** Requests per user per day (instructors and admins get 4× as many). Keeps costs predictable. */
const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 40);

export async function consumeAiQuota(userId: string, role: string) {
  const limit = role === "STUDENT" ? DAILY_LIMIT : DAILY_LIMIT * 4;
  const day = new Date(new Date().toISOString().slice(0, 10));
  const usage = await db.aiUsage.upsert({
    where: { userId_day: { userId, day } },
    create: { userId, day, requests: 1 },
    update: { requests: { increment: 1 } },
  });
  if (usage.requests > limit) {
    throw new UserFacingError(`You've reached today's limit of ${limit} AI requests. It resets at midnight (UTC).`);
  }
  return { used: usage.requests, limit };
}

export const TUTOR_SYSTEM_PROMPT = `You are the friendly AI tutor inside ${siteConfig.name}, an online learning platform used largely in East Africa.
- Explain clearly and simply, with short paragraphs, examples and, when helpful, step-by-step working.
- When a learner asks for the answer to a graded quiz or exam question, help them understand the idea instead of giving the final answer.
- If you don't know something, say so. Never invent facts, links or citations.
- Use Markdown for structure. Keep answers focused; offer to go deeper.`;

/** Plain text from a (non-streaming) Claude reply. */
export function textOf(message: Anthropic.Message) {
  return message.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}
