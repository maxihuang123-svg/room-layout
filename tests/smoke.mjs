import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_TEST_BINARY,
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 840 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(45000);
  const errors = [],
    requests = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });
  const folder = new URL('../artifacts/', import.meta.url);
  await fs.mkdir(folder, { recursive: true });
  await page.goto(new URL('../dist/index.html', import.meta.url).href);
  await page.locator('#viewport canvas').waitFor();
  const shot = async (name) => {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    await page.screenshot({ path: 'artifacts/' + name + '.png' });
  };
  const controls = async () => {
    if (!(await page.locator('#save').isVisible())) await page.click('#controls-toggle');
  };
  async function download(id) {
    await controls();
    const [download] = await Promise.all([page.waitForEvent('download'), page.click(id)]);
    return fs.readFile(await download.path());
  }
  const save = async () => JSON.parse(await download('#save'));
  await shot('preview');
  await controls();
  const first = await save();
  assert.equal(first.items.length, 43);
  await page.click('[data-add=small]');
  const extra = await save();
  assert.equal(extra.items.length, 44);
  await page.click('#rotate');
  const moved = await save();
  assert.notDeepEqual(moved.items, extra.items);
  await page.click('#undo');
  assert.deepEqual((await save()).items, extra.items);
  await page.click('#redo');
  assert.deepEqual((await save()).items, moved.items);
  console.log('Initial layout, add, rotate, undo, redo and JSON export passed');
  await page.click('#view-plan');
  await shot('plan');
  await page.reload();
  await page.locator('#viewport canvas').waitFor();
  assert.deepEqual((await save()).items, moved.items);
  for (const [value, count] of [
    ['workshop', 29],
    ['rows', 49],
    ['empty', 0],
  ]) {
    await page.selectOption('#preset', value);
    await page.click('#apply');
    assert.equal((await save()).items.length, count, value);
  }
  const open = async (data) =>
    page.setInputFiles('#file', {
      name: 'layout.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await open({ version: 1, room: 'studio-12', items: [{ id: 1, type: 'invalid' }] });
  await page.waitForFunction(() => document.querySelector('#save-status').textContent.includes('Could not'));
  assert.equal((await save()).items.length, 0);
  await open(first);
  await page.waitForFunction(() => document.querySelector('#save-status').textContent === 'Layout opened');
  assert.deepEqual((await save()).items, first.items);
  console.log('Persistence, preset layouts, validation and reimport passed');
  const model = await download('#export-model');
  assert.equal(model.subarray(0, 4).toString(), 'glTF');
  assert.equal(model.readUInt32LE(8), model.length);
  const gltf = JSON.parse(model.subarray(20, 20 + model.readUInt32LE(12)).toString());
  assert(gltf.nodes.some((n) => n.name === 'Movable furniture'));
  assert(!gltf.nodes.some((n) => n.name === 'Floor plan symbols'));
  await page.click('#view-inside');
  assert(await page.locator('#hotbar').isVisible());
  await page.keyboard.press('2');
  await page.waitForSelector('[data-slot="1"][aria-pressed=true]');
  await page.keyboard.press('r');
  await page.keyboard.down('w');
  await page.waitForTimeout(300);
  await page.keyboard.up('w');
  await shot('walk');
  await page.click('#view-3d');
  for (const width of [320, 390, 680, 1200]) {
    await page.setViewportSize({ width, height: 815 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert(
      await page.evaluate(() =>
        [...document.querySelectorAll('.toolbar button')].every(
          (b) => b.getBoundingClientRect().right <= innerWidth + 1 && b.getBoundingClientRect().left >= 0,
        ),
      ),
      String(width),
    );
    if (width === 390) await shot('phone');
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log('GLB scene, Walk, responsive controls and zero external requests passed');
} finally {
  await browser.close();
}
