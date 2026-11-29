import { test, expect } from '@playwright/test';
import path from 'node:path';

async function ready(page, url = '/') {
  await page.goto(url);
  await expect(page.locator('body')).toHaveClass(/is-ready/);
  await page.waitForFunction(() => window.__studio);
}
async function interceptWhatsApp(context) {
  const destinations = [];
  await context.route('https://wa.me/**', (route) => {
    destinations.push(route.request().url());
    return route.fulfill({ body: 'Intercepted locally. Nothing was sent.', contentType: 'text/plain' });
  });
  return destinations;
}
const waText = (url) => new URL(url).searchParams.get('text');
// Stand-in for the YouTube embed so the lounge TV is tested offline: it answers the iframe API handshake,
// reports playback and records the commands the page sends.
const FAKE_PLAYER = `<!doctype html><body style="margin:0;background:#123"><script>
  window.__cmds = [];
  const post = (o) => parent.postMessage(JSON.stringify(o), '*');
  addEventListener('message', (e) => {
    const d = JSON.parse(e.data);
    if (d.event === 'listening') { post({ event: 'onReady', info: null }); post({ event: 'infoDelivery', info: { playerState: 1 } }); }
    if (d.event === 'command') window.__cmds.push(d.func);
  });
</script></body>`;
test.beforeEach(async ({ context }) => {
  await context.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ body: FAKE_PLAYER, contentType: 'text/html' }));
  await context.route('https://i.ytimg.com/**', (route) => route.fulfill({ path: path.resolve('public/media/og.jpg'), contentType: 'image/jpeg' }));
});
test('tour renders without console errors, upgrades texture, and starts without a missing-film gap', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Fonts are not application code and may be blocked on an offline test host.
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ready(page);
  await expect(page.locator('#filmChapter')).toBeHidden();
  expect(await page.locator('#filmChapter').evaluate((el) => el.offsetHeight)).toBe(0);
  await expect(page.locator('.chapter--station')).toHaveCount(4);
  await expect(page.locator('body')).not.toHaveClass(/no-webgl/);
  await expect.poll(() => page.evaluate(() => window.__studio.quality)).toBe(testInfo.project.name === 'mobile' ? '4k' : '6k');
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
test('artist navigation follows all stations, FAQ expands, and logo returns to the hero', async ({ page }, testInfo) => {
  await ready(page);
  await page.getByRole('link', { name: 'Meet the artists' }).click();
  await expect.poll(() => page.evaluate(() => window.__studio.state.activeStation)).toBe(0);
  const navTops = await page.evaluate(() => [...document.querySelectorAll('.nav__links a')].map((a) => {
    const target = document.getElementById(a.hash.slice(1));
    return target ? Math.round(target.getBoundingClientRect().top + scrollY) : -1;
  }));
  for (let i = 1; i < navTops.length; i++) expect(navTops[i]).toBeGreaterThan(navTops[i - 1]);
  for (let i = 1; i < 4; i++) {
    await page.locator(`#station-${['kabro', 'toon', 'shakur'][i - 1]}`).getByRole('link', { name: 'Next station' }).click();
    await expect.poll(() => page.evaluate(() => window.__studio.state.activeStation)).toBe(i);
    if (i === 1) await expect(page.locator('.nav__links a[href="#artists"]')).toHaveAttribute('aria-current', 'location');
  }
  await page.locator('#station-braxy').getByRole('link', { name: 'Look around' }).click();
  await expect.poll(() => page.evaluate(() => window.__studio.state.mode)).toBe('explore');
  await page.locator('#faq').scrollIntoViewIfNeeded();
  await page.getByText('Does an enquiry confirm my appointment?', { exact: true }).click();
  await expect(page.locator('#faq details[open]')).toContainText('No.');
  await page.locator('.nav__logo').click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(2);
  await expect(page.locator('body')).not.toHaveClass(/past-journey/);
  if (testInfo.project.name === 'desktop') await expect(page.locator('#rail')).not.toBeVisible();
});
test('explore chips, unobstructed canvas drag, and hotspot artist selection work', async ({ page, context }, testInfo) => {
  const destinations = await interceptWhatsApp(context);
  await ready(page, '/#explore');
  await page.getByRole('button', { name: 'Shakur', exact: true }).click();
  await expect(page.locator('[data-hot="shakur"]')).toBeVisible();
  await page.waitForTimeout(1400);
  const beforeBooking = await page.evaluate(() => scrollY);
  const popup = page.waitForEvent('popup');
  await page.locator('[data-hot="shakur"]').click();
  await (await popup).close();
  expect(new URL(destinations[0]).pathname).toBe('/254113877883');
  expect(waText(destinations[0])).toContain("Hi Shakur! I came across your work on the Shakur Ink website and I'd love to get a tattoo done by you.");
  await expect(page.locator('#booking')).not.toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(beforeBooking);
  const width = page.viewportSize().width;
  const pos = { x: width * .8, y: 190 };
  expect(await page.evaluate((p) => document.elementFromPoint(p.x, p.y)?.id, pos)).toBe('studio');
  const before = await page.evaluate(() => window.__studio.state.drag.targetLon);
  if (testInfo.project.name === 'mobile') {
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pos] });
    for (let i = 1; i <= 8; i++) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pos.x - i * 10, y: pos.y }] });
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await touch.detach();
  } else {
    await page.mouse.move(pos.x, pos.y);
    await page.mouse.down();
    await page.mouse.move(pos.x - 75, pos.y, { steps: 8 });
    await page.mouse.up();
  }
  expect(await page.evaluate(() => window.__studio.state.drag.targetLon)).not.toBe(before);
});
test('general booking opens a one-tap artist picker that hands off a pre-written WhatsApp message', async ({ page, context }) => {
  const destinations = await interceptWhatsApp(context);
  await ready(page);
  await page.locator('.nav__book').click();
  const picker = page.getByRole('dialog', { name: 'Who should ink you?' });
  await expect(picker).toBeVisible();
  await expect(picker.locator('[data-picker="book"] a')).toHaveCount(4);
  await expect(picker.locator('input, select, textarea')).toHaveCount(0);
  await expect(picker).toContainText('Open Mon – Sat · 8:00 am – 6:00 pm');
  const popup = page.waitForEvent('popup');
  await picker.getByRole('link', { name: 'Message Braxy on WhatsApp' }).click();
  await (await popup).close();
  await expect.poll(() => destinations.length).toBe(1);
  expect(new URL(destinations[0]).pathname).toBe('/254718841618');
  expect(waText(destinations[0])).toMatch(/^Hi Braxy! I came across your work on the Shakur Ink website[\s\S]*what's the best next step\?$/);
  await expect(picker).not.toBeVisible();
  await expect(page.locator('.nav__book')).toBeFocused();
  await page.locator('.nav__book').click();
  await expect(picker).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(picker).not.toBeVisible();
  expect(destinations).toHaveLength(1);
});
test('an artist\'s Book button goes straight to their WhatsApp without a form', async ({ page, context }) => {
  const destinations = await interceptWhatsApp(context);
  await ready(page, '/#station-toon');
  const book = page.locator('#station-toon').getByRole('link', { name: 'Book with Toon' });
  await expect(book).toHaveAttribute('target', '_blank');
  const popup = page.waitForEvent('popup');
  await book.click();
  await (await popup).close();
  expect(new URL(destinations[0]).pathname).toBe('/254743380800');
  expect(waText(destinations[0])).toContain('Hi Toon!');
  await expect(page.locator('#booking')).not.toBeVisible();
});
test('portfolio tabs show each artist\'s artwork locally and link each image to its original post', async ({ page }) => {
  await ready(page, '/#portfolios');
  const tabs = page.getByRole('tablist', { name: 'Choose an artist' });
  await expect(tabs.getByRole('tab')).toHaveCount(4);
  await expect(page.locator('.work-panel:visible')).toHaveCount(1);
  await tabs.getByRole('tab', { name: /Shakur/ }).click();
  const shakur = page.getByRole('tabpanel', { name: /Shakur/ });
  await expect(shakur.locator('.portfolio-gallery img')).toHaveCount(6);
  await expect(shakur.locator('.portfolio-gallery img').first()).toHaveAttribute('src', '/media/work/thumbs/shakur-2026-11-07.jpg');
  // Every tile matches its image's own proportions, so no artwork is cropped away.
  await shakur.evaluate((el) => Promise.all([...el.querySelectorAll('.portfolio-gallery img')].map((img) => { img.loading = 'eager'; return img.decode().catch(() => {}); })));
  const crops = await shakur.locator('.portfolio-gallery img').evaluateAll((imgs) => imgs.map((img) => {
    const box = img.closest('.work__tile').getBoundingClientRect();
    return Math.abs(box.width / box.height - img.naturalWidth / img.naturalHeight) / (img.naturalWidth / img.naturalHeight);
  }));
  for (const crop of crops) expect(crop).toBeLessThan(0.02);
  await expect(shakur.locator('.portfolio-gallery a').first()).toHaveAttribute('href', 'https://www.instagram.com/shakur_ink/p/DfeKjt8o2rW/');
  await expect(page.locator('.work-panel:visible')).toHaveCount(1);
  await tabs.getByRole('tab', { name: /Shakur/ }).press('ArrowRight');
  await expect(tabs.getByRole('tab', { name: /Braxy/ })).toBeFocused();
  await expect(tabs.getByRole('tab', { name: /Braxy/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: /Braxy/ })).toBeVisible();
  await expect(page.locator('#portfolios iframe')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('a station work preview opens that artist\'s portfolio tab', async ({ page }) => {
  await ready(page, '/#station-toon');
  await page.locator('[data-work-link="toon"]').click();
  await expect(page.getByRole('tab', { name: /Toon/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: /Toon/ })).toBeInViewport();
  await expect(page).toHaveURL(/#work-toon$/);
});

test('portfolio lightbox previews artwork, steps between pieces, and hands the piece to the artist on WhatsApp', async ({ page, context }) => {
  const destinations = await interceptWhatsApp(context);
  await ready(page, '/#portfolios');
  await page.getByRole('tab', { name: /Shakur/ }).click();
  const shakur = page.getByRole('tabpanel', { name: /Shakur/ });
  await shakur.locator('.portfolio-gallery a').first().click();
  const lb = page.locator('#lightbox');
  await expect(lb).toBeVisible();
  await expect(lb.locator('#lightboxCount')).toHaveText('1 / 6');
  await expect(lb.locator('#lightboxImg')).toHaveAttribute('src', '/media/work/shakur-2026-11-07.jpg');
  await expect.poll(() => lb.locator('#lightboxImg').evaluate((img) => img.complete && img.naturalHeight > 1000)).toBe(true);
  expect(await lb.locator('#lightboxCount').evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(14);
  await expect(lb.locator('#lightboxIg')).toHaveAttribute('href', 'https://www.instagram.com/shakur_ink/p/DfeKjt8o2rW/');
  await lb.getByRole('button', { name: 'Next piece' }).click();
  await expect(lb.locator('#lightboxCount')).toHaveText('2 / 6');
  const popup = page.waitForEvent('popup');
  await lb.getByRole('link', { name: 'Book something similar with Shakur on WhatsApp' }).click();
  await (await popup).close();
  expect(new URL(destinations[0]).pathname).toBe('/254113877883');
  expect(waText(destinations[0])).toContain('https://www.instagram.com/shakur_ink/p/DPowq8njMcp/');
  await expect(lb).not.toBeVisible();
});

test('studio supply cabinet, category filters, and multi-item supply bag route straight to Shakur', async ({ page, context }) => {
  const destinations = await interceptWhatsApp(context);
  await ready(page, '/#store-stop');
  await expect.poll(() => page.evaluate(() => window.__studio.state.mode)).toBe('store');
  await page.locator('#store-stop').getByRole('link', { name: 'Browse supplies' }).click();
  await expect(page.locator('#storeTitle')).toBeInViewport();
  await page.locator('[data-store-filter="cartridges"]').click();
  await expect(page.locator('.product-card[data-product]:visible')).toHaveCount(1);
  const cartCard = page.locator('[data-product="membrane-cartridges"]');
  await cartCard.locator('[data-variant="1015RM"]').click();
  await cartCard.locator('[data-add-product]').click();
  await page.locator('[data-store-filter="all"]').click();
  await expect(page.locator('.product-card[data-product]:visible')).toHaveCount(6);
  await page.locator('[data-product="dynamic-tbk"] [data-add-product]').click();
  await expect(page.locator('#storeBar')).toBeVisible();
  await expect(page.locator('#storeBarCount')).toHaveText('2 items');
  await page.locator('#storeBar [data-open-store-bag]').click();
  const dlg = page.locator('#storeDialog');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('input[type="text"], input:not([type]), select')).toHaveCount(0);
  await expect(dlg.locator('.store-bag__row')).toHaveCount(2);
  await dlg.locator('label.pill').filter({ hasText: 'Delivery' }).click();
  await dlg.locator('[name="notes"]').fill('Also 1005RL');
  const send = dlg.getByRole('link', { name: 'Send list to Shakur on WhatsApp' });
  const popup = page.waitForEvent('popup');
  await send.click();
  await (await popup).close();
  await expect(dlg.locator('#storeSent')).toBeVisible();
  await expect.poll(() => destinations.length).toBe(1);
  const url = new URL(destinations[0]);
  expect(url.pathname).toBe('/254113877883');
  const text = url.searchParams.get('text');
  expect(text).toContain('1× EN05X / Pro Membrane — Tattoo Cartridge Needles (1015RM)');
  expect(text).toContain('Triple Black (TBK)');
  expect(text).toContain("I'd like it delivered within Nairobi.");
  expect(text).toContain('\nAlso 1005RL\n');
  await dlg.getByRole('button', { name: 'Close supply list' }).click();
  await expect(dlg).not.toBeVisible();
});
test('an empty supply list asks for a note instead of sending a blank enquiry', async ({ page, context }) => {
  const destinations = await interceptWhatsApp(context);
  await ready(page, '/#store');
  await page.locator('#storeOpenBag').click();
  const dlg = page.locator('#storeDialog');
  await dlg.getByRole('link', { name: 'Send list to Shakur on WhatsApp' }).click();
  await expect(dlg.locator('#storeError')).toHaveText('Add an item or tell Shakur what you’re looking for.');
  await expect(dlg.locator('[name="notes"]')).toBeFocused();
  expect(destinations).toHaveLength(0);
});

test('supply quantities keep keyboard focus through edits and removals', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await ready(page, '/#store');
  await page.locator('[data-add-product="dynamic-tbk"]').click();
  await page.locator('[data-add-product="membrane-cartridges"]').click();
  await page.locator('#storeBar button').click();
  const list = page.locator('#storeBagList');
  const increase = list.locator('[data-bag-qty="0"][data-delta="1"]');
  await increase.focus();
  await page.keyboard.press('Enter');
  await expect(increase).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(list.locator('.store-bag__qty').first()).toHaveText('3');
  expect(new URL(await page.locator('#storeSend').getAttribute('href')).searchParams.get('text')).toContain('3× Dynamic Color Co.');
  for (const button of await list.getByRole('button').all()) {
    const bounds = await button.boundingBox();
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.height).toBeGreaterThanOrEqual(44);
  }
  const decrease = list.locator('[data-bag-qty="0"][data-delta="-1"]');
  await decrease.focus();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter');
    await expect(decrease).toBeFocused();
  }
  await expect(list.locator('.store-bag__row')).toHaveCount(1);
  await expect(decrease).toHaveAccessibleName(/Remove Tattoo Cartridge Needles/);
  await page.keyboard.press('Enter');
  await expect(list.locator('.store-bag__empty')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close supply list' })).toBeFocused();
  expect(await page.locator('#storeDialog').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('scroll entrances settle without leaving transforms on cards and buttons', async ({ page }) => {
  await ready(page, '/#process');
  const card = page.locator('.process__steps li').first();
  await expect(card).toHaveCSS('opacity', '1');
  await expect.poll(() => card.evaluate(el => el.style.transform)).toBe('');
  const before = await card.boundingBox();
  await card.hover();
  await expect(card).toHaveCSS('transform', 'none');
  expect(Math.abs((await card.boundingBox()).y - before.y)).toBeLessThan(1);
  await page.locator('.cta').scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator('.cta__card').evaluate(el => el.style.transform)).toBe('');
  const book = page.locator('.cta .btn');
  await book.hover();
  await expect(book).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -2)');
});

test('switching back to Night during daylight loading clears the pending state', async ({ page }) => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/media/studio-360-light*', async route => {
    await pending;
    await route.continue();
  });
  try {
    await ready(page);
    const toggle = page.locator('#themeToggle');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-busy', 'true');
    await toggle.click();
    await expect(toggle).not.toHaveAttribute('aria-busy', 'true');
    release();
    await expect.poll(() => page.evaluate(() => window.__studio.state.lightReady)).toBe(true);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect.poll(() => page.evaluate(() => window.__studio.state.darkProgress)).toBe(0);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  } finally { release(); }
});

test('private suite draws the curtain on scroll, peeks, and routes a private request to the chosen artist', async ({ page, context }) => {
  const destinations = await interceptWhatsApp(context);
  await ready(page, '/#station-braxy');
  await expect.poll(() => page.evaluate(() => window.__studio.state.curtain)).toBe(0);
  await page.locator('#station-braxy').evaluate((el) => {
    const next = document.getElementById('private-stop');
    window.scrollTo({ top: next.getBoundingClientRect().top + scrollY + innerHeight * 0.05, behavior: 'instant' });
  });
  await expect.poll(() => page.evaluate(() => window.__studio.state.mode)).toBe('private');
  await expect.poll(() => page.evaluate(() => window.__studio.state.curtain)).toBeGreaterThan(0.99);
  await expect(page.locator('[data-rail-private]')).toHaveAttribute('aria-current', 'step');
  const peek = page.locator('#private-stop [data-curtain-peek]');
  await peek.click();
  await expect(peek).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(() => window.__studio.state.curtain)).toBeLessThan(0.01);
  await peek.click();
  await expect.poll(() => page.evaluate(() => window.__studio.state.curtain)).toBeGreaterThan(0.99);

  await page.locator('#private-stop').getByRole('link', { name: 'Request a private session' }).click();
  const picker = page.getByRole('dialog', { name: 'Request a private session' });
  await expect(picker).toBeVisible();
  await expect(picker.locator('[data-picker="private"] a')).toHaveCount(2);
  await expect(picker.locator('[data-picker="book"]')).toBeHidden();
  const popup = page.waitForEvent('popup');
  await picker.getByRole('link', { name: 'Message Braxy privately on WhatsApp' }).click();
  await (await popup).close();
  await expect.poll(() => destinations.length).toBe(1);
  expect(new URL(destinations[0]).pathname).toBe('/254718841618');
  expect(waText(destinations[0])).toContain("Hi Braxy! I'm interested in a private session at Shakur Ink.");
  await expect(picker).not.toBeVisible();

  await page.locator('#private-stop').evaluate(() => {
    const next = document.getElementById('store-stop');
    window.scrollTo({ top: next.getBoundingClientRect().top + scrollY + innerHeight * 0.05, behavior: 'instant' });
  });
  await expect.poll(() => page.evaluate(() => window.__studio.state.mode)).toBe('store');
  await expect.poll(() => page.evaluate(() => window.__studio.state.curtain)).toBeLessThan(0.01);
});

