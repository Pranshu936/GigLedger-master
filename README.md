# GigLedger

GigLedger is a responsive finance workspace for freelancers. The frontend is plain HTML, CSS, and JavaScript. GitHub Pages can serve it without a build step; Supabase provides authentication, a Postgres database, private receipt storage, and the optional account-deletion Edge Function.

> **Important:** this is a planning and record-keeping tool, not accounting, tax, legal, payment-processing, or financial advice. Review the data and estimates with a qualified professional.

## Features

- **Authentication:** email/password signup and sign-in, email verification, password recovery, password changes, and optional Google/GitHub OAuth.
- **Dashboard:** responsive overview, date-aware summaries, six-month chart, first-run checklist, light/dark theme, and mobile navigation.
- **Transactions:** create, edit, delete, filter, and search income and expenses; mark deductible expenses; attach private receipts; import/export transactions as CSV.
- **Receipts:** private Supabase Storage bucket for PDF, JPEG, PNG, and WebP files (10 MB maximum). Receipt files are not included in JSON backups.
- **Clients and projects:** account-scoped contact and project records with search, editing, and project status/progress.
- **Invoices:** create and manage invoice records, track status and due dates, print an invoice document, and use the browser's **Save as PDF**. Due-soon and overdue indicators are in-app only.
- **Recurring transactions:** weekly, monthly, and yearly schedules with pause/resume. Due occurrences are generated when the app loads a signed-in account or when **Process due now** is selected.
- **Savings goals:** track goals and record dated contributions.
- **Tax planner:** deductible-expense review, selectable tax years, category drill-down, estimated tax-rate controls, quarterly planning targets, a tax-reserve tracker, and a persisted preparation checklist.
- **Reports and backups:** annual cash-flow, expense-category, and invoice-by-client summaries; downloadable report CSV; complete account-record JSON export.
- **Showcase data:** fictional walkthrough records, with loading and removal restricted in both the interface and database function to the configured allowlisted account.
- **Account settings:** currency and estimated tax rate, profile details, email/password updates, onboarding, and permanent account deletion when the Edge Function is deployed.

## Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>HTML, CSS, JavaScript"]
    Pages["GitHub Pages<br/>Static hosting"]
    Auth["Supabase Auth"]
    API["Supabase API<br/>PostgREST and RPC"]
    DB[("Supabase Postgres")]
    Storage["Private Supabase Storage"]
    Edge["Supabase Edge Function<br/>delete-account"]

    Browser <-->|"loads static files"| Pages
    Browser <-->|"sign-in and session"| Auth
    Browser <-->|"account data and RPC calls"| API
    API <--> DB
    Browser <-->|"owner-scoped receipts"| Storage
    Browser -->|"authenticated deletion request"| Edge
    Edge -->|"verify user, remove files, delete Auth user"| Auth
    Edge -->|"service-role access, server-side only"| Storage
```

### Request and data flow

1. GitHub Pages serves `index.html`, `styles.css`, `app.js`, and `supabase-config.js`. There is no frontend build process. The browser loads the Supabase JavaScript client from jsDelivr.
2. Supabase Auth handles signup, login, OAuth callbacks, recovery, and session persistence. The browser client uses only the Supabase URL and a **publishable key** (or legacy `anon` key).
3. After authentication, the app calls `generate_due_recurring_transactions()` and loads the user's profile and records from Supabase.
4. The app performs CRUD through Supabase's browser API. Queries include the signed-in user ID where appropriate; **Postgres row-level security (RLS) is the authoritative access control**, not the frontend filters.
5. Receipt binaries are uploaded to the private `gigledger-receipts` bucket under a user-owned path. The transaction row stores receipt metadata and the storage path. Signed URLs are used to view files.
6. Recurring schedules, goal contributions, tax checklist items, and tax-reserve contributions are persisted in Postgres. Invoice and recurring reminders are displayed in the app; no email or background scheduler is used.
7. Account deletion is sent to the Edge Function. The function verifies the caller's Supabase session, removes that user's receipt files with server-side credentials, then deletes the Auth user. Database rows referencing that user cascade on deletion.

## Project files

| File | Purpose |
| --- | --- |
| [index.html](./index.html) | Static app shell, auth forms, navigation, and dialogs |
| [styles.css](./styles.css) | Responsive layout, components, light/dark themes, and motion |
| [app.js](./app.js) | Supabase client flows, rendering, validation, and feature logic |
| [supabase-config.js](./supabase-config.js) | Public Supabase URL and publishable/anon key used by the browser |
| [supabase-config.example.js](./supabase-config.example.js) | Safe template for configuring a new copy |
| [supabase-setup.sql](./supabase-setup.sql) | Database tables, indexes, RLS policies, storage policies, triggers, and RPC functions |
| [supabase/config.toml](./supabase/config.toml) | Supabase CLI project and Edge Function configuration |
| [delete-account Edge Function](./supabase/functions/delete-account/index.ts) | Optional authenticated account-deletion function |
| [server.js](./server.js) | Minimal local static-file server; not required by GitHub Pages |
| [package.json](./package.json) | Local `npm run dev` / `npm start` scripts and Node version |
| [requirements.txt](./requirements.txt) | Compatibility note; this project has no Python dependencies |
| [.gitignore](./.gitignore) | Excludes local databases, secrets, caches, and generated files from Git |

The project currently contains no image or screenshot assets; the brand mark and interface illustrations are inline SVG/CSS. The legacy `freelancecash.db` archive is not used by the app. Do not publish it or other private database backups.

## Requirements

### To run locally

- Node.js 18 or newer (only for the included local preview server).
- A modern browser with JavaScript enabled.
- Internet access so the browser can load the Supabase client and contact your Supabase project.

### To use the app

- A Supabase project with the SQL setup below applied.
- A Supabase project URL and publishable key (or legacy `anon` key).
- The `delete-account` Edge Function only if permanent account deletion from Settings is required.

There are no Python packages, npm runtime packages, frontend build tools, or compilation steps required. `requirements.txt` is intentionally comment-only; do not install Python dependencies for this project.

## Supabase setup

1. **Create a Supabase project.**
2. In **Project Settings → API**, copy the project URL and the **publishable key** (or legacy `anon` key). Put them in [supabase-config.js](./supabase-config.js). For a fresh checkout where that file is missing, copy [supabase-config.example.js](./supabase-config.example.js) to `supabase-config.js` first. Never put a `service_role` or secret key in any browser file.
3. In the Supabase **SQL Editor**, run the entire [supabase-setup.sql](./supabase-setup.sql) script. Back up any existing production data before applying schema changes. The script is designed to be rerun and does not overwrite existing profiles or user records.
4. In **Authentication → URL Configuration**:
   - Set the production Site URL to the exact GitHub Pages URL, for example `https://<owner>.github.io/<repository>/`.
   - Add that URL and the local URL `http://127.0.0.1:3030/` to the allowed redirect URLs.
   - If using a custom domain, use that domain as the production Site URL and allow the relevant redirect.
