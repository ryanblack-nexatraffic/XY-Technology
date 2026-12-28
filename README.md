# XY Technology

Business management for leads, quotations, sales, operations and finance, with three roles: Admin, Sales and Operations.

Built with Next.js (App Router), TypeScript, Tailwind CSS, Supabase (PostgreSQL, Auth, Storage, Row Level Security) and the OpenAI Responses API.

## What each role can do

| Role | Pages |
| --- | --- |
| Admin | Dashboard, Search, AI Assistant, Leads & Pipeline, Customers 360, Quotations, Tasks, Sales, Operations, Services & Products, Government Schemes, Expenses, Profit & Loss, Reports, Members, Alerts, Automation, Audit Log, Settings |
| Sales | Dashboard, AI Assistant, My Leads, My Customers, Quotations, My Tasks, New Sale, My Sales. Only their own records |
| Operations | Dashboard, My Assigned Work. Only jobs assigned to them, without prices or customer details |

A new installation is empty. It contains no demo records.

## Set up

You need Node.js 20.9 or newer, a Supabase project, and an OpenAI API key for the assistant.

### 1. Create the database

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. Apply the migrations from this folder:

   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```

   This creates every table, rule, Row Level Security policy and the private `documents` storage bucket.
3. In the Supabase dashboard, open [Authentication > Sign In / Providers](https://supabase.com/dashboard/project/_/auth/providers) and turn **off** "Allow new users to sign up". Leave the Email provider on. Leave anonymous sign-ins off.
4. In the Email provider, set the minimum password length to 10.

Do not run `supabase config push`: `supabase/config.jsonc` holds settings for local work only.

An account without a profile in the company can read nothing, so step 3 is a second lock and not the only one.

### 2. Set the environment variables

Copy `.env.example` to `.env.local` and fill it in.

| Name | Where to find it |
| --- | --- |
| `SUPABASE_URL` | The project's API URL |
| `SUPABASE_PUBLISHABLE_KEY` | Project Settings > API Keys |
| `SUPABASE_SECRET_KEY` | Project Settings > API Keys. Full database access: server only |
| `OPENAI_API_KEY` | OpenAI dashboard. Optional: without it only the AI Assistant is off |
| `OPENAI_MODEL` | `gpt-6-luna` unless you change it |

Never commit `.env.local`, and never add `NEXT_PUBLIC_` to any of these names.

### 3. Create the first Admin

```bash
npm ci
```

```bash
node --env-file=.env.local scripts/create-first-admin.mjs
```

The script asks for the company name, the Admin's name and email, and prints a temporary password. It works only once, while the database is empty.

### 4. Start the app

```bash
npm run dev
```

Open <http://localhost:3000> and sign in. You choose your own password, then set the currency, number format, rounding, time zone, financial year and tax. None of these is assumed. Then add services and members.

## Deploy to Vercel

1. In Vercel, choose **Add New > Project** and import this repository. Keep the detected Next.js settings.
2. Under **Environment Variables**, add the five names above. Mark the two secret keys as sensitive.
3. The server runs in Dublin (`dub1` in `vercel.json`), next to a Supabase project in West EU (Ireland). If your database is elsewhere, change this to the closest Vercel region.
4. Deploy, open the site, and sign in as the first Admin.

For later database changes, run `npx supabase db push` before you deploy the matching code. Turn on backups for the Supabase project before you enter real data. Database backups do not include uploaded files.

## How access is protected

- Every table has Row Level Security. The app reads and writes with the signed-in member's own rights, so a mistake in a page cannot show another member's records.
- Changes go through database functions that check the role, the owner and the business rules, and write to the audit log.
- The browser never receives a Supabase or OpenAI key. The session is kept in a cookie that scripts cannot read.
- The secret key is used only to manage sign-in accounts.
- Files go to private storage. Only PDF, JPG and PNG up to 10 MB are accepted, and the content is checked as well as the name. Every download is checked and logged, and its link expires after 60 seconds.
- Deactivating a member takes effect on their next click.
- The assistant can only read, and only what the member can already open. Limits: 8 questions a minute and 200 a day for each member. Questions and the matching records are sent to OpenAI with storage of responses turned off. Operations has no assistant.

## Business rules worth knowing

- **Tax:** each service has its own rate, and the default comes from Settings. A tax can be split into named parts for documents.
- **Profit & Loss:** Settings has an "Include tax in Profit & Loss" switch. It starts on. Only approved expenses are counted.
- **Currency and rounding** are fixed once the first quotation, sale or expense exists.
- **New sale:** every document listed in Settings is required.
- **Companies:** one company for each installation. Every record already carries a company ID, so more companies can be added later without rebuilding the data.
- Email notifications and payment gateways are not part of this release.

### Differences from the prototype

The original `XY Technology — Business Management Prototype.html` is kept for reference. These points work differently on purpose:

- Later payments can be recorded on a sale. The prototype accepted only the first one.
- A discount cannot be more than the price, and a payment cannot be more than the amount due.
- An Admin can choose or change a lead's owner and reassign tasks. An Admin's quotation belongs to the lead's owner or a chosen sales member.
- Two sales members can each have the same customer. Their records are never merged.
- Operations does not see prices or customer details.
- Work stages that the workflow depends on can be renamed and moved but not removed.
- Setting a job to Completed or to the correction stage updates the sale as well.
- "Payment due" reminders appear in the app only.
- The assistant uses a real AI model on live records.
- Date, financial year, deactivated sign-in and unsafe text errors in the prototype are fixed.

## Tests

The database and browser tests erase all data, so they refuse to run against anything but a local Supabase. They need Docker.

```bash
npx supabase start
```

`npx supabase status` prints the local keys. Set them as `TEST_SUPABASE_PUBLISHABLE_KEY` and `TEST_SUPABASE_SECRET_KEY`, then:

| Command | What it checks |
| --- | --- |
| `npm run lint`, `npm run typecheck` | Code quality and types |
| `npm test` | Money, tax, dates, links and CSV |
| `npm run test:db` | Row Level Security, roles and workflows in the database |
| `npm run build` | Production build. Run it before the browser tests |
| `npm run test:e2e` | The whole app in a browser, from an empty database to a finished sale, on desktop, tablet and phone |

Do not run `test:db` and `test:e2e` at the same time: they share one database. The browser tests use a local stand-in for OpenAI, so they cost nothing.

On a new machine, run `npx playwright install chromium` once.

## Folders

| Folder | Contents |
| --- | --- |
| `src/app` | Pages and API routes |
| `src/actions` | Every change a member can make, with validation |
| `src/components` | Interface |
| `src/lib` | Session, database access, formatting, assistant |
| `supabase/migrations` | Database structure, security policies and business rules |
| `scripts` | First Admin |
| `tests` | Unit, database and browser tests |

`src/components/bits` contains a component from [React Bits](https://reactbits.dev), used under the licence in that folder. It may be used in this app but not sold or shared on its own.
