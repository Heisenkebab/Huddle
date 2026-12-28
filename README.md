# Huddle

A [Next.js](https://nextjs.org) app backed by [Supabase](https://supabase.com).

## Prerequisites

- [Node.js](https://nodejs.org) 20+
- A Supabase database on Postgres 16 or later, either:
  - **Hosted:** a free project created at [database.new](https://database.new) (new projects already run Postgres 17; check an older project under **Project Settings → Infrastructure** and upgrade it if it's on 15), or
  - **Local:** [Docker](https://docs.docker.com/get-docker/) running, for the Supabase CLI (already a dev dependency)

## Setup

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
3. Keep **Allow new users to sign up** and **Allow anonymous sign-ins** turned on (**Authentication → Sign In / Providers**). It looks like turning off sign-ups would make the instance safer, but it also blocks anonymous sign-ins, so guests could no longer join through invite links. The hook from step 4 is what restricts account creation: anonymous guests need a valid invite, and every other account must be created by the server.
4. Turn on the hook that blocks sign-ups without a valid invite. Locally `supabase/config.toml` does this, but a hosted project needs it set by hand: go to **Authentication → Hooks → Add hook → Before User Created**, pick **Postgres**, and choose `public.before_user_created`. (Don't use `supabase config push` for this: it would also copy the local-only settings such as `site_url` to the hosted project.)

   To check that it's on, try an anonymous sign-up without an invite. It must fail with `403` and `"msg":"invite_invalid"`:

   ```bash
   curl -s -X POST "<your-project-url>/auth/v1/signup" \
     -H "apikey: <your-publishable-key>" -H "Content-Type: application/json" -d '{}'
   ```

   If it returns a session instead, the hook is off. Delete the anonymous user that call just created (**Authentication → Users**) and turn the hook on.

5. Set the password rule, so it also applies when someone changes their password: under **Authentication → Sign In / Providers → Email**, set the minimum length to 8 and require lowercase and uppercase letters, digits and symbols. Locally `supabase/config.toml` does this. If your local stack was already running, restart it with `npx supabase stop` and `npx supabase start`; your data is kept.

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
SUPABASE_SECRET_KEY=your-secret-key
INSTANCE_PASSWORD=your-instance-password   # optional
```

- **Hosted:** click **Connect** in the Supabase dashboard, or open **Project Settings → API Keys**.
- **Local:** use the values from `npx supabase status`.

`SUPABASE_SECRET_KEY` lets the server create accounts. It bypasses all access rules, so never give it a `NEXT_PUBLIC_` prefix. `INSTANCE_PASSWORD` is asked for when someone creates an account. Without it, anyone who can reach the server can create one. Signing in and joining through an invite link never need it.

A hosted Supabase project limits sign-ins per IP address. You set the limit under **Authentication → Rate Limits**. The local stack doesn't limit them, so don't expose it to the internet.

### 4. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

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

Apply it locally with `npx supabase db reset`, or to the hosted project with `npx supabase db push`.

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
