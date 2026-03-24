# TrendPilot AI SaaS

A full-stack SaaS project with:

- Secure authentication (signup/login + JWT)
- Plan-based subscriptions (Free, Pro, Enterprise)
- Tracker CRUD with plan limits
- AI-style trend insight feed
- Analytics summary dashboard
- Modern responsive landing + app UI

## Tech Stack

- Node.js + Express 5
- SQLite (`better-sqlite3`)
- Vanilla JS frontend (single-page dashboard flow)
- Custom CSS design system

## Run Locally

```bash
npm install
npm run dev
```

Open: `http://localhost:3000`

## Optional Environment Variables

- `PORT` (default: `3000`)
- `JWT_SECRET` (recommended for production)
- `DB_PATH` (custom SQLite file location)

Example:

```bash
JWT_SECRET="replace-with-strong-secret" PORT=4000 npm run dev
```

## API Overview

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/plans`
- `POST /api/billing/subscribe`
- `GET /api/trackers`
- `POST /api/trackers`
- `DELETE /api/trackers/:id`
- `GET /api/insights`
- `GET /api/analytics/summary`

## Production Notes

- Replace `JWT_SECRET` with a strong secret.
- Integrate real billing (Stripe/Paddle) in `POST /api/billing/subscribe`.
- Add HTTPS, request rate limiting, and audit logging.
