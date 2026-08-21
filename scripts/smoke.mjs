/**
 * Smoke test della UI: apre il gioco, sceglie un eroe, gioca un combattimento
 * intero e cattura le schermate. Serve a vedere che il loop regge davvero,
 * non solo che i test del core passano.
 *
 *   npx vite --port 5177 &
 *   node scripts/smoke.mjs
 *
 * PW_CHROMIUM=/percorso/al/chrome se Playwright non trova il browser da solo.
 */
import { chromium } from 'playwright';

const URL = process.env.SMOKE_URL ?? 'http://localhost:5177/';
const OUT = process.env.SMOKE_OUT ?? '/tmp/shots';
const executablePath = process.env.PW_CHROMIUM;

const browser = await chromium.launch(executablePath ? { executablePath } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));

const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
await shot('01-title');

await page.getByText('Mercenario', { exact: false }).first().click();
await page.getByPlaceholder('a caso').fill('DADI');
await page.getByRole('button', { name: /Comincia la discesa/ }).click();
await page.waitForTimeout(500);
await shot('02-map');

await page.locator('button:has-text("Combattimento"), button:has-text("Élite")').first().click();
await page.waitForTimeout(1500);
await shot('03-combat');

const settled = async () => {
  for (let i = 0; i < 50; i++) {
    if (!(await page.locator('text=per aria').count())) return true;
    await page.waitForTimeout(300);
  }
  return false;
};

// gioca: seleziona ogni dado e assegna al primo bersaglio possibile
for (let turn = 0; turn < 12; turn++) {
  if (!(await settled())) break;
  if (await page.locator('text=Bottino').count()) break;
  const dice = page.locator('button:has-text("indice")');
  const n = await dice.count();
  let acted = false;
  for (let i = 0; i < n; i++) {
    if (await page.locator('text=Bottino').count()) break;
    const d = page.locator('button:has-text("indice")').first();
    if (!(await d.count())) break;
    await d.click();
    await page.waitForTimeout(120);
    // prova un nemico, poi l'eroe
    const enemy = page.locator('.border-gold').filter({ hasText: /\d+ \/ \d+/ }).first();
    if (await enemy.count()) { await enemy.click(); acted = true; }
    await page.waitForTimeout(150);
  }
  if (turn === 0) { await shot('04-after-assign'); }
  if (await page.locator('text=Bottino').count()) break;
  const end = page.getByRole('button', { name: /Fine turno/ });
  if (await end.count()) await end.click();
  await page.waitForTimeout(700);
  if (!acted && turn > 8) break;
}
await page.waitForTimeout(600);
await shot('05-reward');

// prendi la prima ricompensa
const take = page.getByRole('button', { name: /^Prendi$/ }).first();
if (await take.count()) { await take.click(); await page.waitForTimeout(500); }
await shot('06-map2');

// apri la scheda
const sheet = page.getByRole('button', { name: /Scheda/ }).first();
if (await sheet.count()) { await sheet.click(); await page.waitForTimeout(400); await shot('07-sheet'); }

await browser.close();
if (errors.length > 0) {
  console.error('Errori in console:\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`Smoke ok — schermate in ${OUT}`);
