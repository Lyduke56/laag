// A trip with a place of its own: the map goes there, other landmarks stay out of the way, and Stays shows it.
import { test, expect, type Page } from '@playwright/test';

const CONDO = { lat: 10.2905, lng: 123.964 }, NAME = 'Saekyung 956 Condominium';
const condo = { trip: { name: 'Condo weekend', start: '2027-01-06', end: '2027-01-08', budget: 0, place: '', lat: null, lng: null, sample: false }, people: ['Ana', 'Ben'].map((name, i) => ({ id: `p${i}`, name })), stops: [], expenses: [], stays: [], spots: [{ id: 's1', name: NAME, place: 'Lapu-Lapu City', ...CONDO, km: 0, url: '', notes: '' }] };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
async function open(page: Page, state: object, tiles = false) {
  await page.route(u => u.hostname !== 'localhost', r => tiles && r.request().url().includes('tile.openstreetmap') ? r.fulfill({ contentType: 'image/png', body: PIXEL, headers: { 'access-control-allow-origin': '*' } }) : r.abort());
  await page.goto('/'); await page.evaluate(s => localStorage.setItem('group-trip-planner', JSON.stringify(s)), state); await page.reload(); await expect(page.locator('#head h1')).toBeVisible();
}
const mine = (page: Page) => page.locator('.landmark.ours', { hasText: NAME }), others = (page: Page) => page.locator('.landmark:not(.ours)'), toggle = (page: Page) => page.getByRole('switch'), tab = (page: Page, name: string) => page.locator('#nav').getByRole('button', { name, exact: true }).click();
/** Whether the condo is in the middle of the map that the panel leaves free. */
const centred = (page: Page) => page.evaluate(() => {
  const m = document.querySelector('.landmark.ours')!.getBoundingClientRect(), s = document.querySelector('#sheet')!.getBoundingClientRect(), wide = innerWidth >= 760;
  const x = m.left + m.width / 2, y = m.bottom, [cx, cy] = wide ? [(s.right + innerWidth) / 2, innerHeight / 2] : [innerWidth / 2, s.top / 2]; return Math.abs(x - cx) < 60 && Math.abs(y - cy) < 60;
});

test('the map opens on the place the trip is about, close enough for streets', async ({ page }) => {
  await open(page, condo, true); await expect(mine(page)).toBeVisible(); await expect.poll(() => centred(page)).toBe(true);
  // The drawn islands give way to the streets under them.
  await expect(page.locator('#map')).toHaveClass(/streets/); await expect(page.locator('#map .leaflet-overlay-pane canvas')).toHaveCSS('opacity', '0');
});
test('without a connection the islands stay drawn up close', async ({ page }) => {
  await open(page, condo); await expect(mine(page)).toBeVisible(); await expect.poll(() => centred(page)).toBe(true); await page.waitForTimeout(600);
  await expect(page.locator('#map')).not.toHaveClass(/streets/); await expect(page.locator('#map .leaflet-overlay-pane canvas')).toHaveCSS('opacity', '1');
});
test('other landmarks are hidden until asked for, and the choice is remembered', async ({ page }) => {
  // Two places far apart, so the map shows enough for landmarks to be in view.
  await open(page, { ...condo, spots: [...condo.spots, { ...condo.spots[0], id: 's2', name: 'Moalboal house', lat: 9.95, lng: 123.4 }] });
  await expect(mine(page)).toBeVisible(); await expect(toggle(page)).toHaveAttribute('aria-checked', 'false'); await expect(toggle(page)).toHaveAccessibleName('Show other landmarks'); await expect(others(page)).toHaveCount(0);
  await toggle(page).click(); await expect(toggle(page)).toHaveAttribute('aria-checked', 'true'); await expect(others(page).first()).toBeVisible();
  await page.reload(); await expect(others(page).first()).toBeVisible(); await toggle(page).click(); await expect(others(page)).toHaveCount(0);
});
test('a trip without a place still shows landmarks', async ({ page }) => {
  await open(page, { ...condo, spots: [] }); await expect(toggle(page)).toHaveAttribute('aria-checked', 'true'); await expect(toggle(page)).toHaveAccessibleName('Show landmarks'); await expect(others(page).first()).toBeVisible();
});

