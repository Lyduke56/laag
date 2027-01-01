// Two people sharing a trip, each in their own browser. Supabase is played by the real migration on a real Postgres.
// Live updates come over a socket that this does not play, so the friend's page is told to look again instead.
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openDb } from '../test/support/db';

// One database for the file, so its tests take turns.
test.describe.configure({ mode: 'default' });
let db: Awaited<ReturnType<typeof openDb>>;
test.beforeAll(async () => { db = await openDb(); });
test.afterAll(async () => { await db.pg.close(); });

const PASSWORD = 'susi sa balay';
const jwt = (id: string) => ['{"alg":"HS256","typ":"JWT"}', JSON.stringify({ sub: id, role: 'authenticated', exp: 4e9 }), 'x'].map(s => Buffer.from(s).toString('base64url')).join('.');
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*' };
/** Someone with their own browser. `offline` cuts them off from the database. */
async function visitor(browser: Browser, use: object, path = '/', offline = false) {
  const context = await browser.newContext(use), page = await context.newPage(), line = { offline }, errors: string[] = []; page.on('pageerror', e => errors.push(String(e)));
  await page.routeWebSocket(/\/realtime\/v1\//, () => {});
  await page.route(u => u.hostname !== 'localhost', r => r.abort());
  await page.route('**/auth/v1/token**', async r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (line.offline) return r.abort();
    if (r.request().postDataJSON().password !== PASSWORD) return r.fulfill({ status: 400, headers: cors, json: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' } });
    const id = db.friend; await r.fulfill({ headers: cors, json: { access_token: jwt(id), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4e9, user: { id, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2027-01-01T00:00:00Z' } } });
  });
  await page.route('**/rest/v1/rpc/*', async r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (line.offline) return r.abort();
    const token = r.request().headers().authorization.split('.')[1], user = JSON.parse(Buffer.from(token, 'base64url').toString()).sub as string;
    try { await r.fulfill({ headers: cors, json: await db.backend(user).call(new URL(r.request().url()).pathname.split('/').pop()!, r.request().postDataJSON()) ?? null }); }
    catch (e) { await r.fulfill({ status: 400, headers: cors, json: { code: (e as Error).name === 'TripGone' ? 'LG404' : (e as { code: string }).code, message: String(e) } }); }
  });
  await page.goto(path);
  return { page, line, errors, close: () => context.close() };
}
const dialog = (p: Page) => p.locator('#dlg'), tab = (p: Page, name: string) => p.locator('#nav').getByRole('button', { name, exact: true }).click();
const people = (p: Page) => p.locator('#view .people li'), lookAgain = (p: Page) => p.evaluate(() => dispatchEvent(new Event('online')));
const settings = (p: Page) => p.getByRole('button', { name: 'Trip settings' }).click();
/** Types the group password wherever it is asked for. */
async function unlock(p: Page, password = PASSWORD) { await p.getByLabel('Group password').fill(password); await p.getByRole('button', { name: 'Continue' }).click(); }
async function share(p: Page) {
  await p.getByRole('button', { name: 'See a sample trip' }).click(); await tab(p, 'Group');
  const invite = p.locator('#view').getByRole('button', { name: 'Invite', exact: true });
  test.skip(!await invite.count(), 'This build has no Supabase keys'); await invite.click();
  await dialog(p).getByRole('button', { name: 'Create invite link' }).click(); await unlock(p);
  const url = await dialog(p).getByLabel('Invite link').inputValue(); await dialog(p).getByRole('button', { name: 'Close' }).click(); await expect(dialog(p)).toBeHidden(); return new URL(url);
}
async function addPerson(p: Page, name: string) { await p.locator('#view').getByRole('button', { name: 'Add person' }).click(); await dialog(p).locator('#p-name').fill(name); await dialog(p).getByRole('button', { name: 'Add person' }).click(); }

test('invite a friend, edit together, and reload', async ({ browser, contextOptions, viewport, userAgent, isMobile, hasTouch }) => {
  const use = { ...contextOptions, viewport, userAgent, isMobile, hasTouch, baseURL: test.info().project.use.baseURL };
  const a = await visitor(browser, use), link = await share(a.page); expect(link.hash).toMatch(/^#join=[0-9a-f]{32}$/);
  const b = await visitor(browser, use, link.pathname + link.hash); await expect(b.page.locator('#head')).toContainText('invited'); await expect(b.page.locator('body')).not.toContainText('Bohol weekend');
  await unlock(b.page, 'hula lang'); await expect(b.page.locator('#err')).toHaveText('That is not the group password.'); await unlock(b.page); await expect(b.page.locator('#head h1')).toHaveText('Bohol weekend'); await tab(b.page, 'Group');
  await addPerson(b.page, 'Eve'); await expect(people(b.page)).toHaveCount(5);
  await lookAgain(a.page); await expect(people(a.page)).toHaveCount(5); await expect(people(a.page).last()).toContainText('Eve');
  await a.page.reload(); await expect(a.page.locator('#head h1')).toHaveText('Bohol weekend'); await tab(a.page, 'Group'); await expect(people(a.page)).toHaveCount(5);
  expect([...a.errors, ...b.errors]).toEqual([]); await a.close(); await b.close();
});
test('without a signal the last copy still opens, and a change says it did not save', async ({ browser, contextOptions, viewport, userAgent, isMobile, hasTouch }) => {
  const use = { ...contextOptions, viewport, userAgent, isMobile, hasTouch, baseURL: test.info().project.use.baseURL };
  const a = await visitor(browser, use), link = await share(a.page); a.line.offline = true; await a.page.reload();
  await expect(a.page.locator('#head h1')).toHaveText('Bohol weekend'); await expect(a.page.locator('#toast')).toContainText('last copy you saw');
  await tab(a.page, 'Group'); await addPerson(a.page, 'Eve'); await expect(a.page.locator('#toast')).toContainText('That did not save'); await expect(people(a.page)).toHaveCount(4);
  const b = await visitor(browser, use, link.pathname + link.hash, true);
  await unlock(b.page); await expect(b.page.locator('#err')).toContainText('could not be checked'); b.line.offline = false; await unlock(b.page); await expect(b.page.locator('#head h1')).toHaveText('Bohol weekend');
  // Signed in, but with no copy kept and no signal.
  b.line.offline = true; await b.page.evaluate(() => localStorage.removeItem('laag-shared-trip')); await b.page.reload();
  await expect(b.page.locator('#head')).toContainText('did not open'); b.line.offline = false; await b.page.getByRole('button', { name: 'Try again' }).click(); await expect(b.page.locator('#head h1')).toHaveText('Bohol weekend');
  await a.close(); await b.close();
});
test('a friend can switch trips and leave; a trip deleted in the database closes for everyone', async ({ browser, contextOptions, viewport, userAgent, isMobile, hasTouch }) => {
  const use = { ...contextOptions, viewport, userAgent, isMobile, hasTouch, baseURL: test.info().project.use.baseURL };
  const a = await visitor(browser, use), link = await share(a.page);
  // The friend already has a trip of their own, then opens the link in the same tab.
  const b = await visitor(browser, use); await b.page.getByRole('button', { name: 'See a sample trip' }).click(); await settings(b.page); await dialog(b.page).getByRole('button', { name: 'Name, dates and budget' }).click();
  await dialog(b.page).getByLabel('Trip name').fill('My own'); await dialog(b.page).getByRole('button', { name: 'Save trip' }).click(); await expect(b.page.locator('#head h1')).toHaveText('My own');
  await b.page.evaluate(h => { location.hash = h; }, link.hash); await unlock(b.page); await expect(b.page.locator('#head h1')).toHaveText('Bohol weekend');
  await settings(b.page); await dialog(b.page).getByRole('button', { name: 'Open My own' }).click(); await expect(b.page.locator('#head h1')).toHaveText('My own'); expect(new URL(b.page.url()).hash).toBe('');
  await settings(b.page); await dialog(b.page).getByRole('button', { name: 'Open Bohol weekend' }).click(); await expect(b.page.locator('#head h1')).toHaveText('Bohol weekend');
  await settings(b.page); await dialog(b.page).getByRole('button', { name: 'Leave this trip' }).click(); await dialog(b.page).getByRole('button', { name: 'Leave trip' }).click(); await expect(b.page.locator('#head h1')).toHaveText('My own');
  await b.page.evaluate(h => { location.hash = h; }, link.hash); await expect(b.page.locator('#head h1')).toHaveText('Bohol weekend');
  await settings(a.page); await expect(dialog(a.page).getByRole('button', { name: 'Leave this trip' })).toBeVisible(); await expect(dialog(a.page).getByRole('button', { name: 'Delete this trip' })).toHaveCount(0);
  await db.pg.query('delete from public.trips where token = $1', [link.hash.slice(6)]);
  await lookAgain(b.page); await expect(b.page.locator('#toast')).toContainText('was deleted'); await expect(b.page.locator('#head h1')).toHaveText('My own');
  expect([...a.errors, ...b.errors]).toEqual([]); await a.close(); await b.close();
});
