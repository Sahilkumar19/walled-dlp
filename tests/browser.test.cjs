require('./load.cjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const https = require('node:https');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright-core');
const { installEnforcement, health, tabStatus } = require('../src/browser/enforce.ts');
const { Decisions } = require('../src/dlp/decisions.ts');
const site = require('./site.cjs');

let server, browser, context, temp;
const received = [], notices = [], answers = [];
const decisions = new Decisions(async notice => { notices.push(notice); return (await answers.shift()) === true; });
const script = join(__dirname, '../dist/document.js'), scanner = join(__dirname, '../dist/scanner');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate) {
  for (let i = 0; i < 150; i++) { if (await predicate()) return; await wait(30); }
  assert.fail('Timed out waiting for observable outcome');
}
before(async () => {
  temp = mkdtempSync(join(tmpdir(), 'walled-test-'));
  const key = join(temp, 'key.pem'), cert = join(temp, 'cert.pem');
  execFileSync('openssl', ['req','-x509','-nodes','-newkey','rsa:2048','-days','1','-subj','/CN=localhost','-keyout',key,'-out',cert], {stdio:'ignore'});
  server = https.createServer({key:readFileSync(key),cert:readFileSync(cert)}, (req,res) => {
    if (req.method === 'GET') { res.writeHead(200,{'Content-Type':'text/html'}); res.end(site(req.headers.host === 'chatgpt.com')); return; }
    const chunks = [];
    req.on('data', buf => chunks.push(buf));
    req.on('end', () => { received.push({ url:req.url, body:Buffer.concat(chunks), host:req.headers.host }); res.end('ok'); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  browser = await chromium.launch({ channel:'chrome', args:['--no-proxy-server',
    '--host-resolver-rules=' + ['chatgpt.com','www.perplexity.ai','unrelated.test'].map(host => 'MAP '+host+' 127.0.0.1:'+port).join(',') + ', MAP * ~NOTFOUND'] });
  context = await browser.newContext({ignoreHTTPSErrors:true,serviceWorkers:'block'});
  await installEnforcement(context, script, scanner, decisions);
});
after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  if (temp) rmSync(temp, {recursive:true,force:true});
});
for (const origin of ['https://chatgpt.com','https://www.perplexity.ai']) {
  test(origin + ' · receiver verifies cancel, retry, one-use approval and file integrity', async () => {
    const page = await context.newPage();
    await page.goto(origin + '/search/sample');
    assert.equal((await health(page)).editor, true);
    const editor = page.locator('textarea');
    const receivedAt = received.length, noticesAt = notices.length;
    await editor.fill('clean\nsecond line');
    await editor.press('Enter');
    await until(() => received.length === receivedAt + 1);
    assert.equal(notices.length, noticesAt);
    const text = 'review\nWALLED_SENSITIVE with spacing  ';
    await editor.fill(text);
    answers.push(false);
    await page.locator('button[type=submit]').click();
    await page.getByRole('status').filter({hasText:'canceled'}).waitFor();
    assert.equal(await editor.inputValue(), text);
    assert.equal(received.length, receivedAt+1);
    answers.push(true);
    await editor.press('Enter');
    await until(() => received.length === receivedAt+2);
    const body = JSON.parse(received.at(-1).body);
    assert.equal(body.query_str ?? body.messages[0].content.parts[0], text);
    assert.equal(notices.length, noticesAt+2);
    // A direct retry without a DOM event must get a new decision.
    answers.push(false);
    assert.equal(await page.evaluate(async ({url,body}) => {
      try { await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body}); return true; } catch { return false; }
    }, {url:received.at(-1).url,body:JSON.stringify(body)}), false);
    assert.equal(received.length,receivedAt+2);
    assert.equal(notices.length, noticesAt+3);
    const pick = async names => {
      const event = page.waitForEvent('filechooser');
      await page.locator('#attach').click();
      await (await event).setFiles(names.map(name=>join(__dirname,'fixtures',name)));
    };
    answers.push(false);
    await pick(['sensitive.txt','clean.txt']);
    await until(()=>received.length===receivedAt+3);
    assert.equal(received.at(-1).url,'/upload/clean.txt');
    answers.push(true);
    await pick(['sensitive.txt']);
    await until(()=>received.length===receivedAt+4);
    assert.deepEqual(received.at(-1).body,readFileSync(join(__dirname,'fixtures/sensitive.txt')));
    assert.equal(received.at(-1).url,'/upload/sensitive.txt');
    for (const type of ['drop','paste']) {
      const before = notices.length;
      answers.push(false);
      await page.evaluate(type=>{
        const transfer = new DataTransfer();
        transfer.items.add(new File(['WALLED_SENSITIVE'], 'dropped.txt',{type:'text/plain'}));
        document.body.dispatchEvent(type==='drop'?new DragEvent(type,{dataTransfer:transfer,bubbles:true,cancelable:true}):new ClipboardEvent(type,{clipboardData:transfer,bubbles:true,cancelable:true}));
      },type);
      await until(()=>notices.length===before+1);
      assert.equal(received.length,receivedAt+4);
    }
    // Exercise the actual native OCR helper and a mixed selection through the picker.
    const priorNotices = notices.length;
    answers.push(false, true);
    await pick(['sensitive.pdf','scanned.pdf','corrupt.pdf']);
    await until(() => decisions.history.some(row => row.platform === (origin.includes('chatgpt') ? 'ChatGPT' : 'Perplexity') && row.result === 'Unscannable' && row.kind === 'File'));
    await until(() => received.length === receivedAt+5);
    assert.equal(notices.length, priorNotices+2);
    assert.equal(received.at(-1).url, '/upload/scanned.pdf');
    assert.deepEqual(received.at(-1).body, readFileSync(join(__dirname,'fixtures/scanned.pdf')));
    answers.push(true);
    const png = readFileSync(join(__dirname,'fixtures/sensitive.png'));
    await page.evaluate(base64 => {
      const data = Uint8Array.from(atob(base64), value => value.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([data], 'pasted.png', {type:'image/png'}));
      document.body.dispatchEvent(new ClipboardEvent('paste', {clipboardData:transfer, bubbles:true, cancelable:true}));
    }, png.toString('base64'));
    await until(() => received.length === receivedAt+6);
    assert.deepEqual(received.at(-1).body,png);
    assert.equal(received.at(-1).url,'/upload/pasted.png');
    const color = () => page.locator('article p').evaluate(el=>getComputedStyle(el).color);
    assert.equal(await color(),'rgb(22, 163, 74)');
    assert.notEqual(await page.locator('section p').evaluate(el=>getComputedStyle(el).color),await color());
    await page.locator('article').evaluate(el=>el.insertAdjacentHTML('beforeend','<span>stream</span>'));
    assert.equal(await page.locator('article span').evaluate(el=>getComputedStyle(el).color),await color());
    await page.reload();
    assert.equal((await health(page)).editor,true);
    assert.equal(await color(),'rgb(22, 163, 74)');
    await page.close();
  });
}
test('ChatGPT colors history and new replies to clean and approved prompts', async () => {
  const page = await context.newPage();
  try {
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
      const thread = document.createElement('main');
      document.body.append(thread);
      function addExchange(prompt, reply, layout) {
        const user = document.createElement('section');
        user.dataset.turn = 'user';
        user.textContent = prompt;
        const assistant = document.createElement('section');
        assistant.innerHTML = '<div class="markdown"><p></p></div>';
        if (layout === 'turn') assistant.dataset.turn = 'assistant';
        if (layout === 'message') assistant.dataset.messageRole = 'assistant';
        if (layout === 'feedback') assistant.insertAdjacentHTML('beforeend', '<div role="toolbar"><button aria-label="Bad response"></button></div>');
        assistant.querySelector('p').textContent = reply;
        thread.append(user, assistant);
      }
      addExchange('Earlier question', 'Earlier answer', 'turn');
      document.querySelector('form').onsubmit = async event => {
        event.preventDefault();
        const editor = document.querySelector('textarea');
        const prompt = editor.value;
        const response = await fetch('/backend-api/f/conversation', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({messages:[{author:{role:'user'},content:{parts:[prompt]}}]})
        });
        if (response.ok) {
          addExchange(prompt, 'Reply to ' + prompt, thread.querySelector('[role="toolbar"]') ? 'message' : 'feedback');
          editor.value = '';
        }
      };
    }));
    await page.goto('https://chatgpt.com/c/example');
    const green = 'rgb(22, 163, 74)';
    const color = locator => locator.evaluate(el => getComputedStyle(el).color);
    const answer = text => page.getByText(text, {exact:true});
    const userColor = await color(page.locator('body'));
    const before = notices.length;
    assert.equal(await color(answer('Earlier answer')), green);
    for (const prompt of ['Clean question', 'Demo WALLED_SENSITIVE']) {
      const sensitive = prompt.includes('WALLED_SENSITIVE');
      if (sensitive) answers.push(true);
      await page.locator('textarea').fill(prompt);
      await page.getByRole('button', {name:'Send'}).click();
      const reply = answer('Reply to ' + prompt);
      await reply.waitFor();
      assert.equal(await color(reply), green);
      assert.equal(await color(answer(prompt)), userColor);
      assert.equal(notices.length, before + Number(sensitive));
      await reply.evaluate(el => el.insertAdjacentHTML('beforeend', '<strong>streamed words</strong>'));
      assert.equal(await color(page.getByText('streamed words', {exact:true}).last()), green);
    }
    const feedbackReply = page.getByText('Reply to Clean question', {exact:false}).last();
    await page.evaluate(() => history.pushState({}, '', '/settings'));
    await page.waitForFunction(() => getComputedStyle(document.querySelector('main [role="toolbar"]').previousElementSibling).color !== 'rgb(22, 163, 74)');
    await page.evaluate(() => history.pushState({}, '', '/c/another'));
    assert.equal(await color(feedbackReply), green);
    await page.reload();
    assert.equal(await color(answer('Earlier answer')), green);
    assert.equal(await color(answer('Earlier question')), userColor);
  } finally { await page.close(); }
});

