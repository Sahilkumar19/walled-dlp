require('./load.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { mkdtemp, rm } = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { once } = require('node:events');
const { openSetupChrome } = require('../src/browser/sign-in.ts');
const { launchManaged } = require('../src/browser/launch.ts');

test('ordinary Chrome retains a synthetic loopback session across protected relaunch', {timeout:55000}, async t => {
  const profile = await mkdtemp(join(tmpdir(),'walled-setup-test-'));
  let regular, managed, markReady;
  const ready = new Promise(resolve=>{markReady=resolve;});
  const server = createServer((req,res) => {
    if (req.url === '/setup') {
      res.setHeader('Set-Cookie','walled_fixture=sample; Max-Age=120; HttpOnly; Path=/');
      res.setHeader('Content-Type','text/html');
      res.end('<script>fetch("/ready")</script>');
    } else {
      const ok = req.headers.cookie === 'walled_fixture=sample';
      if (req.url === '/ready' && ok) markReady();
      res.writeHead(ok ? 200 : 403);
      res.end('Synthetic profile fixture');
    }
  });
  try {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const origin='http://127.0.0.1:'+server.address().port;
    regular=await openSetupChrome(profile,origin+'/setup');
    t.diagnostic('Ordinary Chrome opened');
    let timed;
    try { await Promise.race([ready,new Promise((_,reject)=>{timed=setTimeout(()=>reject(Error('Setup fixture did not load')),10000);})]); }
    finally {clearTimeout(timed);}
    t.diagnostic('Ordinary Chrome established the fixture session');
    await regular.close();
    t.diagnostic('Ordinary Chrome exited');
    managed=await launchManaged(profile);
    t.diagnostic('Protected Chrome opened');
    const page=managed.pages()[0] ?? await managed.newPage();
    assert.equal((await page.goto(origin+'/check')).status(),200);
  } finally {
    await managed?.close();
    await regular?.close();
    server.closeAllConnections();
    server.close();
    await rm(profile,{recursive:true,force:true});
  }
});
