// A picture of a level while its demonstration runs, to look at with your own eyes.
//   node tools/screenshot.mjs swarm 12 out.png [phone]     (12 game seconds after the start)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(process.env.PLAYWRIGHT_FROM ?? '/')('playwright');
const [id, at = '3', out = 'level.png', phone] = process.argv.slice(2), root = new URL('..', import.meta.url);
const type = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const server = createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html'; try { const b = await readFile(new URL(p, root)); r.setHeader('content-type', type[p.split('.').pop()] ?? 'text/plain'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const browser = await chromium.launch(), page = await (await browser.newContext(phone ? devices['iPhone 13'] : { viewport: { width: 1280, height: 720 } })).newPage();
page.on('pageerror', e => console.error(e.message)); await page.route(/github\.io\/count\.js/, r => r.abort());
await page.goto(`http://localhost:${server.address().port}/#${id}`); await page.waitForSelector('#game:not([hidden])');
await page.evaluate(() => document.getElementById('demo').click());
await page.waitForFunction(t => journey.world.time >= t || journey.world.status !== 'playing', +at, { timeout: 120000 });
await page.screenshot({ path: out }); await browser.close(); server.close(); console.log(out);
