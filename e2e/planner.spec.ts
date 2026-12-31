import { test as base, expect, type Page, type CDPSession } from '@playwright/test';
import { readFile } from 'node:fs/promises';

/** Every test starts on an empty planner, offline from the outside world, and fails on any uncaught error. */
const test = base.extend<{ page: Page }>({
  page: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.route(u => u.hostname !== 'localhost', r => r.abort());
    await page.goto('/');
    await provide(page);
    expect(errors).toEqual([]);
  },
});
const dialog = (page: Page) => page.locator('#dlg');
const toast = (page: Page) => page.locator('#toast');
const view = (page: Page) => page.locator('#view');
const tab = (page: Page, name: string) => page.locator('#nav').getByRole('button', { name, exact: true }).click();
async function sample(page: Page) {
  await page.getByRole('button', { name: 'See a sample trip' }).click();
  await expect(page.locator('#head h1')).toHaveText('Bohol weekend');
}
const openDay = (page: Page, n: number) => page.locator('.dayrow').nth(n).click();
const stop = (page: Page, title: string) => page.locator('.stop', { hasText: title });

test('create a trip, reload, and it is still there', async ({ page }) => {
  await page.getByRole('button', { name: 'Start planning' }).click();
  await dialog(page).getByLabel('Trip name').fill('Camotes run');
  await dialog(page).getByRole('button', { name: 'Create trip' }).click();
  await expect(dialog(page).getByRole('alert')).toHaveText('Pick your dates on the calendar.');
  await dialog(page).getByRole('button', { name: 'Next month' }).click();
  await dialog(page).getByRole('button', { name: / 10$/ }).click();
  await dialog(page).getByRole('button', { name: / 12$/ }).click();
  await expect(dialog(page).locator('#range')).toContainText('3 days');
  await dialog(page).locator('#t-one').fill('Ana'); await dialog(page).locator('#t-one').press('Enter');
  await dialog(page).locator('#t-one').fill('Ben');
  await dialog(page).getByRole('button', { name: 'Create trip' }).click();
  await expect(page.locator('#head h1')).toHaveText('Camotes run');
  await expect(page.locator('.dayrow')).toHaveCount(3);
  await page.reload();
  await expect(page.locator('#head h1')).toHaveText('Camotes run');
  await tab(page, 'Group');
  await expect(view(page).locator('.people li')).toHaveCount(2);
});

test('add, edit, book, delete and undo an activity', async ({ page }) => {
  await sample(page); await openDay(page, 0);
  await page.locator('.addrow').click();
  const d = dialog(page);
  await d.getByRole('button', { name: 'Add activity' }).click();
  await expect(d.getByRole('alert')).toHaveText('Fill in "What are you doing?" to save.');
  await d.getByLabel('What are you doing?').fill('Coffee break');
  await expect(d.locator('#c-food')).toBeChecked();
  await d.locator('#s-start').fill('14:00'); await d.getByRole('button', { name: '1 h', exact: true }).click();
  await expect(d.locator('#s-end')).toHaveValue('15:00');
  await d.locator('#s-cost').fill('400'); await expect(d.locator('#s-each')).toHaveText('₱100 each for 4 people');
  await d.getByRole('button', { name: 'Add activity' }).click();
  await expect(stop(page, 'Coffee break')).toHaveClass(/open/);
  await stop(page, 'Coffee break').getByRole('button', { name: 'Mark booked' }).click();
  await expect(stop(page, 'Coffee break').getByRole('button', { name: 'Booked' })).toHaveAttribute('aria-pressed', 'true');
  await stop(page, 'Coffee break').getByRole('button', { name: 'Edit' }).click();
  await d.getByLabel('What are you doing?').fill('Tea break'); await d.getByRole('button', { name: 'Save changes' }).click();
  await stop(page, 'Tea break').getByRole('button', { name: 'Edit' }).click();
  await d.getByRole('button', { name: 'Delete activity' }).click();
  await expect(stop(page, 'Tea break')).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(stop(page, 'Tea break')).toHaveCount(1);
});

