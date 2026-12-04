# Huddle

A [Next.js](https://nextjs.org) app backed by [Supabase](https://supabase.com).

## Prerequisites

- [Node.js](https://nodejs.org) 20+
- A Supabase database on Postgres 16 or later, either:
  - **Hosted:** a free project created at [database.new](https://database.new) (new projects already run Postgres 17; check an older project under **Project Settings → Infrastructure** and upgrade it if it's on 15), or
  - **Local:** [Docker](https://docs.docker.com/get-docker/) running, for the Supabase CLI (already a dev dependency)
- To deploy your own instance: a [GitHub](https://github.com) and a [Vercel](https://vercel.com) account

## Deploy your own instance

Fork the repository and let the Supabase and Vercel integrations deploy it. Every push to `main` of your fork then applies new migrations to your Supabase project and redeploys the app on Vercel.

1. Fork this repository on GitHub.
2. Create a new, empty project at [database.new](https://database.new).
3. Apply the migrations that are already in the repository once, from a clone of your fork. The integration only deploys on pushes to `main`, so connecting it doesn't run them:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
   `db push` records the migrations as applied, so the integration only runs newer ones.
4. Connect the fork to the Supabase project under **Project Settings → Integrations → GitHub**:
   - **Working directory:** `.`
   - **Production branch:** `main`
   - Turn on **Deploy to production**.
   - Leave preview branches off. They are billed per hour and not covered by the Spend Cap.
5. Apply the [hosted project settings](#hosted-project-settings). The integration only applies migrations, not the settings in `supabase/config.toml`.
6. Import the fork in [Vercel](https://vercel.com/new) and add the [Supabase integration](https://vercel.com/marketplace/supabase), connected to your Supabase project. It adds the Supabase environment variables to the Vercel project. The app reads `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. If the publishable key is missing, add it under **Settings → Environment Variables** (the value is under **Project Settings → API Keys** in Supabase). `vercel.json` only deploys `main`.

To update your instance, click **Sync fork** on GitHub.

### Notes

- **Applied the migrations in the SQL Editor instead of with `db push`?** Then they aren't recorded, and the integration runs them all again, which fails because the tables exist. Mark each one as applied first:
  ```bash
  npx supabase link --project-ref <your-project-ref>
  npx supabase migration repair --status applied <version>   # once per file in supabase/migrations/
  ```
- **Don't add or edit migrations in your fork.** **Sync fork** then runs into conflicts, or your migration history no longer matches this repository.
- Vercel and Supabase deploy at the same time, so for a moment after a push the new app code can run against the old schema. If a migration fails, the app is deployed anyway. Check the deployment under **Project Settings → Integrations → GitHub** in Supabase.

## Setup

To run the app locally, against a hosted project or a local Supabase stack.

### 1. Install dependencies

```bash
npm install
```

### 2. Set up the database

The schema lives in `supabase/migrations/`. Pick one of the options below.

**Option A: hosted Supabase project**

1. Create a project at [database.new](https://database.new).
2. Apply the migrations using **one** of these methods:
   - Open the project's **SQL Editor**, paste the contents of each file in `supabase/migrations/` (oldest first), and run it.
   - Or push them with the CLI:
     ```bash
     npx supabase login
     npx supabase link --project-ref <your-project-ref>
     npx supabase db push
     ```
3. Apply the [hosted project settings](#hosted-project-settings).

**Option B: local Supabase (Docker)**

```bash
npx supabase start   # starts the local stack and applies migrations
```

When it finishes, it prints the local `Project URL` and `Publishable` key. You can print them again later with `npx supabase status`. To stop the stack, run `npx supabase stop`.

### 3. Configure environment variables

Create a `.env.local` file in the project root. Git ignores it, so every developer needs their own:

```bash
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

- **Hosted:** click **Connect** in the Supabase dashboard, or open **Project Settings → API Keys**.
- **Local:** use the values from `npx supabase status`.

### 4. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Hosted project settings

A hosted project needs these set by hand, whether it was set up with the integrations or by hand. Locally `supabase/config.toml` takes care of them.

1. Keep **Allow new users to sign up** and **Allow anonymous sign-ins** turned on (**Authentication → Sign In / Providers**). It looks like turning off sign-ups would make the instance safer, but it also blocks anonymous sign-ins, so guests could no longer join through invite links. The hook from step 2 is what restricts account creation: anonymous guests need a valid invite, and every other account must be created by the server.
2. Turn on the hook that blocks sign-ups without a valid invite: go to **Authentication → Hooks → Add hook → Before User Created**, pick **Postgres**, and choose `public.before_user_created`. (Don't use `supabase config push` for this: it would also copy the local-only settings such as `site_url` to the hosted project.)

   To check that it's on, try an anonymous sign-up without an invite. It must fail with `403` and `"msg":"invite_invalid"`:

   ```bash
   curl -s -X POST "<your-project-url>/auth/v1/signup" \
     -H "apikey: <your-publishable-key>" -H "Content-Type: application/json" -d '{}'
   ```

   If it returns a session instead, the hook is off. Delete the anonymous user that call just created (**Authentication → Users**) and turn the hook on.

## Project structure

| Path                     | Purpose                                                                 |
| ------------------------ | ----------------------------------------------------------------------- |
| `app/`                   | Next.js App Router pages and layouts                                    |
| `components/ui/`         | shadcn/ui components                                                    |
| `lib/supabase/server.ts` | Supabase client for Server Components, Server Functions, Route Handlers |
| `lib/supabase/client.ts` | Supabase client for Client Components (`"use client"`)                  |
| `supabase/migrations/`   | SQL migrations for the database schema                                  |
| `supabase/config.toml`   | Supabase CLI configuration for the local stack                          |

## Database changes

Create a new migration instead of editing an existing one:

```bash
npx supabase migration new <name>   # creates supabase/migrations/<timestamp>_<name>.sql
```

Apply it locally with `npx supabase db reset`. A hosted project connected to the GitHub integration gets it when the migration is merged into `main`; otherwise push it with `npx supabase db push`.

Grant the privileges a new table or function needs in the same migration (for example `GRANT SELECT ON public.<table> TO authenticated;`). Hosted projects don't grant new tables to the Data API roles automatically, so without it the app fails with `permission denied for table`.

## Forgotten passwords

Without a mail server (SMTP), users can't reset their password themselves: a hosted project without its own SMTP server only sends emails to the project's team members, and locally they end up in Mailpit at [http://localhost:54324](http://localhost:54324). The person running the instance sets a new password instead and passes it on, using **one** of these:

- **SQL** (the project's **SQL Editor**, or `psql` locally):
  ```sql
  update auth.users
  set encrypted_password = extensions.crypt('<new-password>', extensions.gen_salt('bf'))
  where email = '<user-email>';
  ```
- **Admin API** (needs the secret key from **Project Settings → API Keys**):
  ```ts
  await admin.auth.admin.updateUserById("<user-id>", {
    password: "<new-password>",
  });
  ```

Guests who joined through an invite link have no password, so this doesn't apply to them.

## Learn more

- [Next.js documentation](https://nextjs.org/docs)
- [Supabase + Next.js quickstart](https://supabase.com/docs/guides/getting-started/quickstarts/nextjs)
- [Supabase CLI reference](https://supabase.com/docs/reference/cli/introduction)
