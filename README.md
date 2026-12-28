# Family Debt Ledger (`debt_tracker`)

A local-first Next.js 15 + Drizzle ORM + SQLite web app to track, manage, and strategically pay off family debts—featuring a **Tactile Modern Fintech** UI, bilingual **English / Thai (`EN / ไทย`)** support, and a smooth upgrade path to cloud hosting later.

## Features
- **Family Overview Dashboard (`/`)**:
  - **Freedom Hero** with total remaining debt, projected debt-free target, SVG payoff progress ring, and a multi-segment balance mix bar by debt type.
  - **Monthly Principal vs. Interest** breakdown comparing how much of your minimum payments cut principal vs. go to interest.
  - **Monthly Household Ledger** action queue with one-tap minimum logging, status badges (`Paid`, `Overdue`, `Due Soon`), member filtering, and a payoff trajectory area chart.
- **Debts Wallet Gallery (`/debts`)**:
  - Responsive 2-column **wallet-card grid** that visually distinguishes all four debt types:
    - **Reducing-Balance Loans** (Cobalt) — mortgages, auto, personal loans
    - **Revolving Credit Cards** (Iris) — percentage-of-balance floor or fixed minimum
    - **0% / Fixed Installments** (Mint) — fixed-term zero-interest or informal family loans
    - **Interest-Only / OD** (Amber) — overdrafts where minimums cover interest only and extra payments cut principal & future monthly interest
  - Search, filter by family member, sort (balance, APR, monthly interest, due day), switch between `Active` and `Paid Off` tabs, and manage edits/status/deletions via trigger-anchored action menus.
- **Installments, Excess Payments, Adjustments & Simulator (`/debts/[id]`)**:
  - Month-by-month projected installment schedule (principal, extra principal, interest, ending balance), real payment history, and a **Balance Adjustments** log for charges, fees, or rebates.
  - Log **Monthly Payments (with optional extra principal)** or standalone **Pay Extra / Lump Sum (`จ่ายโปะเพิ่ม`)** payments—updating remaining balance and recalculating future installments immediately, with optional bank-statement interest overrides.
  - Collapsible one-time and recurring excess payment simulator with live savings previews and one-click commit to real balance.
- **Whole-Family Payoff Planner (`/planner`)**:
  - Compare **Minimum Only**, **Avalanche**, **Snowball**, and **Custom Allocation** strategies with automatic minimum rollover, multi-line trajectory chart, payoff milestones, and `localStorage` persistence for budget inputs.
- **Bilingual UI (`EN / ไทย`) & Settings (`/settings`)**:
  - Segmented `EN / ไทย` language and `Light / Dark` theme switches in the sidebar (plus mobile top bar) and `System` theme option in Settings.
  - Configurable currency (default `THB ฿`, supports `USD`, `EUR`, `GBP`, `SGD`, `JPY`, `VND`, `IDR`), color-coded family member tags, and local JSON Export/Import backup.

## Design & Interaction Highlights
- **Dark-First Palette & Typography**: Flagship **Slate-Midnight** (`#0b101b` / `#131b2c`) dark mode with **Electric Cobalt** (`#4f7cff`) actions, **Freedom Mint** (`#2dd4a8`) payoff momentum, and Amber/Coral interest alerts—paired with a matching **Cool Porcelain** light mode. Locally bundled **`Plus Jakarta Sans` + `Anuphan`** (`@fontsource`) unify English and Thai typography with `tabular-nums`.
- **Responsive Shell**: Slim `248px` left sidebar on desktop with a local-first privacy badge and bottom utility dock; translucent top bar and thumb-zone bottom navigation on mobile.
- **Motion & UX Polish** (pure CSS + lightweight hooks, no extra motion library):
  - Semantic easing tokens (`--ease-out`, `--ease-in-out`, `--ease-drawer`), GPU-composited `scaleX` progress bars, `scale(0.97)` press feedback, pointer-gated `:hover` effects (`@media (hover: hover) and (pointer: fine)`), and `@media (prefers-reduced-motion: reduce)` fallbacks.
  - **`SegmentedControl`**: Synced `clip-path` + `ResizeObserver` sliding pill across navigation switches, tabs, and modal controls.
  - **`ModalDialog` & `ActionMenu`**: Centered modals (`250ms/200ms`, `scale(0.96)`) and trigger-anchored popovers (`200ms/160ms`, `scale(0.95)`) with keyboard navigation, focus trapping, and dirty-form discard guards.
  - **`ToastProvider`**: Sonner-style stacked toasts (`380ms/260ms`) with undo actions, hover gap bridge, and automatic timer pause when the browser tab is hidden.
  - **`CollapsiblePanel`**: Measured-height animated disclosures (`220ms`) for the simulator, optional debt fields, and interest override.
  - **`HoldConfirmButton`**: Deliberate `1.2s` press-and-hold confirmation (timer-driven, touch slide-off cancel, Space/Enter support) on irreversible actions (**Delete Debt** and **Overwrite Backup Import**).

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
- `npm run lint` — Run ESLint
- `npm run typecheck` — Run TypeScript type check (`tsc --noEmit`)
- `npm test` — Run Vitest unit tests for the financial calculation engine
- `npm run test:watch` — Run Vitest in watch mode
- `npm run db:push` — Push Drizzle schema changes to the database
- `npm run db:studio` — Open Drizzle Studio to inspect data

## Key Structure
```text
src/
├── app/                   # App Router pages (/, /debts, /debts/[id], /planner, /settings, /api/backup)
├── components/
│   ├── debtVisuals.ts     # Per-debt-type colors, gradients, and tints
│   ├── SegmentedControl.tsx
│   ├── CollapsiblePanel.tsx
│   ├── HoldConfirmButton.tsx
│   ├── ModalDialog.tsx / ActionMenu.tsx / ToastProvider.tsx
│   └── *Client.tsx        # Page views & modals
├── db/                    # Drizzle schema & SQLite/LibSQL client
└── lib/
    ├── actions/           # Server Actions for debts, payments, adjustments, settings, backup
    ├── data/              # Database query helpers
    ├── finance/           # Money formatting, calculation engine & Vitest tests
    └── i18n/              # English (en.ts) & Thai (th.ts) dictionaries
```

## Upgrading to Cloud Hosting Later
To share the app with family members on mobile:
1. Provision a hosted LibSQL / Turso database (or switch Drizzle to PostgreSQL/Supabase).
2. Set `DATABASE_URL` and `DATABASE_AUTH_TOKEN` in your deployment environment (e.g., Vercel).
3. Add authentication middleware (e.g., Auth.js or Clerk) to protect routes.
