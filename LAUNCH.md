# 🚀 Launch HubTeacher (about 30 minutes)

Your code stays in GitHub. **Vercel** reads it from there and publishes it at a public link such as
`https://hubteacher.vercel.app`. Every time you push to GitHub, the live site updates by itself.

> 🔒 **Never paste keys or passwords into a chat or a GitHub file.** Paste them only into the
> Vercel dashboard (step 3).

You'll create free accounts on these sites. Use **"Continue with GitHub"** or **"Continue with Google"** wherever it's offered — it's quickest.

| Service | What it powers | Needed to launch? |
| --- | --- | --- |
| Vercel | Hosting (your public link) | ✅ Yes |
| Neon (inside Vercel) | Database | ✅ Yes |
| Clerk | Sign-up and login | ✅ Yes |
| LiveKit | Live video classes | ✅ For live classes |
| Anthropic | AI assistant | ✅ For AI features |
| UploadThing | Photos, files, voice notes, exam pictures | ✅ For uploads |
| Mux | Uploading your own course videos | Optional — YouTube links work without it |
| Flutterwave / Stripe | Mobile Money / card payments | Optional — only to sell paid courses |

---

## 1. Put the project on Vercel

1. Go to **vercel.com** → **Sign up** → **Continue with GitHub**.
2. Click **Add New… → Project**, find **Klaus**, and click **Import**.
3. Under **Project Name**, type `hubteacher`. (This becomes `hubteacher.vercel.app`. If it's taken, try `hubteacher-ug`.)
4. **Don't click Deploy yet.** Click **Cancel/Back**, or let the first deploy fail — that's fine. We'll add the settings first.

## 2. Add the database (one click)

1. In your Vercel project → **Storage** tab → **Create Database** → choose **Neon (Postgres)** → **Continue** → accept the defaults → **Create**.
2. When asked, **connect it to the `hubteacher` project** for all environments.
   This adds `DATABASE_URL` for you automatically. ✅

## 3. Collect your keys and add them to Vercel

Open **Vercel → your project → Settings → Environment Variables**. For each line below, paste the
**Name** and its **Value**, tick **Production, Preview and Development**, and click **Save**.

### Your site address
| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | `https://hubteacher.vercel.app` (your exact Vercel address) |
| `ADMIN_EMAILS` | the email you'll sign up with — this makes you the **admin** |

### Clerk (login) — clerk.com
1. **Create application** → name it HubTeacher → enable **Email** and **Google** → **Create**.
2. Copy the two keys shown:
   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | starts with `pk_` |
   | `CLERK_SECRET_KEY` | starts with `sk_` |
3. **Configure → Sessions → Customize session token** → paste the line below → **Save**:
   ```json
   { "metadata": "{{user.public_metadata}}" }
   ```
4. **Configure → Webhooks → Add Endpoint** → URL `https://hubteacher.vercel.app/api/webhooks/clerk` → tick `user.created`, `user.updated` and `user.deleted` → **Create**. Copy the **Signing Secret**:
   | Name | Value |
   | --- | --- |
   | `CLERK_WEBHOOK_SIGNING_SECRET` | starts with `whsec_` |

### LiveKit (live classes) — cloud.livekit.io
1. Sign up → create a project (pick the region closest to your learners, e.g. **Europe** or **South Africa**).
2. **Settings → Keys → Create key**, then copy:
   | Name | Value |
   | --- | --- |
   | `LIVEKIT_URL` | starts with `wss://` |
   | `LIVEKIT_API_KEY` | the API key |
   | `LIVEKIT_API_SECRET` | the secret |

### Anthropic (AI assistant) — console.anthropic.com
1. Sign up → **Billing**: add a card and a small credit (e.g. $5–10) and set a **monthly spend limit**.
2. **API Keys → Create Key**:
   | Name | Value |
   | --- | --- |
   | `ANTHROPIC_API_KEY` | starts with `sk-ant-` |
   | `AI_DAILY_LIMIT` | `40` (AI requests per student per day; teachers get 4×) |

### UploadThing (files, photos, voice notes) — uploadthing.com
1. Sign in with GitHub → **Create a new app** → **API Keys** → copy the token:
   | Name | Value |
   | --- | --- |
   | `UPLOADTHING_TOKEN` | the long token |

### Optional, add whenever you like
- **Mux** (upload your own course videos): see the README's "Mux" section.
- **Flutterwave** (MTN / Airtel Mobile Money) or **Stripe** (cards): see the README's payments sections. You don't need them for free courses.

## 4. Deploy

**Vercel → Deployments → ⋯ → Redeploy** (or push any change to GitHub).
The build sets up the database tables automatically. In about 2–3 minutes you'll see **Ready** and a **Visit** button.

## 5. First steps on your live site

1. Open your site and **sign up with the email you put in `ADMIN_EMAILS`** — you're the admin.
2. Go to **/teach** to fill in your teacher profile, then **Studio → New course**.
3. **Chat → New group** → open the group's info → **Copy invite link** → share it on WhatsApp.
4. **Live → Schedule** → copy the invite link → share it.
5. **Exams → New exam** → try **Generate with AI** → **Publish** → copy the link.

## 6. Share it 🎉

Your platform is public at **https://hubteacher.vercel.app**. Share that link, or a specific group, class or exam link, with your audience.

---

### When you're ready for your own domain (e.g. hubteacher.com)
1. Buy the domain (Namecheap, Cloudflare, or a local registrar).
2. **Vercel → Settings → Domains → Add**, then follow the DNS instructions.
3. Update `NEXT_PUBLIC_APP_URL` to the new address, and update the webhook URLs in Clerk (and Mux, Stripe or Flutterwave if you use them).
4. In Clerk, create a **Production** instance for the domain and replace the two Clerk keys. (The development instance you started with shows a small "Development mode" badge and is meant for testing.)

### Something not working?
- **Vercel → Deployments → (latest) → Logs** shows what went wrong. Lines starting with `[env]` list any missing settings.
- A feature button says "isn't set up yet" → that service's keys are missing (step 3). Add them and redeploy.
