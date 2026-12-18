/**
 * Demo data so the catalog, landing pages and dashboards have something to show.
 * Run with:  npm run db:seed
 *
 * Safe to re-run: it removes only rows it created (users whose clerkId starts
 * with "seed_") and recreates them. Seed users cannot sign in; real accounts
 * come from Clerk.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type CourseLevel } from "../src/generated/prisma/client";
import { generateVerificationCode } from "../src/lib/certificates/code";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

// Deterministic pseudo-random numbers, so every run produces the same data.
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]!;
const between = (min: number, max: number) => Math.floor(min + rand() * (max - min + 1));

const CATEGORIES = [
  { name: "Data Science", slug: "data-science", iconName: "BarChart3" },
  { name: "Web Development", slug: "web-development", iconName: "Code" },
  { name: "Business", slug: "business", iconName: "Briefcase" },
  { name: "Design", slug: "design", iconName: "Palette" },
  { name: "Personal Finance", slug: "personal-finance", iconName: "Wallet" },
  { name: "Agriculture", slug: "agriculture", iconName: "Sprout" },
];

const INSTRUCTORS = [
  {
    name: "Dr. Amina Okello",
    headline: "Lead Data Scientist · former lecturer, Makerere University",
    bio: "Amina has spent 12 years turning messy data into decisions for health and finance organisations across East Africa.",
    credentials: ["PhD in Statistics, University of Cape Town", "Google Cloud Professional Data Engineer"],
    expertise: ["Python", "Statistics", "Machine Learning"],
  },
  {
    name: "Daniel Mensah",
    headline: "Senior Full-Stack Engineer",
    bio: "Daniel builds payment and logistics platforms used by millions. He teaches the way he wishes he had been taught: by building real things.",
    credentials: ["BSc Computer Science, KNUST", "AWS Certified Solutions Architect"],
    expertise: ["TypeScript", "React", "Node.js", "PostgreSQL"],
  },
  {
    name: "Grace Nakato",
    headline: "Founder & small-business coach",
    bio: "Grace has helped more than 400 small businesses get their books in order and grow sustainably.",
    credentials: ["MBA, Strathmore Business School", "Certified Public Accountant (CPA-U)"],
    expertise: ["Entrepreneurship", "Finance", "Marketing"],
  },
];

type CourseSeed = {
  title: string;
  subtitle: string;
  category: string;
  level: CourseLevel;
  instructor: number;
  price: number;
  currency: string;
  modules: { title: string; lessons: string[] }[];
  outcomes: string[];
  enrollments: number;
};

const COURSES: CourseSeed[] = [
  {
    title: "Python for Data Analysis",
    subtitle: "Go from zero to analysing real datasets with pandas and matplotlib.",
    category: "data-science",
    level: "BEGINNER",
    instructor: 0,
    price: 0,
    currency: "USD",
    enrollments: 48,
    outcomes: ["Write clean Python scripts", "Clean and reshape data with pandas", "Build clear charts", "Answer business questions with data"],
    modules: [
      { title: "Getting started with Python", lessons: ["Installing Python and Jupyter", "Variables and types", "Lists and dictionaries", "Loops and functions"] },
      { title: "Working with pandas", lessons: ["DataFrames explained", "Filtering and sorting", "Grouping and aggregation", "Handling missing data"] },
      { title: "Visualising data", lessons: ["Your first chart", "Choosing the right chart", "Telling a story with data"] },
    ],
  },
  {
    title: "Machine Learning Foundations",
    subtitle: "Understand and build the core models behind modern AI.",
    category: "data-science",
    level: "INTERMEDIATE",
    instructor: 0,
    price: 4999,
    currency: "USD",
    enrollments: 31,
    outcomes: ["Explain supervised vs unsupervised learning", "Train and evaluate models with scikit-learn", "Avoid overfitting", "Ship a model to production"],
    modules: [
      { title: "How machines learn", lessons: ["What is a model?", "Training vs testing", "The bias–variance trade-off"] },
      { title: "Core algorithms", lessons: ["Linear regression", "Logistic regression", "Decision trees and forests", "Clustering with k-means"] },
      { title: "Evaluating models", lessons: ["Accuracy isn't everything", "Precision, recall and F1", "Cross-validation"] },
      { title: "Into production", lessons: ["Saving and loading models", "Serving predictions with an API"] },
    ],
  },
  {
    title: "Deep Learning with PyTorch",
    subtitle: "Build neural networks for images and text.",
    category: "data-science",
    level: "ADVANCED",
    instructor: 0,
    price: 7999,
    currency: "USD",
    enrollments: 12,
    outcomes: ["Build networks from scratch in PyTorch", "Train convolutional networks for images", "Fine-tune pretrained transformers"],
    modules: [
      { title: "Tensors and autograd", lessons: ["Tensors 101", "Automatic differentiation", "Your first training loop"] },
      { title: "Computer vision", lessons: ["Convolutions explained", "Building a CNN", "Transfer learning"] },
      { title: "Language models", lessons: ["Embeddings", "Attention", "Fine-tuning a transformer"] },
    ],
  },
  {
    title: "Modern Web Development with Next.js",
    subtitle: "Build fast, full-stack web apps with React and TypeScript.",
    category: "web-development",
    level: "INTERMEDIATE",
    instructor: 1,
    price: 3999,
    currency: "USD",
    enrollments: 40,
    outcomes: ["Build pages with the App Router", "Fetch data in Server Components", "Handle forms with Server Actions", "Deploy to production"],
    modules: [
      { title: "React refresher", lessons: ["Components and props", "State and effects", "TypeScript with React"] },
      { title: "Next.js fundamentals", lessons: ["Routing and layouts", "Server vs client components", "Data fetching and caching"] },
      { title: "Full-stack features", lessons: ["Server Actions", "Authentication", "Working with a database"] },
      { title: "Shipping", lessons: ["Performance checklist", "Deploying to Vercel"] },
    ],
  },
  {
    title: "HTML & CSS from Scratch",
    subtitle: "Build your first responsive website, no experience needed.",
    category: "web-development",
    level: "BEGINNER",
    instructor: 1,
    price: 0,
    currency: "USD",
    enrollments: 55,
    outcomes: ["Structure pages with semantic HTML", "Style with modern CSS", "Make layouts that work on phones"],
    modules: [
      { title: "HTML basics", lessons: ["How the web works", "Your first page", "Links, images and lists"] },
      { title: "CSS basics", lessons: ["Selectors and the cascade", "The box model", "Flexbox", "Grid"] },
    ],
  },
  {
    title: "Bookkeeping for Small Businesses",
    subtitle: "Keep clean records, understand your numbers and stay tax-ready.",
    category: "business",
    level: "BEGINNER",
    instructor: 2,
    price: 150000,
    currency: "UGX",
    enrollments: 26,
    outcomes: ["Record daily sales and expenses", "Read a profit & loss statement", "Prepare for tax season"],
    modules: [
      { title: "Why records matter", lessons: ["Cash vs profit", "Setting up a simple ledger"] },
      { title: "Day-to-day bookkeeping", lessons: ["Recording sales", "Tracking expenses", "Mobile Money records"] },
      { title: "Reports and tax", lessons: ["Profit & loss", "Balance sheet basics", "Getting tax-ready"] },
    ],
  },
  {
    title: "Digital Marketing Essentials",
    subtitle: "Reach more customers with social media, WhatsApp and search.",
    category: "business",
    level: "ALL_LEVELS",
    instructor: 2,
    price: 1999,
    currency: "USD",
    enrollments: 22,
    outcomes: ["Plan a content calendar", "Run your first paid ad", "Measure what works"],
    modules: [
      { title: "Know your customer", lessons: ["Customer personas", "Finding your niche"] },
      { title: "Channels", lessons: ["Social media that sells", "WhatsApp Business", "Search basics"] },
    ],
  },
  {
    title: "Personal Finance: Save, Invest, Grow",
    subtitle: "Practical money habits for every stage of life.",
    category: "personal-finance",
    level: "BEGINNER",
    instructor: 2,
    price: 0,
    currency: "USD",
    enrollments: 35,
    outcomes: ["Build a budget you can keep", "Create an emergency fund", "Understand the basics of investing"],
    modules: [
      { title: "Budgeting", lessons: ["Where does your money go?", "The 50/30/20 rule", "Tracking spending"] },
      { title: "Saving and investing", lessons: ["Emergency funds", "SACCOs and savings groups", "Investing basics"] },
    ],
  },
];

const REVIEW_COMMENTS = [
  "Clear explanations and great pacing. Highly recommended.",
  "Exactly what I needed to get started. The quizzes really helped.",
  "Good content, though some lessons could be shorter.",
  "The instructor explains difficult ideas simply. I learned a lot.",
  "Practical and well organised. I used it at work the next day.",
  "Solid course. I'd love a few more real-world examples.",
];
const FIRST_NAMES = ["Brian", "Esther", "Joseph", "Mercy", "Samuel", "Ruth", "Isaac", "Faith", "Patrick", "Joan", "Kevin", "Sarah"];
const LAST_NAMES = ["Mugisha", "Achieng", "Ssempala", "Nansubuga", "Otieno", "Namukasa", "Kato", "Wanjiru"];

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function main() {
  console.log("Clearing previous seed data…");
  const seedUsers = { clerkId: { startsWith: "seed_" } };
  // Certificates protect their course from deletion, so remove demo ones first.
  await db.certificate.deleteMany({ where: { OR: [{ user: seedUsers }, { course: { instructor: seedUsers } }] } });
  await db.chatGroup.deleteMany({ where: { createdBy: seedUsers } });
  await db.course.deleteMany({ where: { instructor: seedUsers } });
  await db.user.deleteMany({ where: seedUsers });

  console.log("Creating categories…");
  const categories = new Map<string, string>();
  for (const c of CATEGORIES) {
    const row = await db.category.upsert({ where: { slug: c.slug }, create: c, update: { name: c.name, iconName: c.iconName } });
    categories.set(c.slug, row.id);
  }

  console.log("Creating instructors and students…");
  const instructorIds: string[] = [];
  for (const [i, ins] of INSTRUCTORS.entries()) {
    const user = await db.user.create({
      data: {
        clerkId: `seed_instructor_${i}`,
        email: `instructor${i}@example.com`,
        name: ins.name,
        role: "INSTRUCTOR",
        instructorProfile: {
          create: { headline: ins.headline, bio: ins.bio, credentials: ins.credentials, expertise: ins.expertise, isVerified: i !== 2 },
        },
      },
    });
    instructorIds.push(user.id);
  }

  const studentIds: string[] = [];
  for (let i = 0; i < 60; i++) {
    const user = await db.user.create({
      data: { clerkId: `seed_student_${i}`, email: `student${i}@example.com`, name: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}` },
    });
    studentIds.push(user.id);
  }

  console.log("Creating courses…");
  for (const [ci, c] of COURSES.entries()) {
    const publishedAt = new Date(Date.now() - (COURSES.length - ci) * 20 * 86_400_000);
    const course = await db.course.create({
      data: {
        slug: slugify(c.title),
        title: c.title,
        subtitle: c.subtitle,
        description: `${c.subtitle}\n\nThis course combines short video lessons with hands-on exercises and a quiz at the end of every module. Finish every lesson and pass every quiz with at least 80% to earn your certificate.`,
        level: c.level,
        status: "PUBLISHED",
        price: c.price,
        currency: c.currency,
        learningOutcomes: c.outcomes,
        requirements: c.level === "BEGINNER" ? ["No prior experience needed", "A computer or smartphone with internet access"] : ["Comfortable with the basics of the subject", "A computer with internet access"],
        instructorId: instructorIds[c.instructor]!,
        categoryId: categories.get(c.category)!,
        publishedAt,
      },
    });

    const lessonIds: string[] = [];
    const lessonMeta: { id: string; seconds: number; moduleIndex: number }[] = [];
    const quizzes: { id: string; questions: { id: string; correctId: string; wrongId: string }[] }[] = [];
    let totalSeconds = 0;
    for (const [mi, m] of c.modules.entries()) {
      const mod = await db.module.create({
        data: { courseId: course.id, title: m.title, position: mi, isPublished: true },
      });
      for (const [li, title] of m.lessons.entries()) {
        // Alternate video and reading lessons. Seed videos have no Mux asset, so
        // reading lessons let you try the classroom without uploading anything.
        const isReading = li % 2 === 1;
        const seconds = isReading ? between(180, 420) : between(240, 1080) * (c.level === "ADVANCED" ? 2 : 1);
        totalSeconds += seconds;
        const lesson = await db.lesson.create({
          data: {
            moduleId: mod.id,
            title,
            type: isReading ? "ARTICLE" : "VIDEO",
            content: isReading
              ? `## ${title}\n\nThis reading lesson is part of **${m.title}**.\n\n### Key ideas\n\n- Start with the fundamentals and build up step by step.\n- Practise each idea with a small, real example.\n- Check your understanding before moving on.\n\n> Tip: take short notes as you read — you'll use them in the module quiz.`
              : null,
            position: li,
            durationSeconds: seconds,
            isPublished: true,
            isFreePreview: mi === 0 && li === 0,
          },
        });
        lessonIds.push(lesson.id);
        lessonMeta.push({ id: lesson.id, seconds, moduleIndex: mi });
      }
      const quiz = await db.quiz.create({
        data: {
          moduleId: mod.id,
          title: `${m.title}: check your understanding`,
          isPublished: true,
          questions: {
            create: [0, 1, 2].map((qi) => ({
              position: qi,
              prompt: `Which statement best describes “${m.lessons[qi % m.lessons.length]}”? (demo question ${qi + 1})`,
              explanation: "Demo data: the correct answer is always the first option.",
              options: {
                create: [
                  "It is a core idea covered in this module",
                  "It is not related to this course",
                  "It is only relevant to experts",
                  "None of these",
                ].map((text, oi) => ({ text, position: oi, isCorrect: oi === 0 })),
              },
            })),
          },
        },
        include: { questions: { include: { options: true } } },
      });
      quizzes.push({
        id: quiz.id,
        questions: quiz.questions.map((q) => ({
          id: q.id,
          correctId: q.options.find((o) => o.isCorrect)!.id,
          wrongId: q.options.find((o) => !o.isCorrect)!.id,
        })),
      });
    }

    // Enrollments, progress and reviews, so the landing-page statistics are real.
    const learners = [...studentIds].sort(() => rand() - 0.5).slice(0, c.enrollments);
    let completed = 0;
    const ratings: number[] = [];
    for (const userId of learners) {
      const done = rand() < 0.35;
      const progress = done ? 100 : between(0, 90);
      if (done) completed++;
      const enrollment = await db.enrollment.create({
        data: {
          userId,
          courseId: course.id,
          source: c.price === 0 ? "FREE" : "PURCHASE",
          status: done ? "COMPLETED" : "ACTIVE",
          progressPercent: progress,
          completedAt: done ? new Date() : null,
          enrolledAt: new Date(publishedAt.getTime() + between(1, 15) * 86_400_000),
        },
        include: { user: { select: { name: true } } },
      });
      if (done) {
        await db.certificate.create({
          data: {
            verificationCode: generateVerificationCode(),
            userId,
            courseId: course.id,
            enrollmentId: enrollment.id,
            recipientName: enrollment.user.name ?? "Learner",
            courseTitle: c.title,
            instructorName: INSTRUCTORS[c.instructor]!.name,
          },
        });
      }
      const watched = Math.round((progress / 100) * lessonMeta.length);
      const progressRows = lessonMeta.slice(0, watched).map((l) => ({
        userId,
        lessonId: l.id,
        isCompleted: true,
        completedAt: new Date(),
        watchedSeconds: l.seconds,
        lastPositionSeconds: l.seconds,
        furthestPositionSeconds: l.seconds,
      }));
      // The lesson they're in the middle of: stopped somewhere along the way (drives the drop-off chart).
      const current = lessonMeta[watched];
      if (current) {
        const stoppedAt = Math.floor(current.seconds * (0.1 + rand() * 0.75));
        progressRows.push({
          userId,
          lessonId: current.id,
          isCompleted: false,
          completedAt: null as unknown as Date,
          watchedSeconds: stoppedAt,
          lastPositionSeconds: stoppedAt,
          furthestPositionSeconds: stoppedAt,
        });
      }
      if (progressRows.length) await db.lessonProgress.createMany({ data: progressRows });

      // Quiz attempts for every module they finished: sometimes a failed try first, then a pass.
      const modulesDone = new Set(lessonMeta.slice(0, watched).map((l) => l.moduleIndex));
      for (const [mi, quiz] of quizzes.entries()) {
        const moduleLessons = lessonMeta.filter((l) => l.moduleIndex === mi).length;
        const doneInModule = lessonMeta.slice(0, watched).filter((l) => l.moduleIndex === mi).length;
        if (!modulesDone.has(mi) || doneInModule < moduleLessons) continue;
        const tries = rand() < 0.3 ? [false, true] : [true];
        for (const pass of tries) {
          const answers = quiz.questions.map((q, qi) => ({ q, correct: pass || qi === 0 }));
          const correctCount = answers.filter((a) => a.correct).length;
          await db.quizAttempt.create({
            data: {
              userId,
              quizId: quiz.id,
              score: Math.round((correctCount / answers.length) * 100),
              pointsEarned: correctCount,
              pointsTotal: answers.length,
              passed: pass,
              submittedAt: new Date(),
              answers: {
                create: answers.map((a) => ({ questionId: a.q.id, selectedOptionIds: [a.correct ? a.q.correctId : a.q.wrongId], isCorrect: a.correct })),
              },
            },
          });
        }
      }
      if (progress > 40 && rand() < 0.6) {
        const rating = rand() < 0.7 ? 5 : rand() < 0.7 ? 4 : between(2, 3);
        ratings.push(rating);
        await db.review.create({
          data: { userId, courseId: course.id, rating, comment: rand() < 0.8 ? pick(REVIEW_COMMENTS) : null },
        });
      }
    }

    await db.course.update({
      where: { id: course.id },
      data: {
        durationSeconds: totalSeconds,
        lessonCount: lessonIds.length,
        enrollmentCount: learners.length,
        completionCount: completed,
        ratingCount: ratings.length,
        avgRating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0,
      },
    });
    console.log(`  ✓ ${c.title}`);
  }

  console.log("Creating subscription plans…");
  for (const plan of [
    { slug: "plus-monthly", name: "Plus Monthly", price: 2900, currency: "USD", interval: "MONTH" as const },
    { slug: "plus-yearly", name: "Plus Yearly", price: 24900, currency: "USD", interval: "YEAR" as const },
  ]) {
    await db.subscriptionPlan.upsert({
      where: { slug: plan.slug },
      create: { ...plan, features: ["Unlimited access to all Plus courses", "Certificates for every course", "Cancel anytime"] },
      update: {},
    });
  }

  console.log("Creating a demo chat group, live class and exam…");
  const owner = instructorIds[0]!;
  const group = await db.chatGroup.create({
    data: {
      name: "HubTeacher Community",
      description: "Say hello, ask questions and share resources.",
      inviteCode: "demo-community",
      createdById: owner,
      members: { create: [{ userId: owner, role: "OWNER" }, ...studentIds.slice(0, 12).map((userId) => ({ userId }))] },
    },
  });
  const say = (senderId: string | null, body: string, extra: Record<string, unknown> = {}) =>
    db.chatMessage.create({ data: { groupId: group.id, senderId, body, ...extra } });
  await say(null, "Dr. Amina Okello created the group “HubTeacher Community”", { type: "SYSTEM" });
  await say(owner, "Welcome everyone! 👋 Introduce yourselves and tell us what you're learning.");
  await say(studentIds[0]!, "Hello! I'm working through Python for Data Analysis.");
  await say(owner, "Great intro to pandas here: https://www.youtube.com/watch?v=vmEHCJofslg", { youtubeId: "vmEHCJofslg" });
  await db.chatMessage.create({
    data: {
      groupId: group.id,
      senderId: owner,
      type: "POLL",
      body: "When should we hold this week's live revision class?",
      poll: { create: { question: "When should we hold this week's live revision class?", options: ["Wednesday 6pm", "Thursday 7pm", "Saturday 10am"] } },
    },
  });

  await db.liveSession.create({
    data: {
      title: "Weekly live revision: data cleaning",
      description: "Bring your questions about pandas and missing data.",
      hostId: owner,
      groupId: group.id,
      scheduledAt: new Date(Date.now() + 2 * 86_400_000),
      durationMinutes: 60,
      roomName: "ht_demo_revision_room",
      inviteCode: "demo-revision",
    },
  });

  await db.exam.create({
    data: {
      title: "Data Analysis Basics — Practice Exam",
      description: "10 minutes. Answer every question; your score appears straight away.",
      creatorId: owner,
      accessCode: "demo-exam",
      durationMinutes: 10,
      passingScore: 60,
      maxAttempts: 3,
      isPublished: true,
      questions: {
        create: [
          { position: 0, type: "SINGLE_CHOICE", prompt: "Which pandas function reads a CSV file?", options: ["pd.read_csv()", "pd.open()", "pd.load_csv()", "pd.csv()"], correctAnswers: ["0"], points: 1, explanation: "pd.read_csv() loads a CSV into a DataFrame." },
          { position: 1, type: "TRUE_FALSE", prompt: "A DataFrame can hold columns of different data types.", options: ["True", "False"], correctAnswers: ["0"], points: 1 },
          { position: 2, type: "MULTIPLE_CHOICE", prompt: "Which of these are Python data types?", options: ["list", "dict", "table", "tuple"], correctAnswers: ["0", "1", "3"], points: 2 },
          { position: 3, type: "SHORT_ANSWER", prompt: "What value does pandas use to mark missing data? (three letters)", correctAnswers: ["NaN"], points: 1 },
          { position: 4, type: "ESSAY", prompt: "In a few sentences, explain why cleaning data matters before analysing it.", points: 5, explanation: "Mentions accuracy, misleading results from errors/missing values, and consistency." },
        ],
      },
    },
  });

  console.log("Done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
