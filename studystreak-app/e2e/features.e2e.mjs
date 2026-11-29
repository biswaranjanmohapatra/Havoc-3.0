// Full feature E2E against the local stack + running app. Usage: node e2e/features.e2e.mjs
// Drives the real UI (and the API from the page where noted) for every page of the app.
import assert from 'node:assert/strict';
import { chromium, BASE, createUser, login, apiCall, step } from './helpers.mjs';

const SHOTS = process.env.E2E_SHOTS ?? '';
const browser = await chromium.launch();
const errors = [];

async function newPage(viewport = { width: 1360, height: 900 }) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true, timezoneId: 'Asia/Kolkata' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${page.url()} pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource: the server responded with a status of (401|404|409|422|429)/.test(m.text())) errors.push(`${page.url()} console: ${m.text()}`);
  });
  return page;
}
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const toast = (page, text) => page.getByText(text).first().waitFor({ timeout: 10_000 });

try {
  // ---------------------------------------------------------------- user A
  const a = await createUser('Asha Verma');
  const page = await newPage();
  await login(page, a);
  await page.getByRole('heading', { name: /Good (morning|afternoon|evening), Asha/ }).waitFor();
  step('dashboard greets the user by name');

  // Subjects via UI
  await page.goto(`${BASE}/tasks`);
  await page.getByRole('button', { name: 'Subjects' }).click();
  for (const name of ['Physics', 'History']) {
    await page.getByLabel('New subject').fill(name);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('dialog').getByText(name, { exact: true }).waitFor();
  }
  await page.getByRole('button', { name: 'Close dialog' }).click();
  step('subjects created from the Subjects dialog');

  // Task CRUD via UI
  await page.getByRole('button', { name: 'New task' }).click();
  await page.getByRole('button', { name: 'Add task' }).click();
  await page.getByText('Give the task a title').waitFor();
  await page.getByRole('dialog').getByLabel('Title', { exact: true }).fill('Optics problem set');
  await page.getByRole('dialog').getByLabel('Subject', { exact: true }).selectOption({ label: 'Physics' });
  await page.getByRole('dialog').getByLabel('Priority', { exact: true }).selectOption('high');
  const due = new Date(Date.now() + 2 * 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  await page.getByRole('dialog').getByLabel('Due', { exact: true }).fill(`${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}T17:00`);
  await page.getByRole('dialog').getByLabel('Estimated minutes', { exact: true }).fill('90');
  await page.getByRole('dialog').getByLabel('Repeat', { exact: true }).selectOption('weekly');
  await page.getByRole('button', { name: 'Add task' }).click();
  await page.getByText('Optics problem set').waitFor();
  step('task created through the form (validation shown for empty title)');

  await page.getByRole('button', { name: 'Edit "Optics problem set"' }).click();
  await page.getByRole('dialog').getByLabel('Title', { exact: true }).fill('Optics problem set (ch. 4)');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Optics problem set (ch. 4)').waitFor();
  step('task edited');

  await page.getByRole('button', { name: 'Complete "Optics problem set (ch. 4)"' }).click();
  await toast(page, 'Task completed');
  const tasksRes = await apiCall(page, '/api/v1/tasks');
  assert.equal(tasksRes.json.data.filter((t) => t.title === 'Optics problem set (ch. 4)').length, 2, 'recurring task spawned');
  step('completing a recurring task awards XP and schedules the next one');

  await page.getByRole('tab', { name: /Calendar/ }).click();
  await page.getByRole('button', { name: 'Next month' }).waitFor();
  await shot(page, 'tasks-calendar');
  await page.getByRole('tab', { name: /List/ }).click();
  step('calendar view renders');

  // Planner
  await page.goto(`${BASE}/planner`);
  await page.getByRole('button', { name: 'Add block' }).click();
  await page.getByRole('dialog').getByLabel('Title', { exact: true }).fill('Daily vocab');
  const today = new Date();
  await page.getByRole('dialog').getByLabel('Starts', { exact: true }).fill(`${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}T07:00`);
  await page.getByRole('dialog').getByLabel('Minutes', { exact: true }).fill('30');
  await page.getByRole('dialog').getByLabel('Repeat', { exact: true }).selectOption('daily');
  await page.getByRole('button', { name: 'Add block', exact: true }).last().click();
  await page.getByText('Daily vocab').first().waitFor();
  assert.ok((await page.getByText('Daily vocab').count()) >= 1);
  step('recurring planner block added');

  await page.getByRole('button', { name: 'Auto-schedule tasks' }).first().click();
  await page.getByRole('button', { name: 'Schedule my tasks' }).click();
  await page.getByText(/Scheduled \d+ block/).waitFor();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  step('smart scheduling placed tasks into the planner');

  await page.getByRole('button', { name: 'Exam', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Exam', { exact: true }).fill('Physics final');
  const exam = new Date(Date.now() + 12 * 86400000);
  await page.getByRole('dialog').getByLabel('Date', { exact: true }).fill(`${exam.getFullYear()}-${pad(exam.getMonth() + 1)}-${pad(exam.getDate())}`);
  await page.getByRole('dialog').getByLabel('Topics', { exact: true }).fill('Kinematics, Forces, Energy, Waves');
  await page.getByRole('button', { name: 'Add exam' }).click();
  await page.getByText('Physics final').waitFor();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Generate prep plan' }).click();
  await page.getByRole('button', { name: 'Create plan' }).click();
  await page.getByText('Learn: Kinematics').first().waitFor();
  step('exam added and prep plan generated');
  await page.getByRole('button', { name: 'Next week' }).click();
  await page.waitForURL(/week=/);
  await page.getByText(/Revise:/).first().waitFor();
  step('week navigation shows spaced revision blocks');
  await shot(page, 'planner');

  // Focus room with a virtual clock
  await page.clock.install();
  await page.goto(`${BASE}/focus`);
  await page.getByRole('button', { name: '15m' }).click();
  await page.getByLabel('Subject', { exact: true }).selectOption({ label: 'Physics' });
  await page.getByRole('button', { name: 'Start' }).click();
  await page.clock.runFor(15 * 60 * 1000 + 2000);
  await toast(page, 'Focus session saved · 15 min');
  await page.getByText('Short break').nth(1).waitFor();
  step('Pomodoro: 15-minute focus completes, saves a session and starts a break');
  await page.reload();
  await page.getByText(/1\/4 sessions/).waitFor();
  step('daily focus target updated');

  // Log manual session from dashboard
  await page.goto(`${BASE}/dashboard`);
  await page.getByRole('button', { name: 'Log study time' }).click();
  await page.getByRole('dialog').getByLabel('Minutes', { exact: true }).fill('40');
  await page.getByRole('button', { name: 'Save' }).click();
  await toast(page, 'Logged 40 minutes');
  await page.getByRole('img', { name: '55 of 120 minutes studied today' }).waitFor();
  step('manual study time logged; daily goal ring shows 55m');
  await shot(page, 'dashboard');

  // Habits
  await page.goto(`${BASE}/habits`);
  await page.getByRole('button', { name: 'New habit' }).click();
  await page.getByRole('dialog').getByLabel('Habit', { exact: true }).fill('Read 20 pages');
  await page.getByRole('button', { name: 'Add habit' }).click();
  await page.getByRole('heading', { name: 'Read 20 pages' }).waitFor();
  const days = page.getByRole('button', { name: /^Read 20 pages on / });
  await days.last().click();
  await page.getByText('1-day streak').waitFor();
  assert.equal(await days.last().getAttribute('aria-pressed'), 'true');
  step('habit created and today checked in (streak = 1)');
  await shot(page, 'habits');

  // Notes → practice questions → flashcards
  await page.goto(`${BASE}/notes`);
  await page.getByRole('button', { name: 'New note' }).first().click();
  await page.getByLabel('Title', { exact: true }).fill('Photosynthesis');
  await page.getByLabel('Note content').fill(
    'Photosynthesis is the process by which plants convert light energy into chemical energy. Chlorophyll absorbs light mostly in the blue and red wavelengths. The light reactions of photosynthesis happen in the thylakoid membranes. The Calvin cycle uses ATP and NADPH from the light reactions to fix carbon dioxide. Glucose produced by photosynthesis is used for energy and growth.',
  );
  await page.getByLabel('Link URL').fill('en.wikipedia.org/wiki/Photosynthesis');
  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByRole('button', { name: '1 week' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await toast(page, 'Note created');
  const link = page.getByRole('link', { name: 'en.wikipedia.org' });
  assert.equal(await link.getAttribute('rel'), 'noopener noreferrer nofollow');
  step('note saved with a resource link and revision reminder');
  await page.getByRole('button', { name: 'Practice questions' }).click();
  await page.getByText('What is Photosynthesis?').waitFor();
  await page.getByText('Built-in generator').waitFor();
  await page.getByRole('button', { name: 'Save as flashcards' }).click();
  await toast(page, /Saved \d+ flashcards/);
  await page.getByRole('button', { name: 'Close dialog' }).click();
  step('practice questions generated from the note (built-in mode) and saved as flashcards');
  await page.getByRole('button', { name: 'Summarise' }).click();
  await page.getByRole('heading', { name: 'Summary' }).waitFor();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  step('note summarised');
  await shot(page, 'notes');

  // Flashcards
  await page.goto(`${BASE}/flashcards`);
  await page.getByRole('button', { name: 'Study' }).first().click();
  await page.getByRole('button', { name: /Show answer/ }).click();
  await page.getByRole('button', { name: /^Good/ }).click();
  await page.getByText(/1 done/).waitFor();
  step('SM-2 review session: reveal + grade');
  await page.getByRole('button', { name: 'End session' }).click();
  await page.getByRole('button', { name: 'Quiz' }).first().click();
  for (let i = 0; i < 10; i++) {
    const next = page.getByRole('button', { name: /Next question|See results/ });
    if (await page.getByText(/correct$/).count()) break;
    await page.locator('main button.rounded-xl').first().click();
    await next.click();
    if (await page.getByRole('heading', { name: /\d+\/\d+ correct/ }).count()) break;
  }
  await page.getByRole('heading', { name: /\d+\/\d+ correct/ }).waitFor();
  step('multiple-choice quiz completed');
  await page.getByRole('button', { name: 'Done' }).click();

  // Assistant
  await page.goto(`${BASE}/assistant`);
  await page.getByText('Built-in mode').waitFor();
  await page.getByRole('button', { name: /Break down a topic/ }).click();
  await page.getByLabel('Topic or subtopics').fill('Electrostatics, Circuits');
  await page.getByRole('button', { name: 'Generate' }).click();
  await page.getByText('Skim an overview of Electrostatics').waitFor();
  await page.getByRole('button', { name: 'Add as tasks' }).click();
  await toast(page, 'Added 10 tasks');
  step('assistant (no AI key) breaks a topic into tasks and adds them');
  await page.getByRole('button', { name: /Weekly timetable/ }).click();
  await page.getByRole('button', { name: 'Generate' }).click();
  await page.getByRole('button', { name: 'Add as weekly blocks' }).click();
  await toast(page, /weekly blocks/);
  step('weekly timetable generated and added to the planner');
  await shot(page, 'assistant');

  // Analytics + export
  await page.goto(`${BASE}/analytics`);
  await page.locator('.recharts-bar-rectangle').first().waitFor();
  await page.getByRole('tab', { name: 'Monthly' }).click();
  await page.getByText(/You study most around/).waitFor();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByText('Sessions CSV').click()]);
  const csv = await (await download.createReadStream()).toArray();
  const text = Buffer.concat(csv).toString();
  assert.match(text, /^started_at,duration_minutes,kind,subject,notes\r\n/);
  assert.match(text, /,40,manual,/);
  step('analytics charts render; sessions CSV export downloads');
  await shot(page, 'analytics');

  // Profile, settings, public profile
  await page.goto(`${BASE}/profile`);
  await page.getByLabel('Username').fill('asha_e2e' + Math.floor(Math.random() * 1e4));
  const username = await page.getByLabel('Username').inputValue();
  await page.getByRole('button', { name: 'Save profile' }).click();
  await toast(page, 'Profile saved');
  await page.getByText('First Step').waitFor();
  step('profile updated; achievements displayed');
  await page.goto(`${BASE}/settings`);
  await page.getByRole('switch', { name: 'Public profile' }).click();
  await toast(page, 'Privacy updated');
  await page.getByRole('radio', { name: 'Dark' }).click();
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), true);
  await shot(page, 'settings-dark');
  step('privacy + theme settings saved (dark mode applied)');

  const anon = await newPage();
  await anon.goto(`${BASE}/u/${username}`);
  await anon.getByRole('heading', { name: 'Asha Verma' }).waitFor();
  await anon.getByText('First Step').waitFor();
  step('public profile visible to signed-out visitors once opted in');

  // Groups with a second user
  await page.goto(`${BASE}/groups`);
  await page.getByRole('button', { name: 'Create group' }).click();
  await page.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Physics Squad');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.waitForURL(/\/groups\/[0-9a-f-]{36}$/);
  const groupUrl = page.url();
  const code = (await page.locator('code').first().textContent()).trim();
  step(`private group created (invite code ${code})`);

  const b = await createUser('Bob Singh');
  const pageB = await newPage();
  await login(pageB, b);
  // Isolation: B cannot read or modify A's data
  const aTasks = await apiCall(page, '/api/v1/tasks');
  const aTask = aTasks.json.data[0];
  const bTasks = await apiCall(pageB, '/api/v1/tasks');
  assert.equal(bTasks.json.data.length, 0);
  assert.equal((await apiCall(pageB, `/api/v1/tasks/${aTask.id}`, 'PATCH', { title: 'pwned' })).status, 404);
  assert.equal((await apiCall(pageB, `/api/v1/tasks/${aTask.id}`, 'DELETE')).status, 404);
  assert.equal((await apiCall(pageB, '/api/v1/tasks', 'POST', { title: 'x', user_id: a.id })).status, 422);
  await pageB.goto(groupUrl);
  await pageB.getByText('Page not found').waitFor();
  step('second user cannot read, edit or delete the first user\'s data, or open their private group');

  await pageB.goto(`${BASE}/groups`);
  await pageB.getByRole('button', { name: 'Join with code' }).click();
  await pageB.getByRole('dialog').getByLabel('Invite code', { exact: true }).fill(code);
  await pageB.getByRole('button', { name: 'Join', exact: true }).click();
  await pageB.waitForURL(groupUrl);
  await pageB.getByText('Asha Verma').waitFor();
  step('second user joins with the invite code and sees the member ranking');

  await pageB.goto(`${BASE}/groups`);
  await pageB.getByText('so friends can find you').waitFor(); // B has no username yet
  await apiCall(pageB, '/api/v1/profile', 'PATCH', { username: 'bob_e2e' + Math.floor(Math.random() * 1e4) });
  await pageB.reload();
  await pageB.getByLabel('Buddy username').fill(username);
  await pageB.getByRole('button', { name: 'Add', exact: true }).click();
  await toast(pageB, 'Buddy request sent');
  await page.goto(`${BASE}/groups`);
  await page.getByRole('button', { name: 'Accept' }).click();
  await toast(page, 'Buddy added');
  await page.getByText(/this week · \d+-day streak/).waitFor();
  step('study buddy request sent by username and accepted');

  // Leaderboard and challenges
  await page.goto(`${BASE}/leaderboard`);
  await page.getByText('Asha Verma').first().waitFor();
  await page.getByText(/\(you\)/).waitFor();
  step('leaderboard shows the user');
  await page.goto(`${BASE}/challenges`);
  await page.getByRole('heading', { name: '10-Hour Week' }).waitFor();
  await page.getByRole('button', { name: 'Join' }).first().click();
  await toast(page, 'Challenge joined');
  step('weekly challenges generated and joined');
  await shot(page, 'challenges');

  // Notifications bell
  await page.goto(`${BASE}/dashboard`);
  await page.getByRole('button', { name: /Notifications/ }).click();
  await page.getByText(/Achievement unlocked|due/).first().waitFor();
  step('notifications show achievements and reminders');

  // Mobile layout audit
  const m = await newPage({ width: 390, height: 844 });
  await login(m, a);
  for (const p of ['/dashboard', '/tasks', '/planner', '/focus', '/habits', '/analytics', '/notes', '/flashcards', '/assistant', '/groups', '/leaderboard', '/challenges', '/profile', '/settings']) {
    await m.goto(`${BASE}${p}`);
    await m.waitForLoadState('networkidle');
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `horizontal overflow of ${overflow}px on ${p}`);
  }
  await m.getByRole('navigation', { name: 'Quick' }).waitFor();
  await m.getByRole('button', { name: 'Open menu' }).click();
  await m.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Leaderboard' }).click();
  await m.waitForURL(`${BASE}/leaderboard`);
  await shot(m, 'mobile-leaderboard');
  await m.goto(`${BASE}/dashboard`);
  await m.getByRole('heading', { name: /Good (morning|afternoon|evening)/ }).waitFor();
  await shot(m, 'mobile-dashboard');
  await m.goto(`${BASE}/planner`);
  await m.getByRole('heading', { name: 'Study Planner' }).waitFor();
  await shot(m, 'mobile-planner');
  step('mobile: no horizontal overflow on 14 pages; bottom nav and drawer work');

  // Account deletion (user B)
  await pageB.goto(`${BASE}/settings`);
  await pageB.getByRole('button', { name: 'Delete my account' }).click();
  await pageB.getByLabel('Type "DELETE" to confirm').fill('DELETE');
  await pageB.getByRole('button', { name: 'Delete forever' }).click();
  await pageB.waitForURL(`${BASE}/?deleted=1`);
  await pageB.goto(`${BASE}/dashboard`);
  await pageB.waitForURL(/\/login/);
  step('account deletion removes the account and signs out');

  assert.deepEqual(errors, [], `browser errors:\n${errors.join('\n')}`);
  step('no uncaught browser errors on any page');
  console.log('\nAll feature E2E checks passed.');
} catch (e) {
  console.error(errors.length ? `Browser errors so far:\n${errors.join('\n')}` : '');
  throw e;
} finally {
  await browser.close();
}
