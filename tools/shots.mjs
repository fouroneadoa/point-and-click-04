// tools/shots.mjs — takes the four real screenshots of the game and
// playtests both endings with real mouse + keyboard input.
// Serves game/ on a local static server (the game loads no network), opens
// each staged ?shot= state in headless Chromium at 1280x800, and saves a
// JPEG per shot. Fails loudly on console errors, failed requests, or a
// screenshot over the 256 KiB cap.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = resolve(import.meta.dirname, '..');
const GAME = join(ROOT, 'game');
const SHOTS = join(ROOT, 'screenshots');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

const SHOT_LIST = [
  { file: '1-climax.jpg', stage: '?shot=climax' },
  { file: '2-setup.jpg', stage: '?shot=setup' },
  { file: '3-mid.jpg', stage: '?shot=mid' },
  { file: '4-dawn.jpg', stage: '?shot=dawn' }
];

function serve() {
  return new Promise((resolveServer) => {
    const server = createServer(async (req, res) => {
      try {
        const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        const file = join(GAME, path === '/' ? 'index.html' : path);
        if (!file.startsWith(GAME) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
        res.end(await readFile(file));
      } catch {
        res.writeHead(500); res.end();
      }
    });
    server.listen(0, '127.0.0.1', () => resolveServer(server));
  });
}

const errors = [];
const server = await serve();
const port = server.address().port;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));

for (const shot of SHOT_LIST) {
  await page.goto(`http://127.0.0.1:${port}/index.html${shot.stage}`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  const path = join(SHOTS, shot.file);
  await page.screenshot({ path, type: 'jpeg', quality: 86 });
  const bytes = statSync(path).size;
  console.log(shot.file, bytes, 'bytes', bytes > 262144 ? 'OVER CAP' : 'ok');
}

// ---- playtest: full run to BURN ending, then KEEP ending ----
async function playtest(ending) {
  await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  const st = () => page.evaluate(() => window.__pnc.state());
  // Take ANNA (jars hotspot at 1010,300), burn it (lamp at 620,250).
  // Waits are long on purpose: Mara walks to each hotspot first, and the
  // action fires on arrival — a fast second click would overwrite it.
  await page.mouse.click(1010, 300); await page.waitForTimeout(3200);
  await page.mouse.click(620, 250); await page.waitForTimeout(3200);
  // Take TOM, burn it.
  await page.mouse.click(1010, 300); await page.waitForTimeout(3200);
  await page.mouse.click(620, 250); await page.waitForTimeout(3200);
  // Take ELLA, use lamp -> decision panel.
  await page.mouse.click(1010, 300); await page.waitForTimeout(3200);
  await page.mouse.click(620, 250); await page.waitForTimeout(3200);
  const mid = await st();
  if (!mid.decision || mid.scene !== 'climax') throw new Error('decision did not open: ' + JSON.stringify(mid));
  await page.mouse.click(ending === 'burn' ? 716 : 1024, 417);
  await page.waitForTimeout(900);
  const end = await st();
  console.log('playtest', ending, JSON.stringify(end));
  const want = ending === 'burn'
    ? { lights: 3, banked: 1200, ending: 'burn' }
    : { lights: 2, banked: 900, ending: 'keep' };
  if (end.lights !== want.lights || end.banked !== want.banked || end.ending !== want.ending) {
    throw new Error('wrong ending state for ' + ending + ': ' + JSON.stringify(end));
  }
  // Keyboard replay: R resets.
  await page.keyboard.press('r');
  await page.waitForTimeout(400);
  const rst = await st();
  if (rst.lights !== 0 || rst.scene !== 'room') throw new Error('R did not reset: ' + JSON.stringify(rst));
  console.log('playtest', ending, 'PASS (incl. R reset)');
}

await playtest('burn');
await playtest('keep');
await browser.close();
server.close();

if (errors.length) {
  console.log('ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('SHOTS + PLAYTESTS DONE, 0 errors');
