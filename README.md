# Setu Sante (ಸೇತು ಸಂತೆ)

A two-way bridge between village shops and the customers around them. HACK-Z 2026, SIT Tumkur. Team Blueberry.

- **Customers** ask by voice or photo which nearby shop has an item, then walk straight there (3D shop view, landmark directions).
- **Shopkeepers** never fill forms: bill with a calculator or a photo of the chit, speak khata and stock, get a daily Kannada newspaper and a voice helper.
- **The data loop:** stock from billing tells customers who has what; customer searches tell shops what to stock.

Live: https://setu-sante.vercel.app

## Code
- `frontend/` — the app (Next.js 14, API routes, Tailwind, MapLibre + three.js, Gemini 2.5 Flash, ElevenLabs voice agents). Old prototype UI is in `frontend/_archive`.
- `db/` — Supabase SQL (all tables are `ss_*`) and seed scripts.
- `backend/` — the first FastAPI prototype, no longer used.

## Run locally
```
cd frontend
npm install
copy .env.example .env.local   # fill in the values
npm run dev
```
Every setting is listed in `frontend/.env.example`.

## Deploy
Pushing to `main` deploys to Vercel (project root directory: `frontend`).
