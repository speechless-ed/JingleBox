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
- The migrations in `supabase/migrations` are already applied to the project. For a new Supabase project, run them in order in the SQL editor.
- Clients can't write to tables. They call database functions, which check who is calling. Host-only ones (start, advance, end, back to lobby, reset scores) refuse everyone else.
- If the host is away for 60 seconds, the longest-connected player becomes host.
- One browser is one player. To try several players on one computer, use different browsers or private windows.

## Guess the Emoji

- Eight questions per game, picked at random, preferring ones the room hasn't seen. 20 seconds each.
- A right answer is worth 100 points plus up to 50 for speed (`50 × seconds left ÷ 20`, rounded down). The server works this out; the app never sends a score.
- Totals update when a question closes. Ending the game mid-question drops that question.
- **The questions are not in this repository**, because it is public and the file holds the answers. The live Supabase project already has them. For a new project, run the team's `emoji-questions-answer-key.sql` in the SQL editor after the migrations (keep it in `supabase/private/`, which Git ignores). At least 8 questions are needed to start a game.

## Christmas Hot Takes

- Eight two-choice questions per game, no timer. The host closes each vote.
- One vote per player, which can't be changed. Until the reveal everyone sees only how many have voted.
- The reveal shows percentages and vote counts, never who chose what. Voting earns 10 points, plus 10 more for the more popular side (both sides in a tie).
- The questions are in `supabase/migrations`, so a new project gets them automatically.

## Environment variables

`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The publishable key is safe in the browser once Row Level Security is on. Never use the service-role (secret) key in this app. On Vercel, add both in the project's environment settings.

## Stage status

1. Foundation: built
2. Room system: built
3. Game infrastructure: built
4. Guess the Emoji: built
5. Christmas Hot Takes: built
6. Polish and deployment
