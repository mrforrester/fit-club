# Fit Club: workout tracker

A personal fitness tracker that runs as an installable web app on Android. It grew out of
the original `pt-tracker.html` and keeps its PT exercises, warm ups, pick/continue groups,
notes and look, but now actually saves everything.

## What it does

- **Today:** log sets, reps, weight and notes live. Pick a gym day or a home mobility day and
  how much time you have. Optional exercises are dropped to fit; the prescribed PT block never is.
- **PT block (locked):** exactly what your PT prescribed. Only changes when you edit it under
  Settings → PT program after a visit.
- **Rotating 4-week blocks:** core (cables, kettlebells, machines, free weights), cardio
  (incline treadmill formats and swim workouts) and home mobility are re-picked every 4 weeks.
  Weeks 1–3 build, week 4 is lighter. "Swap" any exercise you don't like and it won't come back.
- **Knee guardrail:** knee-loading moves (stairmaster, jogging, swings, deep squats, lunges)
  stay locked until you tick *Cleared by PT* in Settings.
- **Progress:** sessions per week, cardio minutes per week, any exercise over time, body weight,
  and progression suggestions: after two sessions in a row at the top of the range with no pain
  notes in either, it suggests a small bump. You decide.
- **Works offline.** Everything is saved on the phone first and syncs to Supabase when online.
- **Backups:** download a JSON backup any time. "Load backup" also takes files from the old PT tracker.

## Setup

### 1. Host it on GitHub Pages
GitHub Pages on a free account only serves **public** repositories. This repo is private, so either make it
public (Settings → General → Danger Zone → Change visibility; your data lives in Supabase, not here) or use GitHub Pro.
Repository → Settings → Pages → *Deploy from a branch* → `main` / `(root)` → Save.
The app will be at `https://mrforrester.github.io/fit-club/`.

### 2. Supabase (free tier)
1. Create a project at [supabase.com](https://supabase.com).
2. SQL Editor → New query → paste [`supabase/schema.sql`](supabase/schema.sql) → Run.
3. Authentication → Users → *Add user* → *Create new user* with your email and a password
   (tick *Auto confirm user*).
4. Authentication → Sign In / Providers → turn **off** *Allow new users to sign up*, so nobody
   else can make an account.
5. Project Settings → API Keys: copy the Project URL and the anon / publishable key into
   `js/config.js` (or paste them in the app under Settings → Cloud sync). Never use the
   service role or secret key here.

### 3. Install on your phone
Open the Pages URL in Chrome on Android → ⋮ menu → *Add to Home screen* / *Install app*.

## How it's built

Plain HTML, CSS and JavaScript modules. No build step.

| File | What's in it |
|---|---|
| `js/data.js` | PT program defaults, exercise library with knee and equipment tags, mobility moves |
| `js/planner.js` | 4-week blocks, time fitting, swaps, progression suggestions |
| `js/store.js` | Local storage, change tracking, backup import/export |
| `js/sync.js` | Supabase sign-in and sync (newest change wins) |
| `js/charts.js` | Small SVG charts |
| `js/app.js` | The screens |
| `sw.js` | Offline cache. Bump `VERSION` when files change. |
| `vendor/supabase.js` | Supabase JS client v2.120.0 (MIT), vendored so the app works offline |

To try it locally: `python3 -m http.server` in this folder, then open http://localhost:8000.

## License

Copyright 2026 to the owner of the MrForrester account. All rights reserved. This code is shared for viewing only, and no
permission is given to copy, modify or reuse it. The vendored Supabase client in `vendor/`
keeps its own MIT license (`vendor/supabase-LICENSE`).
