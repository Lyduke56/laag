// The panel's width, and planning a day: dragging in the calendar, free time and warnings.
import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(u => u.hostname !== 'localhost', r => r.abort()); await page.goto('/');
  await page.getByRole('button', { name: 'See a sample trip' }).click(); await expect(page.locator('#head h1')).toHaveText('Bohol weekend');
});
const d = (p: Page) => p.locator('#dlg'), toast = (p: Page) => p.locator('#toast'), tab = (p: Page, name: string) => p.locator('#nav').getByRole('button', { name, exact: true }).click();
const ev = (p: Page, title: string) => p.locator('.ev', { hasText: title }), col = (p: Page, n: number) => p.locator('.col').nth(n), width = async (p: Page) => Math.round((await p.locator('#sheet').boundingBox())!.width);
async function drag(p: Page, from: [number, number], to: [number, number]) { await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(from[0], from[1] + 9); await p.mouse.move(...to, { steps: 8 }); await p.mouse.up(); }
/** Scrolls the hours so one of them is near the middle, and returns where it is on screen. */
async function hourAt(p: Page, n: number, h: number) { await p.locator('.grid').evaluate((g, top) => { g.scrollTop = top; }, (h - 6) * 52 - 150); const b = (await col(p, n).boundingBox())!; return [b.x + b.width / 2, b.y + (h - 6) * 52] as [number, number]; }

test('the panel resizes by dragging, per tab, and remembers @desktop', async ({ page }) => {
  const edge = page.getByRole('separator', { name: 'Panel width' }); expect(await width(page)).toBe(460);
  await drag(page, [463, 500], [700, 500]); expect(await width(page)).toBe(697); await expect(edge).toHaveAttribute('aria-valuenow', '697');
  await tab(page, 'Calendar'); expect(await width(page)).toBe(1160); await drag(page, [1163, 600], [600, 600]); expect(await width(page)).toBe(597);
  await page.reload(); await expect(page.locator('.dayrow').first()).toBeVisible(); expect(await width(page)).toBe(697);
  await drag(page, [700, 500], [50, 500]); expect(await width(page)).toBe(420); await drag(page, [423, 500], [1279, 500]); expect(await width(page)).toBe(1190);
  await edge.focus(); await page.keyboard.press('ArrowLeft'); expect(await width(page)).toBe(1166); await expect(page.locator('.dayrow').first()).toBeVisible();
  await edge.dblclick(); expect(await width(page)).toBe(460); await expect(page.locator('#nav .plus span')).toBeVisible();
});
test('phones have no edge to drag @phone', async ({ page }) => { await expect(page.locator('#edge')).toBeHidden(); });