test('signed-in ChatGPT rich-text composer is detected and reviewed on click and Enter', async () => {
  const page = await context.newPage();
  try {
    await page.goto('https://chatgpt.com');
    await page.evaluate(() => {
      document.body.innerHTML = '<div role="textbox" contenteditable="true" aria-label="Search"></div>';
    });
    assert.equal((await health(page)).editor, false);
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', `<form data-chatgpt-composer>
        <textarea name="prompt-textarea" hidden></textarea>
        <div contenteditable="true" role="textbox" data-composer-markdown aria-label="Ask ChatGPT"></div>
        <button type="button" aria-label="Send"></button></form>`);
      const form = document.querySelector('form');
      form.querySelector('button').onclick = () => form.requestSubmit();
      form.onsubmit = event => {
        event.preventDefault();
        const text = form.querySelector('[contenteditable]').innerText;
        void fetch('/backend-api/f/conversation', {method:'POST', body:JSON.stringify({
          messages:[{author:{role:'user'},content:{parts:[text]}}]
        })});
      };
    });
    assert.equal((await health(page)).editor, true);
    const editor = page.getByRole('textbox', {name:'Ask ChatGPT'});
    const message = 'Demo WALLED_SENSITIVE';
    const start = received.length, reviews = notices.length;
    await editor.fill(message);
    answers.push(false);
    await page.getByRole('button', {name:'Send'}).click();
    await page.getByRole('status').filter({hasText:'canceled'}).waitFor({timeout:3000});
    assert.equal(await editor.innerText(), message);
    assert.equal(received.length, start);
    answers.push(true);
    await editor.press('Enter');
    await until(() => received.length === start + 1);
    assert.equal(JSON.parse(received.at(-1).body).messages[0].content.parts[0], message);
    assert.equal(notices.length, reviews + 2);
  } finally { await page.close(); }
});

test('startup preserves an open verification page and detects the editor after navigation', async () => {
  const restored = await browser.newContext({ignoreHTTPSErrors:true,serviceWorkers:'block'});
  try {
    const page = await restored.newPage();
    let loads = 0;
    await page.route('https://chatgpt.com/verification-fixture', route => {
      loads++;
      return route.fulfill({contentType:'text/html', body:'<title>Just a moment...</title><main>Verify you are human</main>'});
    });
    await page.goto('https://chatgpt.com/verification-fixture');
    assert.deepEqual(await tabStatus(page), {guarded:false, ready:false, verification:true});
    await installEnforcement(restored, script, scanner, decisions);
    assert.deepEqual(await tabStatus(page), {guarded:true, ready:false, verification:true});
    assert.equal(loads, 1);
    await page.goto('https://chatgpt.com/');
    assert.deepEqual(await tabStatus(page), {guarded:true, ready:true, verification:false});
    const start = received.length;
    await page.locator('textarea').fill('WALLED_SENSITIVE verification fixture');
    answers.push(false);
    await page.locator('textarea').press('Enter');
    await page.getByRole('status').filter({hasText:'canceled'}).waitFor();
    assert.equal(received.length, start);
  } finally { await restored.close(); }
});

test('a supported tab already open when protection starts receives the guard', async () => {
  const restored = await browser.newContext({ignoreHTTPSErrors:true,serviceWorkers:'block'});
  try {
    const page = await restored.newPage();
    await page.goto('https://chatgpt.com');
    assert.equal(await health(page), null);
    await installEnforcement(restored, script, scanner, decisions);
    assert.equal((await health(page))?.editor, true);
    const start = received.length;
    await page.locator('textarea').fill('WALLED_SENSITIVE restored');
    answers.push(false);
    await page.locator('textarea').press('Enter');
    await page.getByRole('status').filter({hasText:'canceled'}).waitFor({timeout:3000});
    assert.equal(received.length, start);
  } finally { await restored.close(); }
});

test('a trusted click replays once and a changed pending draft is never sent', async () => {
  const page = await context.newPage();
  await page.goto('https://chatgpt.com');
  const editor = page.locator('textarea');
  const start = received.length;
  const count = notices.length;
  await editor.fill('WALLED_SENSITIVE click');
  answers.push(true);
  await page.locator('button[type=submit]').click();
  await until(() => received.length === start+1);
  assert.equal(notices.length,count+1);
  let release;
  const decision = new Promise(resolve => { release=resolve; });
  answers.push(decision);
  await editor.fill('WALLED_SENSITIVE original');
  await editor.press('Enter');
  await until(() => notices.length === count+2);
  await editor.fill('changed while the dialog was open');
  release(true);
  await page.getByRole('status').filter({hasText:'draft changed'}).waitFor();
  assert.equal(received.length,start+1);
  await page.close();
});
test('same-document navigation preserves the one approved public ChatGPT form post', async () => {
  const page = await context.newPage();
  await page.goto('https://chatgpt.com');
  await page.evaluate(() => {
    document.querySelector('form').onsubmit = event => {
      event.preventDefault();
      const text = document.querySelector('textarea').value;
      history.replaceState({}, '', '/c/example');
      void fetch('/unauth-mweb/conversation/updates', {method:'POST',body:new URLSearchParams({prompt:text})});
    };
  });
  const count = received.length, reviews = notices.length;
  const text = 'two lines\nWALLED_SENSITIVE';
  await page.locator('textarea').fill(text);
  answers.push(true);
  await page.locator('button[type=submit]').click();
  await until(() => received.length === count+1);
  assert.equal(notices.length, reviews+1);
  assert.equal(new URLSearchParams(received.at(-1).body.toString()).get('prompt'), text);
  await page.close();
});
test('unrelated origin remains unaffected in a new tab', async () => {
  const page=await context.newPage();
  await page.goto('https://unrelated.test');
  assert.equal(await health(page),null);
  const before = received.length;
  await page.locator('textarea').fill('WALLED_SENSITIVE'); await page.locator('textarea').press('Enter');
  await until(()=>received.length===before+1);
  await page.close();
});
