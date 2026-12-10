// Planning artifact renderer. Uses the existing Playwright dependency; starts no app server.
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const directory = import.meta.dirname;
const sourcePath = path.join(directory, 'mockups.html');
let source = await fs.readFile(sourcePath, 'utf8');

// Embed the existing project fonts so the review works offline after its first render.
if (source.includes('/* FONT_EMBED */')) {
  const families = [
    ['Literata', 'Literata:wght@400;500'],
    ['Source Sans 3', 'Source+Sans+3:wght@400;500;600'],
  ];
  let css = '';
  for (const [name, family] of families) {
    const response = await fetch(`https://fonts.googleapis.com/css2?family=${family}&display=swap`, {
      headers: { 'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36' },
    });
    if (!response.ok) {throw new Error(`Font stylesheet failed for ${name}: ${response.status}`);}
    const stylesheet = await response.text();
    const latin = stylesheet.split('/* latin */').at(-1);
    const fontUrl = latin.match(/url\((https:[^)]+)\)/)?.[1];
    if (!fontUrl) {throw new Error(`No font URL for ${name}`);}
    const fontResponse = await fetch(fontUrl);
    if (!fontResponse.ok) {throw new Error(`Font file failed for ${name}: ${fontResponse.status}`);}
    const data = Buffer.from(await fontResponse.arrayBuffer()).toString('base64');
    css += `@font-face{font-family:'${name}';font-style:normal;font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64,${data}) format('woff2')}\n`;
  }
  source = source.replace('/* FONT_EMBED */', css);
  await fs.writeFile(sourcePath, source);
}

await fs.mkdir(path.join(directory, 'previews'), { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const variants = [
  ['sign-in-desktop', 'signin', 'light', 1440],
  ['sign-up-desktop', 'signup', 'light', 1440],
  ['sign-up-mobile', 'signup', 'light', 375],
  ['sign-in-dark', 'signin', 'dark', 1440],
  ['landing-desktop', 'home', 'light', 1440],
  ['reader-study-desktop', 'reader', 'light', 1440],
  ['reader-mobile', 'reader', 'light', 375],
];
try {
  await page.setContent(source, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  for (const [name, view, theme, width] of variants) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(({ view, theme }) => window.renderMockup(view, theme), { view, theme });
    await page.locator('#scene').screenshot({ path: path.join(directory, 'previews', `${name}.png`) });
    await fs.writeFile(path.join(directory, 'previews', `${name}.png.json`), JSON.stringify({
      approved: false,
      origin: 'Authored HTML/CSS planning prototype rendered by Chromium; no image-generation API used',
      source: '../mockups.html',
      renderer: '../render-mockups.mjs',
      view, theme, viewportWidth: width,
      illustrationNotice: 'Any book, passage, progress and note content is fictional demonstration material',
    }, null, 2) + '\n');
  }
  const checks = [];
  for (const width of [375, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const view of ['signin', 'signup', 'home', 'reader']) {
      for (const theme of ['light', 'dark']) {
        await page.evaluate(({ view, theme }) => window.renderMockup(view, theme), { view, theme });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        if (overflow) {throw new Error(`Horizontal overflow: ${view}, ${theme}, ${width}px`);}
        checks.push(`${view}/${theme}/${width}`);
      }
    }
  }
  await page.evaluate(() => window.renderMockup('signup', 'light'));
  if (!await page.locator('.google').isDisabled()) {throw new Error('Signup consent did not disable preview action');}
  await page.locator('#terms').check();
  if (await page.locator('.google').isDisabled()) {throw new Error('Signup consent did not enable preview action');}
  await page.locator('.google').click();
  if (!await page.locator('#auth-message').textContent()) {throw new Error('Preview-only feedback missing');}
  if (errors.length) {throw new Error(errors.join('\n'));}
  const report = { artifact: 'Planning prototype only; not application verification', screenshots: variants.map(([name]) => `${name}.png`), responsiveChecks: checks.length, javascriptErrors: errors, consentPreview: 'passed' };
  await fs.writeFile(path.join(directory, 'previews', 'verification.json'), JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  await browser.close();
}
