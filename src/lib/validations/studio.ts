import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@/lib/utils";

const lines = z
  .array(z.string().trim().max(200))
  .max(20)
  .transform((a) => a.filter(Boolean));

export const courseDetailsSchema = z.object({
  title: z.string().trim().min(5, "Title must be at least 5 characters").max(120),
  subtitle: z.string().trim().max(200).optional().default(""),
  description: z.string().trim().max(10_000).optional().default(""),
  categoryId: z.cuid().nullable().optional(),
  level: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED", "ALL_LEVELS"]),
  language: z.string().trim().min(2).max(10).default("en"),
  /** Entered in major units (e.g. 49.99); converted to minor units on save. */
  price: z.coerce.number().min(0).max(100_000_000),
  currency: z.enum(SUPPORTED_CURRENCIES),
  includedInSubscription: z.boolean(),
  learningOutcomes: lines,
  requirements: lines,
});
export type CourseDetailsInput = z.output<typeof courseDetailsSchema>;

export const moduleSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  description: z.string().trim().max(1000).optional().default(""),
  isPublished: z.boolean().optional(),
});

export const lessonSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(150),
  description: z.string().trim().max(2000).optional().default(""),
  type: z.enum(["VIDEO", "ARTICLE", "RESOURCE", "YOUTUBE"]),
  /** For YOUTUBE lessons: the pasted link, and the length the browser detected. */
  youtubeUrl: z.string().trim().max(500).optional(),
  youtubeDurationSeconds: z.coerce.number().int().min(0).max(86_400).optional(),
  content: z.string().max(50_000).optional().default(""),
  /** Only used for reading lessons; video length comes from Mux. */
  readingMinutes: z.coerce.number().int().min(0).max(600).optional(),
  isFreePreview: z.boolean(),
  isPublished: z.boolean(),
});

export const quizSchema = z
  .object({
    title: z.string().trim().min(1).max(150),
    description: z.string().trim().max(1000).optional().default(""),
    passingScore: z.coerce.number().int().min(1).max(100),
    timeLimitMinutes: z.coerce.number().int().min(1).max(300).nullable(),
    maxAttempts: z.coerce.number().int().min(1).max(100).nullable(),
    shuffleQuestions: z.boolean(),
    isPublished: z.boolean(),
    questions: z
      .array(
        z.object({
          id: z.string().optional(),
          type: z.enum(["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"]),
          prompt: z.string().trim().min(1, "Every question needs a prompt").max(2000),
          explanation: z.string().trim().max(2000).optional().default(""),
          points: z.coerce.number().int().min(1).max(100),
          options: z
            .array(z.object({ id: z.string().optional(), text: z.string().trim().min(1, "Options can't be empty").max(500), isCorrect: z.boolean() }))
            .min(2, "Each question needs at least 2 options")
            .max(8),
        }),
      )
      .max(100),
  })
  .superRefine((quiz, ctx) => {
    quiz.questions.forEach((q, i) => {
      const correct = q.options.filter((o) => o.isCorrect).length;
      if (correct === 0) ctx.addIssue({ code: "custom", message: `Question ${i + 1} needs a correct answer`, path: ["questions", i] });
      if (q.type !== "MULTIPLE_CHOICE" && correct > 1)
        ctx.addIssue({ code: "custom", message: `Question ${i + 1} can only have one correct answer`, path: ["questions", i] });
    });
    if (quiz.isPublished && quiz.questions.length === 0)
      ctx.addIssue({ code: "custom", message: "Add at least one question before publishing", path: ["questions"] });
  });
export type QuizInput = z.output<typeof quizSchema>;

/** Everything a course needs before it can be published. Pure, so it's testable. */
export function publishChecklist(course: {
  title: string;
  subtitle: string | null;
  description: string | null;
  categoryId: string | null;
  modules: { isPublished: boolean; lessons: { isPublished: boolean; type: string; videoReady: boolean }[] }[];
}) {
  const publishedLessons = course.modules.filter((m) => m.isPublished).flatMap((m) => m.lessons.filter((l) => l.isPublished));
  return [
    { label: "Add a title and subtitle", done: course.title.length >= 5 && !!course.subtitle },
    { label: "Write a description (at least 100 characters)", done: (course.description?.length ?? 0) >= 100 },
    { label: "Choose a category", done: !!course.categoryId },
    { label: "Publish at least one module with a lesson", done: publishedLessons.length > 0 },
    {
      label: "Every published video lesson has a processed video",
      done: publishedLessons.every((l) => (l.type !== "VIDEO" && l.type !== "YOUTUBE") || l.videoReady),
    },
  ];
}
