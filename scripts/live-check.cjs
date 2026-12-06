// Online diagnostic. Sends one fixed synthetic prompt per service in a fresh
// signed-out profile. Exits nonzero when live response styling cannot be verified.
require('../tests/load.cjs');
const { chromium } = require('playwright-core');
const { join } = require('node:path');
const { installEnforcement } = require('../src/browser/enforce.ts');
const { Decisions } = require('../src/dlp/decisions.ts');
const { adapters } = require('../src/dlp/policy.ts');

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:false});
  try {
    for (const site of adapters) {
      const context = await browser.newContext({serviceWorkers:'block'});
      const text = 'WALLED_SENSITIVE synthetic compatibility test. Reply with the word pear.';
      let confirmations = 0;
      const decisions = new Decisions(async notice =>
        notice.kind === 'Prompt' && notice.detail === text && ++confirmations === 2);
      try {
        await installEnforcement(context,join(__dirname,'../dist/document.js'),join(__dirname,'../dist/scanner'),decisions);
        const page = await context.newPage();
        await page.goto(site.origin,{waitUntil:'domcontentloaded',timeout:25000});
        const editor = page.locator(site.editors.map(s=>s+':visible').join(',')).first();
        await editor.fill(text,{timeout:15000});
        await editor.press('Enter');
        await page.getByRole('status').filter({hasText:'canceled'}).waitFor({timeout:6000});
        const draft = await editor.evaluate(el=>el.value ?? el.innerText);
        if (draft !== text) throw Error('Canceled draft changed.');
        await page.locator(site.send.map(s=>s+':visible:not(:disabled)').join(',')).first().click({timeout:6000});
        const answer = page.getByText(/^pear[.!]?$/i).last();
        await answer.waitFor({timeout:30000});
        const color = await answer.evaluate(el=>getComputedStyle(el).color);
        if (color !== 'rgb(22, 163, 74)' || confirmations !== 2) throw Error('Live color or confirmation count differs.');
        console.log(site.name, 'Cancel preserved the draft. Continue produced a green answer.');
      } catch (error) { console.log(site.name,error.message.split('\n')[0]); process.exitCode=1; }
      finally { await context.close(); }
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error.message);process.exitCode=1});