5. In **Authentication → Providers**, enable email/password. To use Google or GitHub, configure their OAuth credentials in Supabase and in each provider's developer console. Use the callback URL shown by Supabase for that project.
6. Keep email confirmation enabled if verified email is required. Configure SMTP for reliable production confirmation and email-change messages; Supabase's default email delivery is rate-limited.
7. Confirm the browser config contains only the project URL and publishable/anon key. These values are public in a static site; database RLS must remain enabled.

### Local preview

```sh
npm run dev
```

Open [http://127.0.0.1:3030/](http://127.0.0.1:3030/). The server allowlists only the static frontend files. Stop it with `Ctrl+C`.

## Database schema

Every account-owned record is tied to `auth.users` (the profile uses `id`; the other tables use `user_id`) and protected by RLS policies. UUID IDs, timestamps, defaults, checks, and indexes are defined in `supabase-setup.sql`.

| Table | Columns and constraints |
| --- | --- |
| `profiles` | `id uuid` primary key and Auth-user foreign key; `full_name text`; `currency text` (`USD`, `EUR`, `GBP`, `CAD`, `AUD`, `INR`, `JPY`); `tax_rate numeric(5,4)` from 0 to 1; `terms_accepted_at timestamptz`; `onboarding_completed_at timestamptz`; `created_at timestamptz` |
| `transactions` | `id uuid`; `user_id uuid`; `description text` (1–80 chars); `amount numeric(14,2)` (> 0); `type text` (`income` or `expense`); `category text` (1–80 chars); `date date`; `deductible boolean`; `is_demo boolean`; optional `receipt_path text` and `receipt_name text`; `created_at timestamptz` |
| `clients` | `id uuid`; `user_id uuid`; `name text` (1–120 chars); `company`, `email`, `phone`, `notes text`; `is_demo boolean`; `created_at timestamptz` |
| `projects` | `id uuid`; `user_id uuid`; `title text` (1–120 chars); `client_name`, `description text`; `status text` (`planned`, `in_progress`, `completed`); optional `due_date date`; `budget numeric(14,2)` (>= 0); `progress integer` (0–100); `is_demo boolean`; `created_at timestamptz` |
| `invoices` | `id uuid`; `user_id uuid`; `invoice_number text` (1–32 chars, unique per user); `client_name text` (1–120 chars); `description text` (1–240 chars); `amount numeric(14,2)` (> 0); `status text` (`draft`, `sent`, `paid`, `overdue`, `cancelled`); `issue_date date`; `due_date date`; `is_demo boolean`; `created_at timestamptz` |
| `goals` | `id uuid`; `user_id uuid`; `name text` (1–120 chars); `description text`; `current_amount numeric(14,2)` (>= 0); `target_amount numeric(14,2)` (> 0); optional `target_date date`; `is_demo boolean`; `created_at timestamptz` |
| `recurring_transactions` | `id uuid`; `user_id uuid`; `description text` (1–80 chars); `amount numeric(14,2)` (> 0); `type text` (`income` or `expense`); `category text` (1–80 chars); `deductible boolean`; `frequency text` (`weekly`, `monthly`, `yearly`); `next_date date`; optional `end_date date`; `active boolean`; `created_at timestamptz` |
| `goal_contributions` | `id uuid`; `user_id uuid`; `goal_id uuid` foreign key to `goals` with cascade delete; `amount numeric(14,2)` (> 0); `note text` (up to 240 chars); `contributed_on date`; `created_at timestamptz` |
| `tax_checklist` | Composite primary key `(user_id uuid, tax_year integer, item_key text)`; year range 2000–2200; key length 1–60 chars; `completed boolean`; `updated_at timestamptz` |
| `tax_reserve_contributions` | `id uuid`; `user_id uuid`; `amount numeric(14,2)` (> 0); `note text` (up to 240 chars); `contributed_on date`; `created_at timestamptz` |

### Database functions and storage

- `create_profile_for_new_user()` is an Auth trigger that creates a profile row on signup. Existing Auth users without a profile are backfilled when the SQL script runs.
- `generate_due_recurring_transactions()` creates due transaction rows and advances schedules, with a limit of 120 occurrences per call.
- `add_goal_contribution()` validates and records a contribution while updating the related goal amount in the same database transaction.
- `seed_showcase_data()` / `remove_showcase_data()` load or remove fictional demo rows; both check the configured allowlisted account in the database.
- The private `gigledger-receipts` Storage bucket accepts PDF, JPEG, PNG, and WebP files up to 10 MB. Storage policies require the first folder in each object path to match the authenticated user's ID.

Rerunning the SQL installs or refreshes these application objects. It does not import data from `freelancecash.db`; the static app does not read that legacy SQLite file.

## Deploy to GitHub Pages

This is a static site; Node is not needed on GitHub Pages.

1. Ensure `supabase-config.js` points to your Supabase project and contains only the publishable/anon key.
2. Commit and push the required frontend files and Supabase setup files to your repository. Keep local database backups and private keys out of the repository.
3. In GitHub, open **Settings → Pages**.
4. Choose **Deploy from a branch**, select the branch and repository root (`/`), then save. GitHub Pages will publish `index.html`.
5. Add the final Pages URL to Supabase's allowed redirect URLs and Site URL.
6. Open the published site and test signup, email confirmation, sign-in, data isolation, and sign-out.

If the repository name or owner changes, update the Supabase Site URL and allowed redirect URLs to match the new Pages URL.

## Optional: deploy account deletion

The app's permanent account deletion action requires the [delete-account Edge Function](./supabase/functions/delete-account/index.ts). Install the [Supabase CLI](https://supabase.com/docs/guides/cli), then run:

```sh
supabase login
supabase link --project-ref <your-project-ref>
supabase functions deploy delete-account
```

The function uses Supabase-provided server-side environment variables, including `SUPABASE_SERVICE_ROLE_KEY`. Do not copy the service-role key into `supabase-config.js`, JavaScript, GitHub Pages, or any other client-side file.

## Data, privacy, and limitations

- RLS is the security boundary for user-owned records. Do not disable RLS or rely on hidden UI as access control.
- The Supabase publishable/anon key is intended for browser use. A service-role/secret key is not.
- JSON backups include account records and receipt metadata/paths, but not receipt file contents. Download receipt files separately if you need a complete offline archive.
- CSV import is limited to 500 records per upload and 2 MB per file. Use the app's exported transaction CSV format.
- Recurring occurrences are generated when a signed-in account loads or the user selects **Process due now**. There is no scheduled background job.
- Invoice documents are printable only. The app does not email invoices, collect payments, connect to a bank, or process cards.
- Due reminders are in-app only; there are no email reminders or push notifications.
- The tax planner uses simplified estimates. It does not implement jurisdiction-specific rules, tax brackets, credits, payments, or filing deadlines.
- Showcase data is fictional, marked as demo data, and restricted to the configured allowlisted account. Remove it from Settings when it is no longer needed.
- The Terms and Privacy notices in the UI are starter copy. Replace them with reviewed policies before public or commercial use.
- The legacy `freelancecash.db` file is not part of the application or migration. Keep a separate private backup if you still need it; do not publish it.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Blank page or Supabase initialization error | Confirm `supabase-config.js` has the correct project URL and publishable/anon key. Check the browser console and network access to jsDelivr. |
| Redirect URL rejected | Add the exact local or deployed URL under Supabase **Authentication → URL Configuration**. |
| Missing table/function or schema-cache error | Run the complete latest `supabase-setup.sql` in the correct Supabase project, then reload. |
| Invalid/expired JWT or repeated 401 | Sign out and sign in again to refresh the browser session. Also verify the project URL/key pair belongs to the same project. |
| Receipt access denied | Confirm the SQL Storage bucket and owner-folder policies were created, and that the signed-in session is valid. |
| Account deletion unavailable | Deploy the `delete-account` Edge Function. Never work around this by putting a service-role key in the frontend. |
| OAuth does not start | Enable the provider in Supabase, configure the provider's client credentials and callback URL, and allow the app's redirect URL. |

## Development

```sh
npm run dev       # Start the local static preview on port 3030
npm start         # Same local preview server
```

There is no automated test script or frontend build step currently. Validate changes in a browser and against a non-production Supabase project before release.

## License

No license file is currently included. Add an appropriate license before redistributing this project.