test('day and night toggle animates blinds and studio lighting, switches UI theme, and persists', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await ready(page, '/#station-kabro');
  const toggle = page.locator('#themeToggle');
  await expect(toggle).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => page.evaluate(() => window.__studio.state.darkProgress)).toBe(1);
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(() => window.__studio.state.lightReady)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__studio.state.darkProgress)).toBe(0);
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/is-ready/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect.poll(() => page.evaluate(() => window.__studio.state.darkProgress)).toBe(0);
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect.poll(() => page.evaluate(() => window.__studio.state.darkProgress)).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('daylight hero opens over the photo without changing the station treatment', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  const hero = page.locator('.hero');
  const logo = page.locator('.nav__logo');
  const links = page.locator('.nav__links');
  const gradientOpacity = () => hero.evaluate(el => getComputedStyle(el, '::before').opacity);
  const transparent = 'rgba(0, 0, 0, 0)';
  await expect.poll(gradientOpacity).toBe('0');
  await page.locator('#themeToggle').click();
  await expect.poll(gradientOpacity).toBe('1');
  await expect(hero.locator('.hero__copy')).toHaveCSS('background-color', transparent);
  await expect(logo).toHaveCSS('background-color', transparent);
  if (!isMobile) await expect(links).toHaveCSS('background-color', transparent);

  await hero.getByRole('link', { name: 'Meet the artists' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'station');
  await expect(hero).not.toBeInViewport();
  await expect(page.locator('#station-kabro .panel')).not.toHaveCSS('background-color', transparent);
  if (!isMobile) await expect(links).not.toHaveCSS('background-color', transparent);
  await logo.click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'hero');
  await expect(logo).toHaveCSS('background-color', transparent);
});

