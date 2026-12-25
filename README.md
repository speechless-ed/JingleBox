# JingleBox

One link. One room. Everyone plays.

A mobile-first, real-time Christmas party web app built with React, Vite, TypeScript, Tailwind CSS and Supabase.

## Run it

Needs Node 22.12 or newer.

```bash
npm install
cp .env.example .env.local   # skip if you already have .env.local; then fill in your Supabase values
npm run dev
```

To open it on your phone (same Wi-Fi): `npm run dev -- --host`, then visit the "Network" address it prints.

## Check it

```bash
npm run check:supabase   # confirms your Supabase URL and key work
npm run typecheck
npm run build
```

## Layout

| Path | What lives there |
|---|---|
| `src/styles/tokens.css` | Every brand colour, radius, shadow and timing |
| `src/components/ui` | Button, GlassCard, Input, Avatar, GameCard |
| `src/pages` | One file per screen |
| `src/lib/supabase.ts` | The single Supabase client (`null` until env vars are set) |
| `src/lib/rooms.ts` | Every call to the server about rooms |
| `supabase/migrations` | The database: tables, security rules, server functions |

## Rooms

- Turn on **anonymous sign-ins** in the Supabase dashboard (Authentication), or nobody can create or join.
- The migration in `supabase/migrations` is already applied to the project. For a new Supabase project, run it in the SQL editor.
- Clients can't write to tables. They call `create_room`, `join_room`, `get_room_state` and `leave_room`, which check who is calling.
- One browser is one player. To try several players on one computer, use different browsers or private windows.

## Environment variables

`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The publishable key is safe in the browser once Row Level Security is on. Never use the service-role (secret) key in this app. On Vercel, add both in the project's environment settings.

## Stage status

1. Foundation: built
2. Room system: built
3. Game infrastructure
4. Guess the Emoji
5. Christmas Hot Takes
6. Polish and deployment
