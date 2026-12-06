// Interactive macOS acceptance check. The operator signs in directly in Chrome.
// Use the application's dedicated profile so the session is available on the next
// desktop launch. Never read cookies or credentials. Only fixed fixtures are used.
require('../tests/load.cjs');
const { launchManaged } = require('../src/browser/launch.ts');
const { createInterface } = require('node:readline/promises');
const { homedir } = require('node:os');
const { join } = require('node:path');
const { installEnforcement } = require('../src/browser/enforce.ts');
const { Decisions } = require('../src/dlp/decisions.ts');
const { adapters } = require('../src/dlp/policy.ts');
const site = adapters[process.argv.includes('--chatgpt') ? 0 : 1];
const { runAccountChecks, runFiles } = require('./account-scenarios.cjs');

(async () => {
  const profile = join(homedir(),'Library','Application Support','Walled DLP','managed-chrome');
  const ctx = await launchManaged(profile);
  const terminal = createInterface({input:process.stdin,output:process.stdout});
  try {
    const choices = [];
    const decisions = new Decisions(async notice => {
      const next = choices[0];
      if (!next || notice.platform !== site.name || next.kind !== notice.kind || next.detail !== notice.detail) return false;
      choices.shift();
      return next.allow;
    });
    await installEnforcement(ctx,join(__dirname,'../dist/document.js'),join(__dirname,'../dist/scanner'),decisions);
    const page = ctx.pages().find(p=>p.url()==='about:blank') ?? await ctx.newPage();
    const response = await page.goto(site.origin,{waitUntil:'domcontentloaded',timeout:30000});
    await page.bringToFront();
    console.log(site.name + ' is open in the dedicated Walled DLP Chrome profile.');
    if (!process.argv.includes('--files') || process.argv.includes('--sign-in')) await terminal.question('Sign in directly in the window. Press Return here when ready for the synthetic tests.\n');
    if (process.argv.includes('--wait-for-editor')) {
      const editor = page.locator(site.editors.map(s=>s+':visible').join(',')).first();
      if (!await editor.isVisible()) console.log('Waiting in this window for the site to finish loading or for manual browser verification.');
      await editor.waitFor({timeout:300000});
      console.log('The protected editor is available.');
    }
    try {
      if (process.argv.includes('--files')) await runFiles(page,site,choices);
      else await runAccountChecks(page,site,choices);
    } catch (error) {
      const controls = await page.evaluate(()=>({
        verification:/just a moment|verify you are human|checking your browser/i.test(document.title+' '+document.body.innerText.slice(0,200)),
        editors:[...document.querySelectorAll('textarea,[contenteditable=true],[role=textbox]')].map(el=>[el.tagName,el.id,el.getAttribute('contenteditable'),el.getClientRects().length>0]),
        attachment:[...document.querySelectorAll('button')].some(el=>el.getClientRects().length&&/file|attach/i.test(el.getAttribute('aria-label')||'')),
        dialogs:[...document.querySelectorAll('[role=dialog]')].filter(el=>el.getClientRects().length).map(el=>el.getAttribute('aria-label')||el.querySelector('h1,h2')?.textContent?.slice(0,70))
      })).catch(()=>null);
      console.log('Site readiness',response?.status(),controls);
      throw error;
    }
  } finally { terminal.close(); await ctx.close(); }
})().catch(error=>{console.error(error.message.split('\n')[0]);process.exitCode=1});
