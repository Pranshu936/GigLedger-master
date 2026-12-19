# GigLedger

GigLedger is a responsive freelance finance dashboard built with HTML, CSS, and JavaScript. GitHub Pages can host the frontend; Supabase provides secure user accounts and account-scoped finance data.

## Run locally

Requires Node.js 18 or newer. No packages need to be installed.

```sh
npm run dev
```

Open [http://127.0.0.1:3030](http://127.0.0.1:3030). The preview serves only the static app files. The browser loads the Supabase JavaScript client from jsDelivr.

## Configure Supabase

1. Create a Supabase project.
2. In **Project Settings → API**, copy the project URL and the **publishable key** (or legacy `anon` key). Put these in [supabase-config.js](./supabase-config.js). These browser credentials are public by design; **never** put a service-role or secret key in this file.
3. Open the Supabase **SQL Editor** and run the complete [supabase-setup.sql](./supabase-setup.sql). It creates/updates the profile, transaction, client, project, invoice, and savings-goal schema, owner-only row-level security (RLS) policies, and profile/showcase-data functions. It also creates profile rows for existing Auth users that are missing one; existing profiles and records are not overwritten or deleted.
4. In **Authentication → URL Configuration**, add your local URL (for example `http://127.0.0.1:3030/`) and published GitHub Pages URL to the allowed redirect URLs. Set your production site as the Site URL.
5. In **Authentication → Providers**, enable email/password and, if desired, configure Google and GitHub OAuth credentials and callback URLs. OAuth providers must also be enabled in the provider's own console.
6. In **Authentication → Email**, keep **Confirm email** enabled to require verified addresses. Configure SMTP for reliable production email delivery; Supabase's default email service is rate-limited.

Email signup requires a name, a 10-character minimum password, and acceptance of the terms/privacy notice. The app supports email verification, password reset, and Google/GitHub OAuth. Data reads and writes go to Supabase, and the included RLS policies restrict each account to its own rows.

After applying the SQL, sign in to `93.6pranshukumar@gmail.com` and open **Settings → Showcase data → Load demo data** to add 110 clearly labeled fictional records to that account. The 48 showcase transactions now span the current calendar year and include deductible and non-deductible expenses across multiple categories so the Tax Planner has data to explore. Both the UI and database function restrict showcase loading/removal to this email. Existing records are left unchanged. To refresh previously loaded showcase transactions, use **Remove demo data**, then **Load demo data** again; removal deletes only generated records.

## Publish with GitHub Pages

1. Push the project to a GitHub repository.
2. Open **Settings → Pages**.
3. Choose **Deploy from a branch**, select your branch and the repository root (`/`), then save.
4. Add the final Pages URL to the Supabase allowed redirect URLs before testing signup/OAuth.

There is no frontend build step. GitHub Pages hosts only the static files; sign-in, authorization, and persistent account data depend on the configured Supabase project.

## What works

- Responsive overview dashboard, six-month chart, dark theme, and mobile navigation.
- User-scoped transactions: add, edit, delete, search, filter, and CSV export.
- User-scoped clients, projects, invoices, and savings goals: create, edit, and delete records; change project and invoice status.
- Per-account currency and estimated tax rate preferences.
- Tax-deductible expense tracking, selectable tax years, deductible-category drill-down, live tax-rate previews, quarterly savings targets, and downloadable estimates.
- Signup confirmation, password recovery, and optional Google/GitHub sign-in.
- Account isolation enforced by Supabase row-level security (not just hidden UI).

Invoices are records for tracking only: the app does not generate or send invoice documents, collect payments, or connect to a payment processor. Tax figures and quarterly targets are simplified planning estimates, not tax advice or payment deadlines; the planner does not calculate tax brackets, credits, or payments made. Sample records are explicitly marked Demo and can be removed from Settings.

## Privacy and security

Credentials and finance records are handled by your configured Supabase project. The frontend uses only the Supabase publishable/anon key; the database's RLS policies enforce ownership. Do not disable RLS or expose a service-role key. The short Terms/Privacy notices in the signup UI are starter copy; replace them with reviewed policies before public/commercial use.

The original SQLite database file is retained as an archive; the static app does not read or modify it.
