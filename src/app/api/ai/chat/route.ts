import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser, hasCourseAccess } from "@/lib/auth/rbac";
import { AI_MODEL, consumeAiQuota, getAnthropic, isAiEnabled, TUTOR_SYSTEM_PROMPT } from "@/lib/ai";
import { UserFacingError } from "@/server/actions/result";

export const runtime = "nodejs";
export const maxDuration = 60;

const bodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(8000) }))
    .min(1)
    .max(30),
  lessonId: z.cuid().optional(),
});

/** Streams a Claude reply as plain text. Optional lesson context grounds the answer in that lesson. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Please sign in.", { status: 401 });
  if (!isAiEnabled()) return new Response("The AI assistant isn't set up yet.", { status: 503 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response("Invalid request.", { status: 400 });
  const { messages, lessonId } = parsed.data;
  if (messages.at(-1)?.role !== "user") return new Response("Invalid request.", { status: 400 });

  let system = TUTOR_SYSTEM_PROMPT;
  if (lessonId) {
    const lesson = await db.lesson.findUnique({
      where: { id: lessonId },
      select: { title: true, description: true, content: true, isFreePreview: true, module: { select: { title: true, course: { select: { id: true, title: true, instructorId: true } } } } },
    });
    const course = lesson?.module.course;
    const allowed =
      lesson && course && (lesson.isFreePreview || user.role === "ADMIN" || course.instructorId === user.id || (await hasCourseAccess(user.id, course.id)));
    if (!allowed) return new Response("You don't have access to this lesson.", { status: 403 });
    system += `\n\nThe learner is studying this lesson. Use it as your main source, and say when something goes beyond it.\n<lesson course="${course.title}" module="${lesson.module.title}" title="${lesson.title}">\n${[lesson.description, lesson.content].filter(Boolean).join("\n\n").slice(0, 20_000)}\n</lesson>`;
  }

  try {
    await consumeAiQuota(user.id, user.role);
  } catch (e) {
    if (e instanceof UserFacingError) return new Response(e.message, { status: 429 });
    throw e;
  }

  const stream = getAnthropic().messages.stream({ model: AI_MODEL, max_tokens: 2000, system, messages });
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
      } catch (e) {
        console.error("AI stream failed", e);
        controller.enqueue(encoder.encode("\n\n_Sorry — the assistant hit a problem. Please try again._"));
      } finally {
        controller.close();
      }
    },
    cancel() {
      stream.abort();
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
