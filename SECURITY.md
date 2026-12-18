# Security

## Reporting a vulnerability

Please **don't** open a public issue. Email the maintainers privately with the details and steps to reproduce, and we'll respond as quickly as we can.

## How the app protects data

- **Access control** — every page, server action and API route checks the user's role and ownership on the server (`src/lib/auth/rbac.ts`); `src/proxy.ts` is only a first line of defence.
- **Quiz integrity** — correct answers never reach the browser before submission; grading happens on the server.
- **Progress integrity** — watch time is capped by real elapsed time, so lessons can't be completed by skipping or by faking requests.
- **Payments** — card and Mobile Money details are entered only on Stripe's and Flutterwave's hosted pages. Access is granted only after the payment is confirmed by a signed webhook or a server-side verification call, and fulfilment is idempotent.
- **Webhooks** — Clerk (Svix), Stripe, Mux and Flutterwave signatures are verified, and each event is processed at most once.
- **Video** — with Mux signing keys configured, paid videos use signed, expiring playback URLs.
- **Secrets** — kept in environment variables only; `.env*` files are git-ignored. The app refuses to start in production with missing required settings.
