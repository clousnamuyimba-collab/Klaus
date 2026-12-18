# HubTeacher — Teach, learn and meet in one place

> **🚀 Ready to go live? Follow [LAUNCH.md](LAUNCH.md)** — a 30-minute, step-by-step guide to publishing HubTeacher from this GitHub repository.

HubTeacher is a production-ready learning platform: Coursera-style courses, **Zoom-style live classes built for weak networks**, **WhatsApp-style group chats** (and more), **interactive exams**, and a **Claude-powered AI tutor**. It began as a Learning Management System inspired by Coursera. Learners discover courses, watch adaptive-bitrate video, pass module quizzes and earn verifiable certificates. Instructors build and sell courses and track how learners do. Admins review courses, manage users and oversee payments — by card worldwide, or **MTN and Airtel Mobile Money** in Uganda and across East Africa.

[![CI](https://github.com/clousnamuyimba-collab/Klaus/actions/workflows/ci.yml/badge.svg)](https://github.com/clousnamuyimba-collab/Klaus/actions/workflows/ci.yml)

---

## ✨ Features

**For learners**
- **Course catalog** with live search and filters (category, level, duration, rating, free/paid), sorting and shareable filter URLs.
- **Course pages** with instructor credentials, a module-by-module syllabus, learner outcomes (enrollments, completion rate, average rating, rating breakdown), reviews and a downloadable syllabus PDF.
- **Video classroom**: Mux player on the left, collapsible course contents on the right, and resume-where-you-left-off.
- **Real progress tracking**: a video lesson completes at **90% actually watched** (skipping ahead doesn't count). Reading lessons are completed with a button. A live progress bar shows how far through the course you are.
- **Module quizzes** graded on the server, with an **80% pass mark** (configurable). The next module unlocks only after you pass. Supports time limits, attempt limits, shuffled questions and explanations shown after you pass.
- **Certificates** issued automatically at 100%, as a PDF with a QR code and a unique ID that anyone can check at `/verify/{code}`. Also: "Add to LinkedIn".
- **Payments** by card (Stripe) or Mobile Money (Flutterwave), subscriptions, and a billing page with payment history.

**Live classes** (`/live`) — powered by LiveKit
- Schedule a class or **start one instantly**, share a one-tap invite link, and send a calendar invite (.ics) that works with Google, Outlook and Apple calendars.
- Device check before joining, gallery and speaker views, **screen sharing**, in-class chat, **raise hand**, emoji **reactions**, and host controls (mute, remove, end for everyone).
- **Built for weak networks**: simulcast plus adaptive streaming (each person gets the quality their connection can carry), loss-resistant audio (RED), and one-tap **Data saver** and **Audio only** modes that still show shared screens.
- **Attendance report** for every class.

**Group chats** (`/chat`) — WhatsApp-style, plus more
- Create a group and share its **invite link**. Send text, **photos, videos, files and voice notes**, with replies, reactions, edit and delete, read status and unread counts.
- Beyond WhatsApp: built-in **polls**, **pinned messages**, **YouTube links that play inside the chat**, type **@ai** for an answer from the AI assistant, **start a live class** for the group in one tap, **announcement mode** where only admins post, and **message search**.

**Interactive exams** (`/exams`)
- Question types: multiple choice, checkboxes, true/false, **short answer (auto-marked)** and **essay**. Add a picture or a YouTube clip to any question.
- **Generate questions with AI** from a topic or your own notes.
- One question per screen, a question map with **flag for review**, a **countdown timer**, and **autosave** (survives a dropped connection). Results are instant, with a full answer review.
- Opening and closing times, attempt limits, shuffling, and group-only exams. A gradebook with **AI-suggested essay marks** that you can accept or change.

**AI assistant** (`/assistant`) — powered by Claude
- A full-page tutor, plus **"Ask AI about this lesson"** inside every lesson, grounded in that lesson's content.
- **Daily usage limits** per user keep costs predictable.

**For instructors** (`/studio`)
- Course editor: details, pricing in 10 currencies (including UGX, KES and USD), cover image and syllabus PDF uploads.
- **Drag-and-drop curriculum builder** for modules and lessons (also works with the keyboard). Publish or unpublish any item, and move lessons between modules.
- Lesson editor: **upload a video** (Mux) or **paste a YouTube link** (its length is detected automatically, and the 90% rule still applies), plus Markdown reading content and downloadable resources.
- Quiz editor: single-choice, multiple-choice and true/false questions, points, explanations and settings.
- **Analytics**: enrollments over time, earnings, completion rate, per-lesson completion, **video drop-off curves**, and quiz averages, pass rates and the hardest question.

**For admins** (`/admin`)
- Platform overview, course review queue (approve, send back or archive), user and role management, suspensions, payments with refunds, and review moderation.

## 🧱 Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Components, Server Actions), React 19, TypeScript |
| UI | Tailwind CSS v4, shadcn/ui (Radix), lucide icons, Recharts, dnd-kit |
| Data | PostgreSQL + Prisma ORM 7 (`@prisma/adapter-pg`) |
| Auth | Clerk, with roles (Student / Instructor / Admin) in the database and session token |
| Video | Mux (direct uploads, adaptive streaming, optional signed playback) + YouTube lessons |
| Live classes | LiveKit (WebRTC: simulcast, dynacast, adaptive stream) |
| AI | Anthropic Claude (`@anthropic-ai/sdk`), streaming |
| Files | UploadThing (images, PDFs, attachments) |
| Payments | Stripe (cards, subscriptions) and Flutterwave (Mobile Money, cards) |
| Certificates | @react-pdf/renderer + QR codes |
| Quality | Vitest (unit + integration), ESLint, TypeScript strict, GitHub Actions CI |

## 🚀 Getting started (local)

**You need:** Node.js 20.9 or newer, PostgreSQL 14 or newer (local, or a free [Neon](https://neon.tech) / [Supabase](https://supabase.com) database) and a free [Clerk](https://clerk.com) account. Mux, UploadThing, Stripe and Flutterwave are optional while developing — each feature switches on when its keys are set.

```bash
git clone https://github.com/clousnamuyimba-collab/Klaus.git learnhub
cd learnhub
npm install

cp .env.example .env.local     # used by Next.js
cp .env.example .env           # used by the Prisma CLI (DATABASE_URL only is enough)
# → fill in DATABASE_URL and the Clerk keys at minimum

npm run db:migrate             # create the tables
npm run db:seed                # optional: 8 demo courses, 60 learners, reviews, quiz attempts
npm run dev                    # http://localhost:3000
```

Put your email in `ADMIN_EMAILS` before you sign up — you'll become an Admin automatically.

### Clerk (required)

1. **Sessions → Customize session token**, add: `{ "metadata": "{{user.public_metadata}}" }`
2. **Webhooks** → endpoint `https://<your-domain>/api/webhooks/clerk`, events `user.created`, `user.updated`, `user.deleted`. Copy the signing secret into `CLERK_WEBHOOK_SIGNING_SECRET`.
   *Locally, users are also created on their first page load, so the webhook is optional while developing.*

### Mux (video)

1. **Settings → Access tokens** → create a token with Mux Video read and write access → `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`.
2. **Settings → Webhooks** → `https://<your-domain>/api/webhooks/mux` → `MUX_WEBHOOK_SECRET`.
3. **Recommended for paid courses:** **Settings → Signing keys** → `MUX_SIGNING_KEY_ID`, `MUX_SIGNING_PRIVATE_KEY`. New uploads then use signed, expiring playback URLs, so videos can't be shared by link.

### UploadThing (images and PDFs)

Create an app at [uploadthing.com](https://uploadthing.com) → copy the token into `UPLOADTHING_TOKEN`.

### Stripe (cards and subscriptions)

1. `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.
2. **Webhooks** → `https://<your-domain>/api/webhooks/stripe` with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded` → `STRIPE_WEBHOOK_SECRET`.
3. For subscriptions, create a recurring Price for each plan and put its ID (`price_…`) in the plan's `stripePriceId` column (for example with `npm run db:studio`).
4. Turn on the **Customer portal** in Stripe so learners can manage or cancel their subscription.

Locally: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.

### Flutterwave (Mobile Money)

1. **Settings → API keys** → `FLUTTERWAVE_PUBLIC_KEY`, `FLUTTERWAVE_SECRET_KEY`.
2. **Settings → Webhooks** → URL `https://<your-domain>/api/webhooks/flutterwave`, set a **secret hash** and copy it into `FLUTTERWAVE_WEBHOOK_HASH`. Both v3 (`verif-hash`) and v4 (`flutterwave-signature`) accounts are supported.
3. Price courses in **UGX** to offer MTN and Airtel Money in Uganda (KES → M-Pesa, RWF, TZS and GHS are supported too).

Every Flutterwave payment is re-verified with Flutterwave's API, checking its status, amount and currency, before access is granted. Mobile Money subscriptions are **prepaid**: each payment adds one month or year of access, because Mobile Money can't be charged automatically.

## 🔐 Roles & permissions

| Capability | Student | Instructor | Admin |
| --- | :---: | :---: | :---: |
| Browse, enroll, learn, take quizzes, earn certificates, review | ✅ | ✅ | ✅ |
| Create courses and see their analytics and earnings (own courses only) | — | ✅ | ✅ |
| Publish courses directly | — | — (submits for review) | ✅ |
| Manage users, roles, all courses, payments, reviews | — | — | ✅ |

Anyone can become an instructor at **/teach**. Their courses go live only after an admin approves them.

Permissions are enforced on the server in every page, server action and API route (`src/lib/auth/rbac.ts`). `src/proxy.ts` only adds early redirects.

## 💳 How payments work

```
Learner ── Checkout page ── startCheckout() ── Payment (PENDING) ── Stripe / Flutterwave hosted page
                                                                            │
          ┌──────── signed webhook ─────────────────────────────────────────┤
          │         or verified success redirect                            │
          ▼                                                                 ▼
  fulfillPayment()  ── idempotent: the first call wins ──  Payment SUCCEEDED + Enrollment + revenue split
```

- Instructors earn **70%** by default (`InstructorProfile.revenueShareBp`, in basis points).
- Refunds: Stripe refunds are applied automatically from the webhook. For Mobile Money, reverse the payment in Flutterwave, then click **Mark refunded** in `/admin/payments`. A full refund removes access.

## 🗂️ Project structure

```
prisma/
  schema.prisma                 21 models: users, catalog, curriculum, quizzes, progress, certificates, payments
  migrations/                   SQL migrations (with CHECK constraints)
  seed.ts                       demo data
src/
  app/
    (marketing)/                home, /pricing, /teach
    (catalog)/courses/          catalog + course landing pages
    (learn)/learn/[courseSlug]/ classroom: lessons and quizzes
    (dashboard)/dashboard/      my learning, certificates, billing
    (checkout)/checkout/        course and plan checkout, payment status
    (studio)/studio/            instructor studio and analytics
    (admin)/admin/              admin panel
    verify/                     public certificate verification
    api/
      progress/                 video heartbeats and lesson completion
      certificates/[code]/pdf/  certificate PDF
      uploadthing/              file uploads
      webhooks/                 clerk · stripe · flutterwave · mux
  components/                   ui (shadcn) · catalog · player · quiz · studio · checkout · admin · certificates
  lib/
    auth/                       roles, RBAC guards, Clerk sync
    learning/                   pure rules: 90% completion, grading, module locks
    payments/                   Stripe and Flutterwave clients
    certificates/               verification codes and PDF rendering
    validations/                Zod schemas
    env.ts                      start-up environment validation
  server/
    actions/                    server actions (mutations)
    queries/                    data loading
    services/                   progress, certificates, payments, stats
  proxy.ts                      route protection (Next.js 16 "proxy", formerly middleware)
tests/
  unit/                         grading, progress, analytics, money, codes, filters, env, webhook signatures
  integration/                  payment idempotency, certificate issuing, refunds (real Postgres)
```

## 🧪 Tests and CI

```bash
npm test            # unit tests; integration tests also run when DATABASE_URL is set
npm run lint
npm run typecheck
```

GitHub Actions starts a real PostgreSQL 16, applies the migrations, runs lint, type-check and all tests, seeds the demo data and builds for production on every push and pull request. Dependabot keeps dependencies up to date.

## ☁️ Deploying to production (Vercel + Neon)

1. Create a **Neon** (or Supabase) Postgres database and copy its connection string.
2. Import this repository in **Vercel**. Add every variable from `.env.example`, with `NEXT_PUBLIC_APP_URL` set to your real `https://` domain.
3. Set the **Build Command** to `npm run db:deploy && npm run build`, so migrations run on each deploy.
4. Point the Clerk, Mux, Stripe and Flutterwave webhooks at `https://<your-domain>/api/webhooks/<provider>`.
5. Switch Clerk, Stripe and Flutterwave to their **live** keys when you're ready to take real payments.

The app checks its configuration on start-up and refuses to run in production if required settings are missing (`src/lib/env.ts`).

### Go-live checklist

- [ ] `NEXT_PUBLIC_APP_URL` is your final `https://` domain
- [ ] Clerk production instance, session token customised, webhook added
- [ ] Mux signing keys set (protects paid videos)
- [ ] Stripe live keys, webhook, customer portal, and a `stripePriceId` for each plan
- [ ] Flutterwave live keys and webhook with a secret hash
- [ ] Your email in `ADMIN_EMAILS`; demo data **not** seeded in production
- [ ] Privacy policy and terms pages added for your organisation

## 📜 Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm test` | Unit and integration tests |
| `npm run lint` / `npm run typecheck` | Code quality |
| `npm run db:migrate` | Create and apply a migration (development) |
| `npm run db:deploy` | Apply migrations (production) |
| `npm run db:seed` | Load demo data |
| `npm run db:studio` | Browse the database |

## 📄 License

MIT — see [LICENSE](LICENSE). Security issues: see [SECURITY.md](SECURITY.md).
