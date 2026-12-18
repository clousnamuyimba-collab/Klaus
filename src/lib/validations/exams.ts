import { z } from "zod";

export const examQuestionSchema = z
  .object({
    id: z.string().optional(),
    type: z.enum(["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SHORT_ANSWER", "ESSAY"]),
    prompt: z.string().trim().min(1, "Every question needs a question text").max(5000),
    mediaUrl: z.string().trim().max(1000).optional().transform((v) => v || null),
    options: z.array(z.string().trim().max(500)).max(10).default([]),
    correctAnswers: z.array(z.string().trim().max(500)).max(20).default([]),
    points: z.coerce.number().int().min(1).max(100),
    explanation: z.string().trim().max(3000).optional().transform((v) => v || null),
  })
  .superRefine((q, ctx) => {
    if (q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE") {
      if (q.options.filter(Boolean).length < 2) ctx.addIssue({ code: "custom", message: "Choice questions need at least 2 options" });
      if (q.correctAnswers.length === 0) ctx.addIssue({ code: "custom", message: "Mark the correct answer for every choice question" });
      if (q.type === "SINGLE_CHOICE" && q.correctAnswers.length > 1) ctx.addIssue({ code: "custom", message: "Single-choice questions have one correct answer" });
    }
    if (q.type === "TRUE_FALSE" && q.correctAnswers.length !== 1) ctx.addIssue({ code: "custom", message: "Choose True or False as the answer" });
    if (q.type === "SHORT_ANSWER" && q.correctAnswers.filter(Boolean).length === 0) ctx.addIssue({ code: "custom", message: "Add at least one accepted answer for short-answer questions" });
  });

export const examSchema = z.object({
  title: z.string().trim().min(3, "Give the exam a title").max(150),
  description: z.string().trim().max(5000).optional().transform((v) => v || null),
  groupId: z.string().optional().nullable().transform((v) => v || null),
  opensAt: z.coerce.date().nullable().optional(),
  closesAt: z.coerce.date().nullable().optional(),
  durationMinutes: z.coerce.number().int().min(1).max(600).nullable().optional(),
  passingScore: z.coerce.number().int().min(1).max(100),
  maxAttempts: z.coerce.number().int().min(1).max(20),
  shuffleQuestions: z.boolean(),
  showResults: z.boolean(),
  isPublished: z.boolean(),
  questions: z.array(examQuestionSchema).max(200),
});
export type ExamInput = z.input<typeof examSchema>;
export type ExamQuestionInput = z.input<typeof examQuestionSchema>;
