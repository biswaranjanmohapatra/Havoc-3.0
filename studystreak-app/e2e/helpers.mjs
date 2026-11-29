// Shared E2E helpers. Local stack only: uses the local service key to create pre-verified users.
import { createRequire } from 'node:module';
import fs from 'node:fs';

export const { chromium } = createRequire(import.meta.url)('playwright');
export const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const keys = JSON.parse(fs.readFileSync(new URL('../scripts/local-supabase/.local-keys.json', import.meta.url), 'utf8'));

export async function createUser(name = 'Test Student') {
  const email = `e2e+${Date.now()}${Math.floor(Math.random() * 1e4)}@example.test`;
  const password = 'StudyHard123';
  const res = await fetch('http://localhost:54321/auth/v1/admin/users', {
    method: 'POST',
    headers: { apikey: keys.serviceKey, authorization: `Bearer ${keys.serviceKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { display_name: name, timezone: 'Asia/Kolkata' } }),
  });
  if (!res.ok) throw new Error(`createUser failed: ${res.status} ${await res.text()}`);
  return { email, password, id: (await res.json()).id };
}

export async function login(page, { email, password }) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL(`${BASE}/dashboard`);
}

/** Calls our own API from the page context (same-origin, with the session cookie). */
export async function apiCall(page, path, method = 'GET', body) {
  return page.evaluate(
    async ([p, m, b]) => {
      const r = await fetch(p, { method: m, headers: b ? { 'content-type': 'application/json' } : {}, body: b ? JSON.stringify(b) : undefined });
      return { status: r.status, json: await r.json().catch(() => null) };
    },
    [path, method, body],
  );
}

export const step = (s) => console.log(`✓ ${s}`);