test('Stays shows the location they added, and puts it in the plan with a cost', async ({ page }) => {
  await open(page, condo); await tab(page, 'Stays'); const stay = page.locator('.stay'), d = page.locator('#dlg');
  await expect(stay).toContainText(NAME); await expect(stay).toContainText('2 nights, 2 people'); await expect(stay).toContainText('No cost yet'); await expect(page.locator('#view')).not.toContainText(/airbnb|booking\.com/i);
  await stay.getByRole('button', { name: 'Add cost and check-in' }).click(); await expect(d.locator('#dlgtitle')).toHaveText('Add a place to stay'); await expect(d.locator('#s-start')).toHaveValue('14:00');
  await d.locator('#s-cost').fill('6000'); await d.getByRole('button', { name: 'Add to plan' }).click();
  await expect(stay).toHaveCount(1); await expect(stay).toContainText('2:00 PM'); await expect(stay).toContainText('₱3,000');
  await stay.getByRole('button', { name: 'Mark booked' }).click(); await expect(stay.getByRole('button', { name: 'Booked' })).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Plan'); await page.locator('.dayrow').first().click(); await expect(page.locator('.stop', { hasText: `Check in: ${NAME}` })).toBeVisible();
});
test('choose where to stay with one tap; places saved earlier are kept', async ({ page }) => {
  await open(page, { ...condo, spots: [{ ...condo.spots[0], name: 'Near the bridge' }], stays: [{ id: 'y1', ref: '', name: 'Blue studio', url: '', price: 1200, place: 'Mactan', lat: 10.29, lng: 123.99, km: 0, kind: 'house', votes: ['p0'] }] });
  await tab(page, 'Stays'); const view = page.locator('#view'), toast = page.locator('#toast');
  await expect(view.getByRole('heading', { name: 'Where are you staying?' })).toBeVisible(); await expect(view).toContainText('₱1,200 a night');
  await view.getByRole('button', { name: 'Stay at Blue studio' }).click(); await expect(page.locator('.stay')).toContainText('₱2,400'); await toast.getByRole('button', { name: 'Undo' }).click(); await expect(page.locator('.stay')).toHaveCount(0);
  await view.getByRole('button', { name: 'Stay at Near the bridge' }).click(); await expect(page.locator('.stay')).toContainText('Near the bridge');
  await view.getByRole('button', { name: 'Remove Blue studio' }).click(); await expect(view).not.toContainText('Blue studio');
});
test('an empty trip offers to add a place to stay', async ({ page }) => {
  await open(page, { ...condo, spots: [] }); await tab(page, 'Stays'); await expect(page.locator('#view')).toContainText('No place to stay yet');
  await page.locator('.addrow').click(); await page.locator('#s-title').fill('Villa Rosa'); await page.locator('#dlg').getByRole('button', { name: 'Add to plan' }).click(); await expect(page.locator('.stay')).toContainText('Villa Rosa');
});
test('a long reminder wraps instead of running under the map @desktop', async ({ page }) => {
  await open(page, { ...condo, stops: [{ id: 'a', title: 'Samgyupsal dinner with everybody at the place near the bridge', cat: 'food', date: '2027-01-06', start: '', end: '', place: '', lat: null, lng: null, km: 0, cost: 0, booked: false, notes: '' }] });
  const chip = page.locator('.todo button', { hasText: 'Samgyupsal' }), b = (await chip.boundingBox())!, s = (await page.locator('#sheet').boundingBox())!; expect(b.x + b.width).toBeLessThanOrEqual(s.x + s.width - 30);
});
