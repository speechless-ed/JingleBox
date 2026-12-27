# JingleBox

**One link. One room. Everyone plays.**

A mobile-first, real-time Christmas party web app. One person creates a room, friends join on their own phones with a code or link, and everyone plays together. No accounts, no installs.

**Live app:** https://jinglebox.vercel.app/

## What you can do

- Create a room and share a 6-character code or an invite link (up to 12 players).
- **Guess the Emoji:** eight timed questions; faster right answers score more.
- **Christmas Hot Takes:** eight quick votes (agree or disagree, this or that) with live percentages.
- Follow one running leaderboard across both games and crown a Christmas Champion.
- Refresh, lose signal or join late without losing your place. If the host disappears, someone else takes over.

## Screenshots

| Landing | Lobby | Guess the Emoji |
|---|---|---|
| ![Landing page](docs/screenshots/1-landing.png) | ![Lobby with five players](docs/screenshots/2-lobby.png) | ![A timed emoji question](docs/screenshots/3-emoji-question.png) |

| Reveal | Champion | Hot Takes |
|---|---|---|
| ![Answer reveal and leaderboard](docs/screenshots/4-emoji-results.png) | ![Christmas Champion](docs/screenshots/5-champion.png) | ![Vote results](docs/screenshots/6-hot-takes-reveal.png) |

The screenshots come from automated test runs with made-up players and demo questions.

## Built with

React, Vite, TypeScript, Tailwind CSS, Supabase (Postgres, anonymous auth, Row Level Security, Realtime) and Vercel.

## How it stays fair

- The app never writes to tables. Every action is a database function that checks who is calling.
- Scores are calculated in the database. The browser never sends a score.
- Correct answers live in a private schema and are only sent once a question has closed.
- One answer or vote per player per round, enforced by the database.
- Host actions (start, next, end, back to lobby, reset scores) are refused for everyone else.
- Players can only read the room they are in.

## Run it locally

Needs Node 22.12 or newer.

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase values
npm run dev
```

To open it on your phone (same Wi-Fi): `npm run dev -- --host`, then visit the "Network" address it prints.

```bash
npm run check:supabase   # confirms your Supabase URL and key work
npm run typecheck
npm run build
```

## Set up a new Supabase project

The team's live project is already set up. For a fresh one:

1. Turn on **anonymous sign-ins** (Authentication), or nobody can create or join a room.
2. Run the files in `supabase/migrations` in the SQL editor, in filename order. They include the Hot Takes statements.
3. Add the emoji questions. **They are not in this repository**, because it is public and the file holds the answers. Run the team's `emoji-questions-answer-key.sql` in the SQL editor (keep it in `supabase/private/`, which Git ignores). Guess the Emoji needs at least 8 questions.
4. Copy the project URL and publishable key into `.env.local`.

## Environment variables

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The publishable key (safe in the browser with Row Level Security on) |

Never use the service-role (secret) key in this app.

## Deploy to Vercel

1. In Vercel: **Add New → Project**, and import this GitHub repository.
2. Keep the detected **Vite** preset (build `npm run build`, output `dist`).
3. Add both environment variables above **before** the first deploy. They are baked in at build time, so redeploy after changing them.
4. Deploy, then open the production URL in a private window to check that it loads without a Vercel login.

## Game rules

- **Both games:** 20 seconds per question. You can change your pick until time runs out, and only the last one counts. Questions the room hasn't seen come first.
- **Guess the Emoji:** a right answer is worth 100 points plus up to 50 for speed, timed from your last pick.
- **Christmas Hot Takes:** two to four choices. Voting earns 10 points, plus 10 for picking the most popular choice (all of them in a tie). Nobody sees who voted for what.
- **Leaderboard:** totals carry across games until the host resets them. Ties share a place.
- **Host handover:** after 60 seconds away, the longest-connected player becomes host.

## Project layout

| Path | What lives there |
|---|---|
| `src/styles/tokens.css` | Brand colours, radii, shadows and timing |
| `src/components` | Game rounds, leaderboard, champion and shared UI |
| `src/pages` | One file per screen |
| `src/lib/rooms.ts` | Every call to the server |
| `supabase/migrations` | Tables, security rules and server functions |

## Known limitations

- Supabase limits anonymous sign-ins to 30 per hour from one network by default, so a big group on one Wi-Fi can hit it. You can raise it under Authentication → Rate Limits.
- Tested in automated Chromium browsers at phone sizes, not on iPhone Safari.
- Rooms expire after 24 hours and are deleted when someone next creates a room. Anonymous user records are not cleaned up.
- One browser is one player. To try several players on one computer, use different browsers or private windows.
- Supabase pauses free projects after about a week of inactivity. Open the dashboard before a demo.

## Team and process

**AI tools used:**ChatGPT (OpenAI) for Product planning, feature definition, UI/UX direction, technical guidance, prompt engineering and development support. Claude (Anthropic) Assisted with implementing application features, writing and refining code, database design ,debugging  and testing.

Built in six approved stages: foundation, rooms, game sessions, Guess the Emoji, Christmas Hot Takes, polish.