test.describe('phone controls', () => {
  test.skip(({ isMobile }) => !isMobile, 'Requires a touch viewport');
  test('Artists menu link focuses the first station without errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ready(page);
    await page.getByRole('button', { name: 'Menu' }).tap();
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Artists' }).tap();
    await expect.poll(() => page.evaluate(() => window.__studio.state.activeStation)).toBe(0);
    await expect(page.locator('#station-kabro')).toBeFocused();
    await expect(page.locator('.nav__links')).toBeHidden();
    expect(errors).toEqual([]);
  });
  for (const [width, height] of [[320, 568], [375, 667], [430, 932], [844, 390]]) {
    test(`hero actions and section menu fit at ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await ready(page);
      const menu = page.getByRole('button', { name: 'Menu' });
      const themeBtn = page.locator('#themeToggle');
      for (const control of [menu, themeBtn, page.locator('.nav__logo'), page.locator('.nav__book'), ...await page.locator('.hero__cta a').all()]) {
        await expect(control).toBeInViewport({ ratio: 1 });
        const box = await control.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
      }
      const links = page.getByRole('navigation', { name: 'Main' });
      await menu.tap();
      await expect(links.getByRole('link', { name: 'Visit' })).toHaveAttribute('href', '#location');
      await expect(links.getByRole('link', { name: 'FAQ' })).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
      await expect(menu).toBeFocused();
      await expect(links).toBeHidden();
      await menu.tap();
      await links.getByRole('link', { name: 'Portfolios' }).tap();
      await expect(links).toBeHidden();
      await expect(page.locator('#portfolioTitle')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('#portfolios')).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    });
  }
  test('station artwork opens in view, swipes independently, and the booking picker stays dismissible', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ready(page, '/#station-toon');
    await expect(page.locator('#station-toon .station__bio')).toBeInViewport();
    await page.locator('[data-work-link="toon"]').tap();
    const panel = page.getByRole('tabpanel', { name: /Toon/ });
    const gallery = panel.locator('.portfolio-gallery');
    await expect(gallery.locator('img').first()).toBeInViewport({ ratio: .5 });
    const scrollBefore = await page.evaluate(() => scrollY);
    const { x, y } = await gallery.boundingBox();
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + 250, y: y + 80 }] });
    for (let i = 1; i <= 8; i++) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 250 - i * 22, y: y + 80 }] });
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await touch.detach();
    await expect.poll(() => gallery.evaluate(el => el.scrollLeft)).toBeGreaterThan(100);
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
    await expect(panel.getByRole('link', { name: 'Book with Toon' })).toHaveAttribute('href', /^https:\/\/wa\.me\/254743380800\?text=/);
    await page.locator('.nav__book').tap();
    const close = page.getByRole('button', { name: 'Close', exact: true });
    await expect(close).toBeFocused();
    await expect(page.locator('#booking [data-picker="book"] a').last()).toBeInViewport({ ratio: 1 });
    await expect(close).toBeInViewport({ ratio: 1 });
    await close.tap();
    await expect(page.locator('#booking')).toBeHidden();
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
  });
});
test('Skip link moves keyboard focus to the first artist station', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  const skipLink = page.getByRole('link', { name: 'Skip to artists' });
  await skipLink.focus();
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#station-kabro')).toBeFocused();
});
test('artwork shows a blurred preview and loader until each image arrives, then fades it in', async ({ page }) => {
  let held = [];
  const release = (match) => {
    const go = held.filter(([url]) => match(url));
    held = held.filter((entry) => !go.includes(entry));
    go.forEach(([, resolve]) => resolve());
  };
  await page.route('**/media/work/**', (route) => new Promise((resolve) => {
    held.push([route.request().url(), () => resolve(route.continue())]);
  }));
  await ready(page, '/#portfolios');
  await page.getByRole('tab', { name: /Shakur/ }).click();
  const tile = page.locator('#work-shakur .work__tile').first();
  await expect.poll(() => held.some(([url]) => url.includes('shakur-2026-11-07'))).toBe(true);
  await expect(tile).not.toHaveClass(/is-loaded/);
  expect(await tile.locator('img').evaluate((img) => getComputedStyle(img).opacity)).toBe('0');
  expect(await tile.evaluate((el) => getComputedStyle(el, '::before').backgroundImage)).toContain('data:image/webp');
  // Release whichever size the browser chose for this tile (thumb, or full on dense screens).
  release((url) => url.includes('shakur-2026-11-07.jpg'));
  await expect(tile).toHaveClass(/is-loaded/);
  await expect(tile.locator('img')).toHaveCSS('opacity', '1');

  await tile.locator('a').click();
  await expect(page.locator('#lightbox')).toBeVisible();
  await expect.poll(() => held.some(([url]) => url.endsWith('/media/work/shakur-2026-11-07.jpg'))
    || page.locator('#lightboxFrame').getAttribute('data-state').then((state) => state === 'full')).toBe(true);
  release((url) => url.endsWith('/media/work/shakur-2026-11-07.jpg'));
  await expect(page.locator('#lightboxFrame')).toHaveAttribute('data-state', 'full');
  await page.getByRole('button', { name: 'Next piece' }).click();
  const frame = page.locator('#lightboxFrame');
  await expect(frame).toHaveAttribute('data-state', 'loading');
  await expect(frame).toHaveAttribute('aria-busy', 'true');
  await expect(frame.locator('.lightbox__loader')).toHaveCSS('opacity', '1');
  release((url) => url.endsWith('/thumbs/shakur-2025-10-10.jpg'));
  await expect(frame).toHaveAttribute('data-state', 'preview');
  await expect(page.locator('#lightboxImg')).toHaveAttribute('src', '/media/work/thumbs/shakur-2025-10-10.jpg');
  release((url) => url.endsWith('/media/work/shakur-2025-10-10.jpg'));
  await expect(frame).toHaveAttribute('data-state', 'full');
  await expect(frame).not.toHaveAttribute('aria-busy');
  await expect(page.locator('#lightboxImg')).toHaveAttribute('src', '/media/work/shakur-2025-10-10.jpg');
  await expect(frame.locator('.lightbox__loader')).toHaveCSS('opacity', '0');
  release(() => true);
  await page.unroute('**/media/work/**');
});
test('a missing artwork image fails gracefully in the grid and lightbox', async ({ page }) => {
  await page.route(/\/media\/work\/(thumbs\/)?shakur-2025-10-10\.jpg$/, (route) => route.fulfill({ status: 404, body: '' }));
  await ready(page, '/#portfolios');
  await page.getByRole('tab', { name: /Shakur/ }).click();
  const tile = page.locator('#work-shakur .work__tile').nth(1);
  await tile.locator('img').evaluate((img) => { img.loading = 'eager'; });
  await expect(tile).toHaveClass(/is-failed/);
  await page.locator('#work-shakur .work__tile a').first().click();
  await page.getByRole('button', { name: 'Next piece' }).click();
  await expect(page.locator('#lightboxFrame')).toHaveAttribute('data-state', 'failed');
  await expect(page.locator('.lightbox__failed')).toBeVisible();
  await page.getByRole('button', { name: 'Next piece' }).click();
  await expect(page.locator('#lightboxFrame')).toHaveAttribute('data-state', /preview|full/);
  await expect(page.locator('.lightbox__failed')).toBeHidden();
});
test('texture failure preserves content and booking instead of stranding the loader', async ({ page }) => {
  await page.route('**/media/studio-360-2k.jpg', (r) => r.abort());
  await ready(page);
  await expect(page.locator('body')).toHaveClass(/no-webgl/);
  await expect(page.locator('#loader')).not.toBeVisible();
  await page.locator('.nav__book').click();
  await expect(page.locator('#booking')).toBeVisible();
});
test('loader covers first paint and never strands visitors if the app script fails', async ({ page }) => {
  await page.clock.install();
  await page.route('**/src/main.js', (r) => r.abort());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#loader')).toBeVisible();
  await page.clock.fastForward(15000);
  await expect(page.locator('#loader')).not.toBeVisible();
  await expect(page.locator('.hero__title')).toBeVisible();
});
test('the lounge TV loads lazily, plays muted from a random point, unmutes on request and is freed after the tour', async ({ page }) => {
  await ready(page);
  await expect(page.locator('.tv-screen__video')).toHaveCount(0);
  await expect(page.locator('#store-stop a[href="#tv-stop"]')).toHaveText('On the screen →');
  await page.locator('#store-stop a[href="#tv-stop"]').evaluate((link) => link.click());
  await expect.poll(() => page.evaluate(() => window.__studio.state.mode)).toBe('tv');
  const frame = page.locator('.tv-screen__video');
  await expect(frame).toHaveCount(1);
  const src = new URL(await frame.getAttribute('src'));
  expect(['l5yRDHIAoCw', '2RDZSP1V07k', '8SkI5HocUUg']).toContain(src.pathname.split('/').pop());
  expect(src.searchParams.get('mute')).toBe('1');
  expect(src.searchParams.get('autoplay')).toBe('1');
  expect(Number(src.searchParams.get('start'))).toBeGreaterThanOrEqual(90);
  await expect(page.locator('#tvScreen')).toHaveClass(/is-on/);
  await expect(page.locator('#tvScreen')).toHaveClass(/is-playing/);
  await expect(page.locator('#tvCredit')).toHaveAttribute('href', new RegExp(`^https://www\\.youtube\\.com/watch\\?v=${src.pathname.split('/').pop()}&t=\\d+s$`));
  const soundButton = page.getByRole('button', { name: 'Tap for sound' });
  await soundButton.click();
  await expect(page.locator('[data-tv-sound]')).toHaveAttribute('aria-pressed', 'true');
  const player = page.frameLocator('.tv-screen__video');
  await expect.poll(() => player.locator('body').evaluate(() => window.__cmds)).toEqual(expect.arrayContaining(['unMute', 'playVideo']));
  await page.locator('#tv-stop').evaluate(() => {
    const next = document.getElementById('explore');
    window.scrollTo({ top: next.getBoundingClientRect().top + scrollY + innerHeight * 0.4, behavior: 'instant' });
  });
  await expect.poll(() => page.evaluate(() => window.__studio.state.mode)).toBe('explore');
  await expect.poll(() => page.evaluate(() => window.__studio.state.cam.lon)).toBeGreaterThan(80);
  expect(await page.evaluate(() => window.__studio.state.cam.lon)).toBeLessThan(115);
  await expect(page.getByRole('button', { name: 'TV', exact: true })).toBeVisible();
  await page.locator('#portfolios').scrollIntoViewIfNeeded();
  await expect(page.locator('.tv-screen__video')).toHaveCount(0);
  await expect(page.locator('[data-tv-sound]')).toHaveAttribute('aria-pressed', 'false');
});
test('scrolling from supplies to the TV turns the short way across the panorama seam', async ({ page }) => {
  await ready(page, '/#store-stop');
  const [from, to] = await page.evaluate(() => [
    document.querySelector('#store-stop').getBoundingClientRect().top + scrollY + innerHeight * .6,
    document.querySelector('#tv-stop').getBoundingClientRect().top + scrollY + innerHeight * .4,
  ]);
  const wrap = (d) => ((d % 360) + 540) % 360 - 180;
  const lons = [];
  for (let i = 0; i <= 30; i++) {
    await page.evaluate((y) => scrollTo(0, y), from + (to - from) * i / 30);
    await page.waitForTimeout(50);
    lons.push(await page.evaluate(() => window.__studio.state.cam.lon));
  }
  await expect.poll(() => page.evaluate(() => window.__studio.state.mode)).toBe('tv');
  await page.waitForTimeout(1500);
  lons.push(await page.evaluate(() => window.__studio.state.cam.lon));
  const travel = lons.slice(1).reduce((sum, lon, i) => sum + Math.abs(wrap(lon - lons[i])), 0);
  expect(travel).toBeLessThan(120);
  expect(Math.abs(wrap(lons.at(-1) - lons[0]))).toBeGreaterThan(40);
});
test('the lounge TV keeps the clip thumbnail and a YouTube link when the player is blocked or motion is reduced', async ({ page, context }) => {
  await context.unroute('https://www.youtube-nocookie.com/**');
  await context.route('https://www.youtube-nocookie.com/**', (route) => route.abort());
  await ready(page, '/#tv-stop');
  await expect(page.locator('#tvScreen')).toHaveClass(/has-poster/);
  await expect(page.locator('#tvScreen')).toHaveClass(/is-on/);
  await expect(page.locator('#tvScreen')).not.toHaveClass(/is-playing/);
  await expect(page.locator('[data-tv-sound]')).toBeHidden();
  await expect(page.locator('#tvCredit')).toHaveAttribute('href', /^https:\/\/www\.youtube\.com\/watch\?v=/);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/is-ready/);
  await expect(page.locator('#tvScreen')).toHaveClass(/has-poster/);
  await page.waitForTimeout(500);
  await expect(page.locator('.tv-screen__video')).toHaveCount(0);
});
test('context loss hides the 3D controls and restoration recovers the panorama', async ({ page }) => {
  await ready(page, '/#explore');
  await page.evaluate(() => window.__studio.loseContext());
  await expect(page.locator('body')).toHaveClass(/no-webgl/);
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.__studio.restoreContext());
  await expect(page.locator('body')).not.toHaveClass(/no-webgl/);
});
test('Visit leads to the studio address, pinned map and directions even if the map is blocked', async ({ page, isMobile }) => {
  const pin = '-1.2840726758751126,36.82512036765532';
  await page.route('https://www.google.com/maps?**', route => route.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(isMobile ? { width: 320, height: 844 } : { width: 821, height: 900 });
  await ready(page);
  await expect(page.locator('.nav__book')).toBeInViewport({ ratio: 1 });
  if (isMobile) await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Visit', exact: true }).click();
  const location = page.getByRole('region', { name: 'Commonwealth House' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(isMobile ? 320 : 821);
  await expect(location.getByRole('heading')).toBeInViewport();
  await expect(location.locator('address')).toContainText('Moi Avenue, Nairobi');
  await expect(location.locator('address')).toContainText('4th floor, Room 403');
  const map = new URL(await location.locator('iframe').getAttribute('src'));
  expect(map.searchParams.get('q')).toBe(pin);
  const link = location.getByRole('link', { name: 'Get directions' });
  await expect(link).toBeInViewport();
  const directions = new URL(await link.getAttribute('href'));
  expect(directions.pathname).toBe('/maps/dir/');
  expect(directions.searchParams.get('destination')).toBe(pin);
  await expect(page.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', 'https://maps.app.goo.gl/ArrUwUw9RJwJAqWaA');
});
test('no-JavaScript pages retain artists, booking destinations, FAQs and styling', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL);
  await expect(page.locator('.chapter--station')).toHaveCount(4);
  await expect(page.locator('#station-kabro .panel')).toBeVisible();
  await expect(page.locator('.loader')).not.toBeVisible();
  await expect(page.locator('.nav__book')).toHaveAttribute('href', /^(#contact|https:\/\/wa\.me\/\d+)$/);
  await expect(page.locator('#location address')).toContainText('4th floor, Room 403');
  await expect(page.locator('#location .btn')).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/dir\//);
  await page.getByText('Can I walk in?', { exact: true }).click();
  await expect(page.locator('#faq details[open]')).toContainText('Monday to Saturday');
  await expect(page.locator('#station-toon').getByRole('link', { name: 'Book with Toon' })).toHaveAttribute('href', /^https:\/\/wa\.me\/254743380800\?text=/);
  await context.close();
});
test('reduced motion skips film, dust animation and smooth scrolling', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  await expect(page.locator('#filmChapter')).toBeHidden();
  await expect(page.locator('.grain')).not.toBeVisible();
  await page.getByRole('link', { name: 'Meet the artists' }).click();
  await expect.poll(() => page.evaluate(() => window.__studio.state.activeStation)).toBe(0);
  await page.goto('/#portfolios');
  await page.getByRole('tab', { name: /Shakur/ }).click();
  const tiles = page.locator('#work-shakur .work__tile');
  for (const tile of await tiles.all()) {
    await expect(tile).toHaveCSS('opacity', '1');
    await expect(tile).toHaveCSS('animation-delay', '0s');
  }
});
test('optional media uses the correct viewport film, scrubs, and enables opt-in audio', async ({ page }, testInfo) => {
  const films = [];
  await page.route('**/media/film*.mp4', (route) => {
    films.push(new URL(route.request().url()).pathname);
    return route.fulfill({ path: path.resolve('tests/.media/film.mp4'), contentType: 'video/mp4' });
  });
  await page.route('**/media/ambience.mp3', (route) => route.fulfill({
    path: path.resolve('tests/.media/ambience.mp3'), contentType: 'audio/mpeg',
  }));
  await ready(page);
  await expect(page.locator('#filmChapter')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.__studio.state.filmReady)).toBe(true);
  await expect(page.locator('#filmChapter')).toBeVisible();
  const expected = testInfo.project.name === 'mobile' ? '/media/film-mobile.mp4' : '/media/film.mp4';
  expect(films.length).toBeGreaterThan(0);
  expect(films.every((url) => url === expected)).toBe(true);
  await page.evaluate(() => {
    const el = document.getElementById('filmChapter');
    const top = el.getBoundingClientRect().top + scrollY;
    scrollTo(0, top + (el.offsetHeight - innerHeight) * .5);
  });
  await expect.poll(() => page.evaluate(() => window.__studio.state.filmOpacity)).toBe(1);
  await expect.poll(() => page.locator('#film').evaluate((el) => el.currentTime)).toBeGreaterThan(.5);
  const sound = page.locator('#soundToggle');
  await expect(sound).toBeVisible();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#studioStatus')).not.toBeVisible();
});
