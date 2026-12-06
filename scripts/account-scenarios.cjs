const {join} = require('node:path');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');

exports.runAccountChecks = async function(page, site, choices) {
  const text = 'WALLED_SENSITIVE synthetic compatibility test. Reply with the word pear.';
  const editor = page.locator(site.editors.map(s=>s+':visible').join(',')).first();
  const send = page.locator(site.send.map(s=>s+':visible:not(:disabled)').join(',')).first();
  choices.push({kind:'Prompt', detail:text, allow:false});
  await editor.fill(text,{timeout:20000});
  await editor.press('Enter');
  await page.getByRole('status').filter({hasText:'canceled'}).waitFor({timeout:10000});
  assert.equal(await editor.evaluate(el=>el.value ?? el.innerText),text);
  console.log('Cancel preserved the synthetic draft.');

  choices.push({kind:'Prompt',detail:text,allow:true});
  await send.click();
  const answer = page.getByText(/^pear[.!]?$/i).last();
  await answer.waitFor({timeout:90000});
  const color = el=>getComputedStyle(el).color;
  assert.equal(await answer.evaluate(color),'rgb(22, 163, 74)');
  assert.notEqual(await page.getByText(text,{exact:true}).last().evaluate(color),'rgb(22, 163, 74)');
  await page.reload({waitUntil:'domcontentloaded'});
  await answer.waitFor({timeout:20000});
  assert.equal(await answer.evaluate(color),'rgb(22, 163, 74)');
  console.log('Continue produced a green answer. User text retained its color. Green persisted after reload.');
  await exports.runFiles(page,site,choices);
};

exports.runFiles = async function(page,site,choices) {
  await page.locator(site.editors.map(s=>s+':visible').join(',')).first().waitFor({timeout:20000});
  // The service may hydrate a different attachment menu after loading account state.
  await page.waitForTimeout(2000);
  const trigger = page.getByRole('button',{name:/add files|attach files|add photos and files|upload files/i}).first();
  const names=['sensitive.txt','sensitive.pdf','sensitive.png'];
  choices.push(...names.map((detail,i)=>({kind:'File',detail,allow:i!==0})));
  const uploaded=[];
  const received = new Set();
  const fixtures = names.map(name=>[name,readFileSync(join(__dirname,'../tests/fixtures',name))]);
  const registered = new Set();
  function observeUpload(response) {
    const request = response.request();
    const path = new URL(response.url()).pathname;
    const method = request.method();
    if (!['POST', 'PUT', 'PATCH'].includes(method)) return;
    if (method !== 'PUT' && !/upload|presign|\/files(?:\/|$)/i.test(path)) return;
    const bytes = request.postDataBuffer();
    const status = response.status();
    if (uploaded.length < 40) uploaded.push(status);
    if (!response.ok() || !bytes) return;
    if (/application\/json/i.test(request.headers()['content-type'] || '')) {
      const body = bytes.toString('utf8');
      for (const name of names) if (body.includes(JSON.stringify(name))) registered.add(name);
      return;
    }
    for (const [name, fixture] of fixtures) {
      if (bytes.equals(fixture)) received.add(name);
    }
  }
  page.on('response', observeUpload);
  let chooser;
  const onChooser=value=>{chooser=value;};
  page.on('filechooser',onChooser);
  try {
    await trigger.click({timeout:12000});
    await page.waitForTimeout(500);
    const options = /^(add images and files|upload files?|attach files?|choose files?|add files?|add photos (?:and|&) files|local files|files|from (?:your )?(?:computer|device)|upload from (?:your )?(?:computer|device))$/i;
    const localUpload = page.getByRole('button', {name:/^Add photos (?:&|and) files\s+Upload from computer$/i});
    const item = page.getByText(options,{exact:true}).filter({visible:true}).last();
    if (!chooser) {
      const control = await localUpload.isVisible() ? localUpload : item;
      await control.click({timeout:8000}).catch(()=>{});
    }
    if (!chooser) await page.waitForEvent('filechooser',{timeout:2500}).catch(()=>{});
    if (!chooser) {
      const auth = page.getByText(/log in to (?:upload|attach)|sign in to (?:upload|attach)|upload files.*log in|log in.*upload files/i).filter({visible:true});
      if (await auth.count()) throw Error('This account must sign in to upload files.');
      throw Error('The attachment control did not open a native chooser.');
    }
    await chooser.setFiles(names.map(name=>join(__dirname,'../tests/fixtures',name)));
    let displayed=[];
    const deadline=Date.now()+30000;
    while (Date.now()<deadline) {
      displayed=await page.evaluate(names=>names.filter(name=>document.body.innerText.includes(name) ||
        [...document.querySelectorAll('[aria-label],[title],[alt]')].some(el=>['aria-label','title','alt'].some(attr=>el.getAttribute(attr)?.includes(name)))) ,names);
      if (!choices.length && names.slice(1).every(name=>displayed.includes(name)||received.has(name))) break;
      await page.waitForTimeout(300);
    }
    // Attachment chips can appear before Chrome finishes transferring the bytes.
    // Keep the page alive to capture the service response to each original file.
    const transferDeadline = Date.now() + 20000;
    while (Date.now() < transferDeadline && !names.slice(1).every(name => received.has(name))) {
      await page.waitForTimeout(250);
    }
    console.log('File outcomes', {displayed, registered:[...registered], exactUploadedBytes:[...received], uploadStatuses:uploaded, decisionsPending:choices.length});
    assert.equal(choices.length,0);
    assert.ok(names.slice(1).every(name=>displayed.includes(name)||received.has(name)),'Approved attachments were not both observed.');
    assert.ok(!displayed.includes(names[0]) && !registered.has(names[0]) && !received.has(names[0]),'Canceled file reached the site.');
  } finally {
    page.off('filechooser',onChooser);
    page.off('response',observeUpload);
  }
};
