// End-to-end auth test against the local stack (scripts/local-supabase). Usage: node e2e/auth.e2e.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://localhost:54324';
const email = `e2e+${Date.now()}@example.test`;
const password = 'StudyHard123';

async function latestLink(to, subjectRe) {
  for (let i = 0; i < 30; i++) {
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json();
    const msg = list.messages?.find((m) => subjectRe.test(m.Subject));
    if (msg) {
      const full = await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json();
      const href = full.HTML.match(/href="([^"]+)"/)[1].replace(/&amp;/g, '&');
      await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ IDs: [msg.ID] }) });
      return href;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email matching ${subjectRe} for ${to}`);
}

const step = (s) => console.log(`✓ ${s}`);
const browser = await chromium.launch();
const page = await browser.newPage();
try {
  await page.goto(`${BASE}/register`);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByText('Tell us your name').waitFor();
  step('registration validates empty form');

  await page.getByLabel('Your name').fill('E2E Student');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByRole('heading', { name: 'Check your inbox' }).waitFor();
  step('registration sends verification email');

  await page.goto(`${BASE}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByText('Please verify your email address first').waitFor();
  step('unverified account cannot log in');

  const verify = await latestLink(email, /confirm/i);
  await page.goto(verify);
  await page.waitForURL(`${BASE}/dashboard`);
  step('email verification link signs the user in and lands on /dashboard');

  await page.reload();
  assert.equal(new URL(page.url()).pathname, '/dashboard');
  step('session persists across reloads');

  await page.request.post(`${BASE}/auth/signout`, { headers: { origin: BASE } });
  await page.goto(`${BASE}/tasks`);
  await page.waitForURL(/\/login\?next=%2Ftasks/);
  step('signed out user is redirected from protected pages');

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('wrong-password1');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByText('Incorrect email or password.').waitFor();
  step('wrong password rejected with a generic message');

  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL(`${BASE}/tasks`);
  step('login returns to the requested page');

  await page.request.post(`${BASE}/auth/signout`, { headers: { origin: BASE } });
  await page.goto(`${BASE}/forgot-password`);
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await page.getByText('If an account exists').waitFor();
  const reset = await latestLink(email, /reset/i);
  await page.goto(reset);
  await page.waitForURL(`${BASE}/reset-password`);
  await page.getByLabel('New password', { exact: true }).fill('EvenHarder456');
  await page.getByLabel('Confirm new password').fill('EvenHarder456');
  await page.getByRole('button', { name: 'Update password' }).click();
  await page.waitForURL(/\/dashboard/);
  step('password reset flow works');

  await page.request.post(`${BASE}/auth/signout`, { headers: { origin: BASE } });
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('EvenHarder456');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL(`${BASE}/dashboard`);
  step('login with the new password works');

  const csrf = await page.request.post(`${BASE}/api/v1/tasks`, { headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, data: { title: 'x' } });
  assert.equal(csrf.status(), 403);
  step('cross-origin API write is blocked (CSRF)');

  console.log(`\nAll auth E2E checks passed for ${email}`);
} finally {
  await browser.close();
}
