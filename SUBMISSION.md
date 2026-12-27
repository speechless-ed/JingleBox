# JingleBox: hackathon submission

**BuzzChat Christmas Build Weekend**

**One link. One room. Everyone plays.**

| | |
|---|---|
| **Team** | Solo devloper|
| **Project name** | JingleBox |
| **Live demo** | https://jinglebox.vercel.app/ |
| **GitHub repository** | https://github.com/speechless-ed/JingleBox |

## Description

Online Christmas get-togethers often have nothing to do, and many party games ask everyone to install something first. JingleBox is a mobile-first web app that puts the party behind one link. A host creates a room, friends join on their own phones with just a name, and everyone plays the same Christmas games at the same moment.

## Key features

- Private rooms with a six-character code and invite link, up to 12 players.
- Live lobby: players appear without refreshing.
- **Guess the Emoji:** eight questions, 20 seconds each, with a speed bonus for right answers.
- **Christmas Hot Takes:** eight timed votes with two to four choices, revealed as percentages.
- One leaderboard across both games and a Christmas Champion screen.
- Rejoin after a refresh or lost signal; late joiners drop into the current round.
- If the host is away for 60 seconds, another player takes over.
- Scores, answers and host controls are checked in the database, not in the browser.

## Technology stack

React, TypeScript, Vite, Tailwind CSS, Lucide, Supabase (Postgres, anonymous auth, Row Level Security, Realtime) and Vercel.

## Team contributions
Mchael Edem Bosuakpe
Built solo. I set the product direction and requirements, approved each build stage, supplied the question sets, tested the app and reported bugs, and handled GitHub and the Vercel deployment. The AI tools below helped with planning, design and the code.

## AI tools used

- **ChatGPT (OpenAI):** product planning, feature definition, UI/UX direction, technical guidance, prompt engineering and development support.
- **Claude (Anthropic):** implementing features, writing and refining code, database design, debugging and testing.

## A successful AI prompt

From the standing instructions given to the coding assistant before any code was written:

> Validate sensitive game operations on the server. Do not trust client-submitted scores, answers or host permissions. Do not claim a feature works unless you have actually tested it.

Why it worked: scoring and host checks were built into database functions, correct answers were kept where the app can't read them, and each stage was tested before approval.

## Screenshots and demo video

- [Landing page](docs/screenshots/1-landing.png)
- [Multiplayer lobby](docs/screenshots/2-lobby.png)
- [Guess the Emoji gameplay](docs/screenshots/3-emoji-question.png)

Captured from the app running in automated browser tests against a local test server, with made-up players and demo questions.

**Demo video:** https://youtu.be/N4zh4xega0A
