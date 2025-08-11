### DreamRealm (Fantasy Football AI Assistant)

Quick start:

- Copy `.env.example` to `.env` and fill values
- Install deps: `npm install`
- Dev: `npm run dev` (Express + Vite middleware on 3000)
- Build: `npm run build`
- Start: `npm start`

API base: `/api`

Key env vars:
- `OPENAI_API_KEY` (optional in dev)
- `SESSION_SECRET`
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID_BASE` (optional)