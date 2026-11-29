import { test, expect } from '@playwright/test';
import path from 'node:path';

async function ready(page, url = '/') {
  await page.goto(url);
  await expect(page.locator('body')).toHaveClass(/is-ready/);
  await page.waitForFunction(() => window.__studio);
}
async function fillBooking(page) {
  await page.locator('#booking [name="name"]').fill('Wanjiru Test');
  await page.locator('#booking [name="idea"]').fill('A cat & a moon #1');
  await page.locator('#booking [name="placement"]').fill('Forearm');
  await page.locator('#booking [name="adult"]').check();
}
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
  for (let i = 1; i < 4; i++) {
    await page.locator(`#station-${['kabro', 'toon', 'shakur'][i - 1]}`).getByRole('link', { name: 'Next station' }).click();
    await expect.poll(() => page.evaluate(() => window.__studio.state.activeStation)).toBe(i);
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
test('explore chips, unobstructed canvas drag, and hotspot artist selection work', async ({ page }, testInfo) => {
  await ready(page, '/#explore');
  await page.getByRole('button', { name: 'Shakur', exact: true }).click();
  await expect(page.locator('[data-hot="shakur"]')).toBeVisible();
  await page.waitForTimeout(1400);
  const beforeBooking = await page.evaluate(() => scrollY);
  await page.locator('[data-hot="shakur"]').click();
  await expect(page.locator('#booking')).toBeVisible();
  await expect(page.locator('#booking [name="artist"][value="shakur"]')).toBeChecked();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('#booking')).not.toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(beforeBooking);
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
test('general booking validates fields and requires an explicit recipient without a studio inbox', async ({ page }) => {
  await ready(page);
  await page.locator('.nav__book').click();
  await page.getByRole('button', { name: 'Continue on WhatsApp' }).click();
  await expect(page.locator('#booking [name="name"]')).toBeFocused();
  await page.locator('#booking [name="name"]').fill('Test');
  await page.getByRole('button', { name: 'Continue on WhatsApp' }).click();
  await expect(page.locator('#booking [name="idea"]')).toBeFocused();
  await fillBooking(page);
  await page.locator('#booking [name="date"]').fill('2000-01-01');
  await page.getByRole('button', { name: 'Continue on WhatsApp' }).click();
  await expect(page.locator('#booking [name="date"]')).toBeFocused();
  const today = await page.evaluate(() => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  });
  await expect(page.locator('#booking [name="date"]')).toHaveAttribute('min', today);
  await page.locator('#booking [name="date"]').fill(today);
  await page.getByRole('button', { name: 'Continue on WhatsApp' }).click();
  await expect(page.locator('#bookingError')).toContainText('Choose an artist');
  await expect(page.locator('#booking [name="artist"]:checked')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#booking')).not.toBeVisible();
  await expect(page.locator('.nav__book')).toBeFocused();
});
test('changing artist sends the enquiry and recovery link to the newly selected recipient', async ({ page, context }) => {
  const destinations = [];
  await context.route('https://wa.me/**', (route) => {
    destinations.push(route.request().url());
    return route.fulfill({ body: 'Intercepted locally. Nothing was sent.', contentType: 'text/plain' });
  });
  await ready(page, '/#station-toon');
  await page.locator('#station-toon').getByRole('link', { name: 'Book with Toon' }).click();
  await expect(page.locator('#booking [name="artist"][value="toon"]')).toBeChecked();
  await page.locator('#booking label.pill').filter({ hasText: 'Braxy' }).click();
  await fillBooking(page);
  await page.getByRole('button', { name: 'Continue on WhatsApp' }).click();
  await expect(page.locator('#bookingDone')).toBeVisible();
  const url = new URL(await page.locator('#waLink').getAttribute('href'));
  expect(url.pathname).toBe('/254718841618');
  expect(url.searchParams.get('text')).toContain('Artist: Braxy');
  expect(url.searchParams.get('text')).toContain('Idea: A cat & a moon #1');
  await expect.poll(() => destinations.length).toBe(1);
  expect(destinations[0]).toBe(url.href);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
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
  await expect(shakur.locator('.portfolio-gallery img').first()).toHaveAttribute('src', '/media/work/shakur-2026-11-07.jpg');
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

test('portfolio lightbox previews artwork, steps between pieces, and hands off to booking', async ({ page }) => {
  await ready(page, '/#portfolios');
  await page.getByRole('tab', { name: /Shakur/ }).click();
  const shakur = page.getByRole('tabpanel', { name: /Shakur/ });
  await shakur.locator('.portfolio-gallery a').first().click();
  const lb = page.locator('#lightbox');
  await expect(lb).toBeVisible();
  await expect(lb.locator('#lightboxCount')).toHaveText('1 / 6');
  await expect(lb.locator('#lightboxIg')).toHaveAttribute('href', 'https://www.instagram.com/shakur_ink/p/DfeKjt8o2rW/');
  await lb.getByRole('button', { name: 'Next piece' }).click();
  await expect(lb.locator('#lightboxCount')).toHaveText('2 / 6');
  await lb.getByRole('button', { name: 'Book with Shakur' }).click();
  await expect(lb).not.toBeVisible();
  await expect(page.locator('#booking')).toBeVisible();
  await expect(page.locator('#booking [name="artist"][value="shakur"]')).toBeChecked();
  await expect(page.locator('#bookingRecipient')).toContainText('Shakur');
});

test('studio supply cabinet, category filters, and multi-item supply bag route straight to Shakur', async ({ page, context }) => {
  const destinations = [];
  await context.route('https://wa.me/**', (route) => {
    destinations.push(route.request().url());
    return route.fulfill({ body: 'Intercepted locally. Nothing was sent.', contentType: 'text/plain' });
  });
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
  await dlg.locator('[name="name"]').fill('Amina Test');
  await dlg.locator('label.pill').filter({ hasText: 'Nairobi delivery' }).click();
  await dlg.getByRole('button', { name: 'Send supply list on WhatsApp' }).click();
  await expect(page.locator('#storeDone')).toBeVisible();
  const url = new URL(await page.locator('#storeWaLink').getAttribute('href'));
  expect(url.pathname).toBe('/254113877883');
  expect(url.searchParams.get('text')).toContain('1015RM');
  expect(url.searchParams.get('text')).toContain('Triple Black (TBK)');
  expect(url.searchParams.get('text')).toContain('Nairobi delivery');
  await expect.poll(() => destinations.length).toBe(1);
  expect(destinations[0]).toBe(url.href);
  await dlg.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dlg).not.toBeVisible();
});

test('private suite draws the curtain on scroll, peeks, and routes a private request to the chosen artist', async ({ page, context }) => {
  const destinations = [];
  await context.route('https://wa.me/**', (route) => {
    destinations.push(route.request().url());
    return route.fulfill({ body: 'Intercepted locally. Nothing was sent.', contentType: 'text/plain' });
  });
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
  const dlg = page.locator('#privateDialog');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('[name="artist"][value="shakur"]')).toBeChecked();
  await dlg.locator('label.pill').filter({ hasText: 'Braxy' }).click();
  await expect(dlg.locator('#privateRecipient')).toContainText('Braxy');
  await dlg.getByRole('button', { name: 'Continue privately on WhatsApp' }).click();
  await expect(dlg.locator('#privateError')).toHaveText('Please enter your name.');
  await dlg.locator('[name="name"]').fill('Amina Test');
  await dlg.locator('label.need-chip').filter({ hasText: 'Quiet hours' }).click();
  await dlg.locator('[name="notes"]').fill('Ribs & hip, small piece');
  await dlg.locator('[name="adult"]').check();
  await dlg.getByRole('button', { name: 'Continue privately on WhatsApp' }).click();
  await expect(page.locator('#privateDone')).toBeVisible();
  const url = new URL(await page.locator('#privateWaLink').getAttribute('href'));
  expect(url.pathname).toBe('/254718841618');
  const text = url.searchParams.get('text');
  expect(text).toContain("Hi Braxy! I'd like to ask about a private session");
  expect(text).toContain('Privacy needs: Quiet hours');
  expect(text).toContain('Notes: Ribs & hip, small piece');
  await expect.poll(() => destinations.length).toBe(1);
  expect(destinations[0]).toBe(url.href);
  await dlg.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dlg).not.toBeVisible();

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
  test('station artwork opens in view, swipes independently, and booking stays dismissible', async ({ page }) => {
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
    await panel.getByRole('link', { name: 'Book with Toon' }).tap();
    await expect(page.locator('#booking [name="artist"][value="toon"]')).toBeChecked();
    const close = page.getByRole('button', { name: 'Close', exact: true });
    await expect(close).toBeFocused();
    await page.locator('#booking').evaluate(el => { el.scrollTop = el.scrollHeight; });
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
test('texture failure preserves content and booking instead of stranding the loader', async ({ page }) => {
  await page.route('**/media/studio-360-2k.jpg', (r) => r.abort());
  await ready(page);
  await expect(page.locator('body')).toHaveClass(/no-webgl/);
  await expect(page.locator('#loader')).not.toBeVisible();
  await page.locator('.nav__book').click();
  await expect(page.locator('#booking')).toBeVisible();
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
  await expect(page.locator('#faq details[open]')).toContainText('Message the studio');
  await context.close();
});
test('reduced motion skips film, dust animation and smooth scrolling', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  await expect(page.locator('#filmChapter')).toBeHidden();
  await expect(page.locator('.grain')).not.toBeVisible();
  await page.getByRole('link', { name: 'Meet the artists' }).click();
  await expect.poll(() => page.evaluate(() => window.__studio.state.activeStation)).toBe(0);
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
