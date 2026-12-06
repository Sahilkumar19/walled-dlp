require('./load.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { readFileSync } = require('node:fs');
const { sensitive, platformFor, MAX_BYTES } = require('../src/dlp/policy.ts');
const { Approvals, Decisions } = require('../src/dlp/decisions.ts');
const { decodeText, scanFile } = require('../src/dlp/scanner.ts');
const { httpEnvelope, socketEnvelope } = require('../src/browser/transport.ts');

test('policy recognizes exact markers and validates canonical origins', () => {
  assert.equal(sensitive('before WALLED_SENSITIVE after'), true);
  assert.equal(sensitive('walled_sensitive'), false);
  assert.equal(platformFor('https://chatgpt.com/c/demo').name, 'ChatGPT');
  for (const url of ['https://chatgpt.com.evil.test', 'http://chatgpt.com', 'https://www.perplexity.ai:81', 'invalid'])
    assert.equal(platformFor(url), undefined);
});
test('one-use approval binds the tab, document, location, bytes and deadline', () => {
  let now = 0;
  const grants = new Approvals(() => now);
  const tab = {};
  const issue = () => grants.issue(tab, 'doc', 'url', 'hello');
  issue();
  assert.equal(grants.consume({}, 'doc', 'url', 'hello'), false);
  assert.equal(grants.consume(tab, 'doc', 'url', 'hello'), true);
  assert.equal(grants.consume(tab, 'doc', 'url', 'hello'), false);
  for (const args of [['next', 'url', 'hello'], ['doc', 'elsewhere', 'hello'], ['doc', 'url', 'Hello']]) {
    issue(); assert.equal(grants.consume(tab, ...args), false);
  }
  issue(); now += 12000; assert.equal(grants.consume(tab, 'doc', 'url', 'hello'), false);
});
test('serial confirmation cleans up cancellation, exceptions and private content', async () => {
  let active = 0;
  const decisions = new Decisions(async () => {
    assert.equal(++active, 1);
    await new Promise(resolve => setTimeout(resolve, 8));
    active--; return false;
  });
  const action = { platform: 'ChatGPT', kind: 'Prompt' };
  const ctrl = new AbortController();
  const one = decisions.decide(action, 'Sensitive', 'WALLED_SENSITIVE private', new AbortController().signal);
  const two = decisions.decide(action, 'Sensitive', 'WALLED_SENSITIVE private', ctrl.signal);
  ctrl.abort();
  assert.deepEqual(await Promise.all([one,two]), [false,false]);
  assert.equal(decisions.pending, 0);
  assert.equal(JSON.stringify(decisions.history).includes('private'), false);
  assert.equal(decisions.counts.blocked, 2);
  const failed = new Decisions(() => { throw Error('dialog closed'); });
  assert.equal(await failed.decide(action, 'Sensitive', '', new AbortController().signal), false);
});
test('request parsers isolate the submitted turn and fail closed for schema changes', () => {
  const endpoint = new URL('https://chatgpt.com/backend-api/f/conversation');
  const body = { messages: ['WALLED_SENSITIVE history', 'current'].map(text => ({ author: { role: 'user' }, content: { parts: [text] } })) };
  assert.deepEqual(httpEnvelope('ChatGPT', endpoint, JSON.stringify(body)), { kind: 'prompt', text: 'current' });
  assert.equal(httpEnvelope('ChatGPT', endpoint, '{}').kind, 'unknown');
  const publicEndpoint = new URL('https://chatgpt.com/unauth-mweb/conversation/updates');
  assert.deepEqual(httpEnvelope('ChatGPT', publicEndpoint, 'prompt=a%0D%0AWALLED_SENSITIVE'), {kind:'prompt',text:'a\nWALLED_SENSITIVE'});
  assert.equal(httpEnvelope('ChatGPT', publicEndpoint, 'prompt=one&prompt=two').kind, 'unknown');
  assert.equal(socketEnvelope('42["perplexity_ask","WALLED_SENSITIVE",{}]').text, 'WALLED_SENSITIVE');
});
test('UTF-8, UTF-16 BOM and malformed text', () => {
  assert.equal(decodeText(Buffer.from('\ufeffWALLED_SENSITIVE')), 'WALLED_SENSITIVE');
  const le = Buffer.from('\ufeffWALLED_SENSITIVE', 'utf16le');
  assert.equal(decodeText(le), 'WALLED_SENSITIVE');
  assert.equal(decodeText(le.swap16()), 'WALLED_SENSITIVE');
  assert.throws(() => decodeText(Buffer.from([0xff])));
  assert.throws(() => decodeText(Buffer.from([0])));
});
const scanner = join(__dirname, '../dist/scanner');
const fixture = name => readFileSync(join(__dirname, 'fixtures', name));
const scan = (name, bytes) => scanFile(name, bytes, scanner, new AbortController().signal);
for (const [name, result] of Object.entries({
  'clean.txt':'Clean', 'sensitive.txt':'Sensitive', 'clean.png':'Clean', 'sensitive.png':'Sensitive',
  'sensitive.jpg':'Sensitive', 'sensitive.webp':'Sensitive', 'clean.pdf':'Clean', 'sensitive.pdf':'Sensitive',
  'scanned.pdf':'Sensitive', 'mixed.pdf':'Sensitive', 'corrupt.pdf':'Unscannable'
})) test('offline scanner · ' + name, async () => {
  const actual = await scan(name, fixture(name));
  assert.equal(actual.result, result, actual.reason);
});
test('unsupported, oversized and mismatched inputs fail closed', async () => {
  for (const [name, bytes] of [['foo.doc', Buffer.from('public')], ['foo.txt', fixture('clean.png')], ['too-big.txt', Buffer.alloc(MAX_BYTES+1)]])
    assert.equal((await scan(name,bytes)).result, 'Unscannable');
});
