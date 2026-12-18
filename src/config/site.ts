export const siteConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME ?? "HubTeacher",
  description: "Learn job-ready skills from expert instructors. Video courses, quizzes and verifiable certificates.",
  /** A video lesson counts as complete once this share of it has been watched. */
  lessonCompletionThreshold: 0.9,
  /** Default quiz pass mark, in percent. */
  defaultPassingScore: 80,
  catalogPageSize: 12,
} as const;

export const LEVEL_LABELS = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
  ALL_LEVELS: "All levels",
} as const;

/** Duration filter buckets for the catalog, in seconds. */
export const DURATION_BUCKETS = {
  short: { label: "Under 2 hours", min: 0, max: 2 * 3600 },
  medium: { label: "2 – 6 hours", min: 2 * 3600, max: 6 * 3600 },
  long: { label: "6 – 17 hours", min: 6 * 3600, max: 17 * 3600 },
  extended: { label: "17+ hours", min: 17 * 3600, max: null },
} as const;

export type DurationBucket = keyof typeof DURATION_BUCKETS;