test('drag an activity to another time by mouse @desktop', async ({ page }) => {
  await sample(page); await tab(page, 'Calendar');
  const ev = page.locator('.ev', { hasText: 'Souvenirs' }), box = (await ev.boundingBox())!, col = (await page.locator('.col').nth(2).boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 12); await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 40, { steps: 4 }); await page.mouse.move(col.x + 30, box.y + 12 - 104, { steps: 6 }); await page.mouse.up();
  await expect(toast(page)).toContainText('1:00 PM'); await expect(dialog(page)).not.toHaveAttribute('open');
  await expect(page.locator('.col').nth(2).locator('.ev', { hasText: 'Souvenirs' })).toContainText('1:00 PM');
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.col').nth(1).locator('.ev', { hasText: 'Souvenirs' })).toContainText('3:00 PM');
});

const touch = (c: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
test('drag an activity after a short hold by touch @phone', async ({ page }) => {
  await sample(page); await tab(page, 'Calendar');
  const ev = page.locator('.ev', { hasText: 'Ferry to Tagbilaran' }); await ev.scrollIntoViewIfNeeded(); await page.waitForTimeout(700);
  const b = (await ev.boundingBox())!, c = await page.context().newCDPSession(page), x = b.x + 30, y = b.y + 20;
  await touch(c, 'touchStart', x, y); await page.waitForTimeout(450);
  for (let i = 1; i <= 6; i++) await touch(c, 'touchMove', x, y + i * 52 / 6);
  await touch(c, 'touchEnd');
  await expect(toast(page)).toContainText('9:00 AM'); await expect(dialog(page)).not.toHaveAttribute('open');
});
test('swipe between days, and drag the panel @phone', async ({ page }) => {
  await sample(page); await openDay(page, 0); await page.waitForTimeout(700);
  const c = await page.context().newCDPSession(page), h2 = page.locator('.dayhead h2'), first = await h2.textContent(), b = (await page.locator('.dayhead').boundingBox())!;
  await touch(c, 'touchStart', 330, b.y + 20); for (let i = 1; i <= 5; i++) await touch(c, 'touchMove', 330 - i * 45, b.y + 20); await touch(c, 'touchEnd');
  await expect(h2).not.toHaveText(first!);
  const sheet = page.locator('#sheet'), g = (await page.locator('#grab').boundingBox())!;
  await expect(sheet).toHaveAttribute('data-snap', 'half');
  await touch(c, 'touchStart', 200, g.y + 10); for (let i = 1; i <= 8; i++) { await touch(c, 'touchMove', 200, g.y + 10 - i * 40); await page.waitForTimeout(16); } await touch(c, 'touchEnd');
  await expect(sheet).toHaveAttribute('data-snap', 'full');
});
test('arrow keys move between days @desktop', async ({ page }) => {
  await sample(page); await page.locator('#head h1').click();
  await page.keyboard.press('ArrowRight'); await expect(page.locator('.dayhead')).toBeVisible();
  await page.keyboard.press('ArrowLeft'); await expect(page.locator('.dayrow')).toHaveCount(3);
});

test('describe a place, get an estimated pin, correct it with a tap', async ({ page }) => {
  await sample(page);
  await view(page).getByRole('button', { name: 'Add a location' }).click();
  const d = dialog(page);
  await d.getByLabel('What is it called?').fill('Tita house'); await d.locator('#l-place').pressSequentially('beside alona beach', { delay: 15 });
  await expect(d.locator('#placehint')).toContainText('Within'); await expect(d.locator('#l-lat')).toHaveValue(/^9\.5/);
  await d.getByRole('button', { name: 'Save location' }).click();
  const row = view(page).locator('.rows li', { hasText: 'Tita house' }); await expect(row).toContainText('Estimated');
  await row.getByRole('button').click(); await d.getByRole('button', { name: 'Edit' }).click();
  await page.waitForTimeout(600); const m = (await d.locator('#minimap').boundingBox())!;
  await page.mouse.click(m.x + m.width / 2 + 8, m.y + m.height / 2 + 8);
  await expect(d.locator('#placehint')).toHaveText('Tap the map to fine-tune the pin'); await expect(d.locator('#l-km')).toHaveValue('0');
  await d.getByRole('button', { name: 'Save changes' }).click();
  await expect(row).not.toContainText('Estimated');
});
test('a place outside the region is refused', async ({ page }) => {
  await sample(page); await view(page).getByRole('button', { name: 'Add a location' }).click();
  await dialog(page).locator('#l-place').fill('14.6, 121.0');
  await expect(dialog(page).locator('#placehint')).toHaveText('That spot is outside Cebu and Bohol.');
});

test('search stays, save one, vote, and add it to the plan', async ({ page }) => {
  await sample(page); await tab(page, 'Stays');
  const card = page.locator('.card').first(), name = (await card.locator('strong').textContent())!;
  await card.getByRole('button', { name: `Save ${name}` }).click(); await expect(toast(page)).toContainText(`Saved ${name}`);
  await page.locator('.kinds').getByRole('button', { name: /^Saved/ }).click();
  const saved = page.locator('.card', { hasText: name });
  await saved.getByRole('button', { name: 'Ana likes it' }).click(); await expect(saved).toContainText('1 of 4 like it');
  await saved.locator('.open').click(); await dialog(page).getByRole('button', { name: 'Add to plan' }).click();
  await expect(stop(page, `Check in: ${name}`)).toHaveClass(/open/);
});
test('change where and when to stay', async ({ page }) => {
  await sample(page); await tab(page, 'Stays'); await page.locator('.pill').click();
  const d = dialog(page); await d.locator('#w-place').fill('Moalboal'); await d.locator('#found button').first().click();
  for (let i = 0; i < 2; i++) await d.locator('.step').nth(1).getByRole('button', { name: 'More' }).click();
  await expect(d.locator('#size-2')).toBeChecked(); await d.getByRole('button', { name: 'Show places' }).click();
  await expect(page.locator('.pill')).toContainText('Moalboal'); await expect(page.locator('.pill')).toContainText('6 guests, 2 bedrooms');
});
test('add a place someone found, at its exact price', async ({ page }) => {
  await sample(page); await tab(page, 'Stays'); await view(page).getByRole('button', { name: 'Add your own' }).click();
  const d = dialog(page); await expect(d.locator('#y-usual')).toContainText('Left blank'); await d.locator('#y-name').fill('Blue studio'); await d.locator('#y-price').fill('1234'); await expect(d.locator('#y-usual')).toBeEmpty();
  await d.getByRole('button', { name: 'Save for the group' }).click();
  await expect(page.locator('.card', { hasText: 'Blue studio' })).toContainText('₱1,234 a night');
});

test('log an expense, settle up, and undo', async ({ page }) => {
  await sample(page); await tab(page, 'Budget');
  await view(page).getByRole('button', { name: 'Log expense' }).click(); const d = dialog(page);
  await d.locator('#e-amount').fill('1000'); await expect(d.locator('#e-each')).toHaveText('₱250 each');
  await d.locator('#e-title').fill('Banca hire'); await d.locator('label.who', { hasText: 'Dee' }).first().click(); await d.getByRole('button', { name: 'Log expense' }).click();
  await expect(view(page).locator('.rows li', { hasText: 'Banca hire' })).toContainText('Dee paid');
  await tab(page, 'Group'); const pays = view(page).locator('.settle strong', { hasText: / pays / }), n = await pays.count(); expect(n).toBeGreaterThan(0);
  await view(page).getByRole('button', { name: 'Paid', exact: true }).first().click(); await expect(view(page).locator('.settle strong', { hasText: / paid / })).toHaveCount(1); await expect(pays).toHaveCount(n - 1);
  await view(page).getByRole('button', { name: 'Undo' }).click(); await expect(pays).toHaveCount(n);
});
test('someone in the expenses cannot be removed; anyone else can', async ({ page }) => {
  await sample(page); await tab(page, 'Group'); const d = dialog(page), people = view(page).locator('.people li');
  await people.first().getByRole('button').click(); await d.getByRole('button', { name: 'Remove person' }).click();
  await expect(d.getByRole('alert')).toHaveText('Ana is part of logged expenses. Change those first.'); await d.getByRole('button', { name: 'Close' }).click(); await expect(d).toBeHidden();
  await view(page).getByRole('button', { name: 'Add person' }).click(); await d.locator('#p-name').fill('Eve'); await d.getByRole('button', { name: 'Add person' }).click(); await expect(people).toHaveCount(5);
  await people.last().getByRole('button').click(); await d.getByRole('button', { name: 'Remove person' }).click(); await expect(people).toHaveCount(4);
});

test('download a backup, delete the trip, restore it, export a calendar', async ({ page }) => {
  await sample(page); const d = dialog(page), settings = () => page.getByRole('button', { name: 'Trip settings' }).click();
  await settings(); let [file] = await Promise.all([page.waitForEvent('download'), d.getByRole('button', { name: 'Download a backup' }).click()]);
  expect(file.suggestedFilename()).toBe('bohol-weekend.json'); const path = await file.path(), data = JSON.parse(await readFile(path, 'utf8'));
  expect([data.app, data.version, data.stops.length]).toEqual(['group-trip-planner', 1, 9]);
  [file] = await Promise.all([page.waitForEvent('download'), d.getByRole('button', { name: 'Download for a calendar app' }).click()]);
  expect(await readFile(await file.path(), 'utf8')).toContain('SUMMARY:Ferry to Tagbilaran');
  await d.getByRole('button', { name: 'Delete this trip' }).click(); await d.getByRole('button', { name: 'Delete trip' }).click();
  await expect(page.getByRole('heading', { name: 'Where are we going?' })).toBeVisible();
  // Restoring replaces a trip, so start another one first.
  await page.getByRole('button', { name: 'See a sample trip' }).click(); await settings();
  await d.locator('#file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') }); await expect(d.getByRole('alert')).toContainText('not a trip backup');
  await d.locator('#file').setInputFiles({ name: 'ok.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...data, trip: { ...data.trip, name: 'Restored' } })) });
  await d.getByRole('button', { name: 'Restore', exact: true }).click(); await expect(page.locator('#head h1')).toHaveText('Restored');
});
test('moving the first day moves the activities with it', async ({ page }) => {
  await sample(page); const d = dialog(page); await page.getByRole('button', { name: 'Trip settings' }).click(); await d.getByRole('button', { name: 'Name, dates and budget' }).click();
  await d.getByRole('button', { name: 'Next month' }).click(); await d.getByRole('button', { name: / 5$/ }).click(); await d.getByRole('button', { name: / 7$/ }).click(); await d.getByRole('button', { name: 'Save trip' }).click();
  await expect(d).toBeHidden(); await expect(view(page).locator('.dayrows')).not.toContainText('is open'); await expect(view(page)).not.toContainText('outside the trip dates');
});
test('month view opens a day', async ({ page }) => {
  await sample(page); await tab(page, 'Calendar'); await view(page).getByRole('button', { name: 'Month' }).click();
  await view(page).locator('.mon button.in').first().click(); await expect(page.locator('.dayhead')).toBeVisible();
});
test('a refused save says so and keeps the form open', async ({ page }) => {
  await sample(page); await tab(page, 'Group'); await view(page).getByRole('button', { name: 'Add person' }).click();
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('QuotaExceededError'); }; });
  await dialog(page).locator('#p-name').fill('Eve'); await dialog(page).getByRole('button', { name: 'Add person' }).click();
  await expect(toast(page)).toContainText('That did not save'); await expect(dialog(page)).toBeVisible(); await expect(view(page).locator('.people li')).toHaveCount(4);
});
