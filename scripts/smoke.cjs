// Start the built desktop app with a disposable profile, then verify its normal UI.
// The two live tabs only load their landing pages. No prompt or file is submitted.
const { _electron } = require('playwright-core');
const { mkdtempSync, rmSync, realpathSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const profile = mkdtempSync(join(tmpdir(), 'walled-desktop-'));
  let app;
  try {
    app = await _electron.launch({
      executablePath: join(__dirname, '../release', process.arch === 'arm64' ? 'mac-arm64' : 'mac', 'Walled DLP.app/Contents/MacOS/Walled DLP'),
      args: ['--user-data-dir=' + profile], timeout: 25000
    });
    const userData = await app.evaluate(({app})=>app.getPath('userData'));
    assert.equal(realpathSync(userData),realpathSync(profile),'Smoke test must use its own disposable profile');
    const page = await app.firstWindow();
    await page.getByRole('heading', {name:'Protection overview'}).waitFor();
    await page.getByRole('button', {name:'Start session'}).click();
    const stop = page.getByRole('button', {name:'Stop session'});
    await stop.waitFor({timeout:35000});
    await page.locator('.platforms > div').filter({hasText:'Perplexity'}).getByRole('button').click();
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.platforms span')).every(el => el.textContent !== 'No managed tab'), undefined, {timeout:25000});
    console.log('Desktop dashboard and managed Chrome connected.');
    console.log(await page.locator('.platforms').innerText());
    await stop.click();
    await page.getByRole('button', {name:'Start session'}).waitFor();
    assert.match(await page.locator('.status').innerText(), /Stopped/);
    console.log('Session stopped cleanly.');
    await page.locator('.platforms > div').filter({hasText:'ChatGPT'}).getByRole('button',{name:'Sign in'}).click();
    const finish = page.getByRole('button',{name:'Finish sign-in'});
    await finish.waitFor();
    assert.match(await page.locator('.status').innerText(), /Stopped/);
    await finish.click();
    try { await stop.waitFor({timeout:35000}); }
    catch (error) {
      console.log('Sign-in transition status',await page.locator('.session').innerText());
      throw error;
    }
    await stop.click();
    await page.getByRole('button',{name:'Start session'}).waitFor();
    console.log('Manual sign-in setup stayed stopped, then restarted protected Chrome.');
  } finally {
    await app?.close();
    rmSync(profile, {recursive:true,force:true});
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
