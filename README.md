# Family Debt Ledger (`debt_tracker`)

A local-first Next.js + Drizzle ORM + SQLite web app to track, manage, and strategically pay off family debts—with Thai/English (`EN / ไทย`) language switching and a smooth upgrade path to cloud hosting later.

## Features
- **Family Overview Dashboard (`/`)**: Total remaining debt, monthly minimum total, estimated monthly interest, projected debt-free date, family member filters, "Due This Month" checklist, and payoff trajectory chart.
- **Debts Management (`/debts`)**: Add, edit, mark paid off, reopen, or permanently delete debts across **Reducing-Balance Loans**, **Revolving Credit Cards**, and **0% / Fixed Installments**.
- **Installments, Real Excess Payments & Per-Debt Simulator (`/debts/[id]`)**:
  - Full projected month-by-month installment schedule (principal, interest, ending balance).
  - Log both **Monthly Payments (with optional extra principal)** and standalone **Pay Extra / Lump Sum (`จ่ายโปะเพิ่ม`)** payments—updating real remaining balance and recalculating all future installments immediately.
  - Interactive one-time and recurring excess payment simulator with one-click commit to real balance.
- **Whole-Family Payoff Planner (`/planner`)**: Compare **Minimum Only**, **Avalanche**, **Snowball**, and **Custom Allocation** strategies with automatic minimum rollover.
- **Bilingual UI (`EN / ไทย`) & Settings (`/settings`)**: Instant header language toggle, configurable currency (default `THB ฿`), family member tags, Light/Dark mode, and local JSON Export/Import backup.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The SQLite database is automatically created at `./data/family-debt.db` on first run.

## Scripts
- `npm run dev` — Start development server
- `npm run build` — Production build
- `npm run start` — Serve production build
- `npm run typecheck` — Run TypeScript type check
- `npm test` — Run Vitest unit tests for the financial calculation engine

## Upgrading to Cloud Hosting Later
To share the app with family members on mobile:
1. Provision a hosted LibSQL / Turso database (or switch Drizzle to PostgreSQL/Supabase).
2. Set `DATABASE_URL` and `DATABASE_AUTH_TOKEN` in your deployment environment (e.g., Vercel).
3. Add authentication middleware (e.g., Auth.js or Clerk) to protect routes.
