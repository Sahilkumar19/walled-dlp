// Use ordinary Chrome to sign in manually, then close just this profile's
// process. The next protected launch reuses Chrome's own persisted session.
require('../tests/load.cjs');
const { join } = require('node:path');
const { homedir } = require('node:os');
const { createInterface } = require('node:readline/promises');
const { openSignIn } = require('../src/browser/sign-in.ts');
(async () => {
  const name = process.argv.includes('--perplexity') ? 'Perplexity' : 'ChatGPT';
  const profile = join(homedir(),'Library','Application Support','Walled DLP','managed-chrome');
  const browser = await openSignIn(profile,name);
  const terminal = createInterface({input:process.stdin,output:process.stdout});
  try {
    console.log(name + ' is open for manual sign-in in ordinary Chrome. Protection is stopped during setup.');
    await Promise.race([browser.closed,terminal.question('Press Return after sign-in to close setup Chrome.\n')]);
  } finally { terminal.close(); await browser.close(); }
})().catch(error=>{console.error(error.message);process.exitCode=1});
