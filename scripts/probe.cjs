// Inspect the public editors and cancel a synthetic submission. Never approves
// a prompt or selects a file. Uses fresh, disposable Chrome contexts.
require('../tests/load.cjs');
const { chromium } = require('playwright-core');
const { join } = require('node:path');
const { installEnforcement, health } = require('../src/browser/enforce.ts');
const { Decisions } = require('../src/dlp/decisions.ts');
const { adapters } = require('../src/dlp/policy.ts');

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:false});
  try {
    for (const site of adapters) {
      const context = await browser.newContext({serviceWorkers:'block'});
      const decisions = new Decisions(async () => false);
      try {
        await installEnforcement(context,join(__dirname,'../dist/document.js'),join(__dirname,'../dist/scanner'),decisions);
        const page = await context.newPage();
        const response = await page.goto(site.origin,{waitUntil:'domcontentloaded',timeout:25000});
        const editor = page.locator(site.editors.map(s=>s+':visible').join(',')).first();
        await editor.waitFor({timeout:15000});
        await editor.fill('Synthetic probe WALLED_SENSITIVE');
        await editor.press('Enter');
        await page.getByRole('status').filter({hasText:'canceled'}).waitFor({timeout:6000});
        console.log(site.name, {http:response?.status(), ready:(await health(page))?.editor, blocked:decisions.counts.blocked});
      } catch (error) { console.log(site.name,error.message.split('\n')[0]); process.exitCode=1; }
      finally { await context.close(); }
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error.message);process.exitCode=1});
