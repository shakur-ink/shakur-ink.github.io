import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.STUDIO_URL || 'http://127.0.0.1:5173';
const output = path.resolve('higgsfield/refs');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  for (const [format, viewport] of [
    ['desktop', { width: 1280, height: 720 }],
    ['mobile', { width: 720, height: 1280 }],
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(`${base}/?q=high`);
    await page.waitForFunction(() => window.__studio?.quality === '6k');
    await page.waitForTimeout(1600);
    for (const [name, shot] of [['start', 'hero'], ['end', 'film']]) {
      await page.evaluate((value) => window.__studio.shot(value), shot);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(output, `${name}-${format}.png`) });
    }
    if (format === 'desktop') {
      for (const shot of ['lounge', 'kabro', 'toon', 'shakur', 'braxy']) {
        await page.evaluate((value) => window.__studio.shot(value), shot);
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(output, `${shot === 'lounge' ? shot : `station-${shot}`}.png`) });
      }
    }
  }
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto(`${base}/?q=high`);
  await page.waitForFunction(() => window.__studio?.quality === '6k');
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    window.__studio.shot('hero');
    const cover = document.createElement('div');
    cover.id = 'export-cover';
    cover.innerHTML = '<p>TATTOO STUDIO · NAIROBI</p><h1>SHAKUR<br>INK</h1><span>FOUR ARTISTS. ONE FLOOR.</span>';
    document.body.append(cover);
  });
  await page.addStyleTag({ content: `
    body.is-capture > #export-cover { visibility: visible !important; position: fixed; inset: 0; z-index: 200;
      padding: 65px 80px; background: linear-gradient(90deg, #0b0a09ed, #0b0a0900 85%); color: #ece6da; }
    #export-cover p, #export-cover span { font: 700 15px Manrope, sans-serif; letter-spacing: 5px; color: #c9a35b; }
    #export-cover h1 { font: 900 175px/.82 'Big Shoulders Display', sans-serif; margin: 32px 0; }
  ` });
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#export-cover h1').waitFor({ state: 'visible' });
  await page.screenshot({ path: path.resolve('public/media/og.jpg'), type: 'jpeg', quality: 88 });
  console.log('Exported 9 reference frames and public/media/og.jpg');
} finally {
  await browser.close();
}
