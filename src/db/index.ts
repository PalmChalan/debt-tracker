import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

function resolveDatabaseUrl(): string {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }
  const dataDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, "family-debt.db");
  // libsql expects forward slashes in file: URLs on Windows
  const normalized = dbPath.replace(/\\/g, "/");
  return `file:${normalized}`;
}

const globalForDb = globalThis as unknown as {
  __debtTrackerClient?: Client;
  __debtTrackerInitPromise?: Promise<void>;
};

export function getLibsqlClient(): Client {
  if (!globalForDb.__debtTrackerClient) {
    const url = resolveDatabaseUrl();
    globalForDb.__debtTrackerClient = createClient({
      url,
      authToken: process.env.DATABASE_AUTH_TOKEN,
    });
  }
  return globalForDb.__debtTrackerClient;
}

export const db = drizzle(getLibsqlClient(), { schema });

async function runSchemaInit(client: Client): Promise<void> {
  await client.execute("PRAGMA foreign_keys = ON;");

  await client.execute(`
    CREATE TABLE IF NOT EXISTS family_members (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT 'emerald',
      created_at INTEGER NOT NULL
    );
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS debts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'other',
      debt_type TEXT NOT NULL DEFAULT 'reducing_balance',
      owner_id TEXT REFERENCES family_members(id) ON DELETE SET NULL,
      lender TEXT,
      original_balance INTEGER NOT NULL,
      current_balance INTEGER NOT NULL,
      annual_interest_rate REAL NOT NULL DEFAULT 0,
      minimum_payment_type TEXT NOT NULL DEFAULT 'fixed',
      minimum_payment_amount INTEGER NOT NULL,
      minimum_payment_percent REAL,
      total_installments INTEGER,
      due_day INTEGER,
      start_date TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      paid_off_at INTEGER,
      notes TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      debt_id TEXT NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
      payment_kind TEXT NOT NULL DEFAULT 'regular',
      payment_date TEXT NOT NULL,
      billing_month TEXT NOT NULL,
      total_paid INTEGER NOT NULL,
      interest_portion INTEGER NOT NULL,
      principal_portion INTEGER NOT NULL,
      extra_principal INTEGER NOT NULL DEFAULT 0,
      balance_after INTEGER NOT NULL,
      note TEXT,
      created_at INTEGER NOT NULL
    );
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS balance_adjustments (
      id TEXT PRIMARY KEY,
      debt_id TEXT NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
      adjustment_date TEXT NOT NULL,
      delta_amount INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS app_settings (
      id INTEGER PRIMARY KEY,
      language TEXT NOT NULL DEFAULT 'en',
      currency_code TEXT NOT NULL DEFAULT 'THB',
      theme TEXT NOT NULL DEFAULT 'light'
    );
  `);

  // Seed singleton app_settings if missing
  const settingsRows = await client.execute(
    "SELECT id FROM app_settings WHERE id = 1;"
  );
  if (settingsRows.rows.length === 0) {
    await client.execute({
      sql: "INSERT INTO app_settings (id, language, currency_code, theme) VALUES (1, 'en', 'THB', 'light');",
      args: [],
    });
  }

  // Seed starter family members only if table is completely empty
  const memberRows = await client.execute(
    "SELECT COUNT(*) as count FROM family_members;"
  );
  const memberCount = Number(memberRows.rows[0]?.count ?? 0);
  if (memberCount === 0) {
    const now = Date.now();
    const defaults = [
      { id: "member-me", name: "Me", color: "emerald" },
      { id: "member-mom", name: "Mom", color: "amber" },
      { id: "member-dad", name: "Dad", color: "sky" },
      { id: "member-shared", name: "Shared", color: "violet" },
    ];
    for (const m of defaults) {
      await client.execute({
        sql: "INSERT INTO family_members (id, name, color, created_at) VALUES (?, ?, ?, ?);",
        args: [m.id, m.name, m.color, now],
      });
    }
  }
}

export async function ensureDbReady(): Promise<void> {
  if (!globalForDb.__debtTrackerInitPromise) {
    globalForDb.__debtTrackerInitPromise = runSchemaInit(getLibsqlClient()).catch(
      (err) => {
        globalForDb.__debtTrackerInitPromise = undefined;
        throw err;
      }
    );
  }
  await globalForDb.__debtTrackerInitPromise;
}