test('pulling the bottom edge changes how long an activity takes @desktop', async ({ page }) => {
  await tab(page, 'Calendar'); const b = (await ev(page, 'Chocolate Hills').boundingBox())!;
  await drag(page, [b.x + 60, b.y + b.height - 4], [b.x + 60, b.y + b.height - 4 + 52]);
  await expect(toast(page)).toContainText('Chocolate Hills now ends at 11:00 AM'); await expect(ev(page, 'Chocolate Hills')).toContainText('8:00 to 11:00 AM'); await expect(d(page)).not.toHaveAttribute('open');
  await toast(page).getByRole('button', { name: 'Undo' }).click(); await expect(ev(page, 'Chocolate Hills')).toContainText('8:00 to 10:00 AM');
  // No shorter than a quarter of an hour, however far up it goes.
  await drag(page, [b.x + 60, b.y + b.height - 4], [b.x + 60, b.y - 60]); await expect(toast(page)).toContainText('now ends at 8:15 AM');
});
test('an activity without a time stays in sight, and gets one by dropping it on an hour @desktop', async ({ page }) => {
  await tab(page, 'Calendar'); const to = await hourAt(page, 1, 17); await expect(ev(page, 'Beach morning')).toBeInViewport(); const b = (await ev(page, 'Beach morning').boundingBox())!;
  await drag(page, [b.x + 30, b.y + 10], [to[0], to[1] + 2]); await expect(toast(page)).toContainText('Moved to Feb 6, 5:00 PM');
  await expect(col(page, 1).locator('.ev', { hasText: 'Beach morning' })).toContainText('5:00 PM'); await expect(page.locator('.any')).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Undo' }).click(); await expect(page.locator('.any .ev')).toHaveText(['Beach morning']);
});
test('holding an activity at the bottom scrolls to later hours @desktop', async ({ page }) => {
  await tab(page, 'Calendar'); const grid = page.locator('.grid'), b = (await ev(page, 'Chocolate Hills').boundingBox())!, g = (await grid.boundingBox())!, was = await grid.evaluate(e => e.scrollTop);
  await page.mouse.move(b.x + 40, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 40, g.y + g.height - 8, { steps: 6 });
  await expect.poll(() => grid.evaluate(e => e.scrollTop)).toBeGreaterThan(was + 100); await page.mouse.up();
  await expect(toast(page)).toContainText(/Moved to Feb 6, ([6-9]|1[01]):\d\d PM/);
});
test('the form offers the free time, keeps the length, and warns', async ({ page }) => {
  await page.locator('.dayrow').nth(1).click(); await page.getByRole('button', { name: 'Add to Saturday' }).click(); const start = d(page).locator('#s-start'), end = d(page).locator('#s-end'), note = d(page).locator('#s-when');
  const free = d(page).getByRole('group', { name: 'Free on Feb 6' }); await expect(free.getByRole('button')).toHaveText(['10:00 to 11:30 AM', '1:00 to 3:00 PM', '4:00 to 9:00 PM']);
  await free.getByRole('button').first().click(); await expect(start).toHaveValue('10:00'); await expect(end).toHaveValue('11:00'); await expect(note).toBeEmpty();
  await start.fill('11:00'); await expect(end).toHaveValue('12:00'); await expect(note).toHaveText('Overlaps Lunch by the Loboc River, 11:30 AM to 1:00 PM.');
  await start.fill('17:00'); await end.fill('06:00'); await expect(note).toContainText('ends the next day');
  await d(page).getByRole('button', { name: 'Any time' }).click(); await expect(start).toHaveValue(''); await d(page).getByRole('button', { name: '2 h', exact: true }).click(); await expect(start).toHaveValue('13:00');
});
test('a gap in the day can be filled, and too little travel time is pointed out', async ({ page }) => {
  await page.locator('.dayrow').nth(1).click(); await expect(page.locator('.gap em')).toHaveCount(0);
  await page.getByRole('button', { name: /^Add something from 10:00 AM/ }).click(); await expect(d(page).locator('#s-start')).toHaveValue('10:00'); await expect(d(page).locator('#s-end')).toHaveValue('11:00'); await d(page).getByRole('button', { name: 'Close' }).click(); await expect(d(page)).toBeHidden();
  await page.locator('.stop', { hasText: 'Chocolate Hills' }).locator('.row').click(); await page.locator('.stop.open').getByRole('button', { name: 'Edit' }).click(); await d(page).locator('#s-end').fill('11:15'); await d(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(page.locator('.gap em')).toHaveText(['May be too little time to get there']);
});
test('duplicating an activity opens a copy to change', async ({ page }) => {
  await page.locator('.dayrow').nth(1).click(); await page.locator('.stop', { hasText: 'Souvenirs' }).locator('.row').click(); await page.locator('.stop.open').getByRole('button', { name: 'Duplicate' }).click();
  await expect(d(page).locator('#s-title')).toHaveValue('Souvenirs'); await d(page).locator('.dates label').nth(2).click(); await d(page).getByRole('button', { name: 'Add activity' }).click();
  await expect(page.locator('.stop', { hasText: 'Souvenirs' })).toHaveCount(1); await expect(page.locator('.dayhead h2')).toHaveText('Sunday'); await page.locator('.strip button').nth(2).click(); await expect(page.locator('.stop', { hasText: 'Souvenirs' })).toHaveCount(1);
});
