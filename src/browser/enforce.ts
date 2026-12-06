import type { BrowserContext, Page, Route } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { Approvals, Decisions } from '../dlp/decisions';
import { MAX_BYTES, MAX_PROMPT, platformFor, sensitive } from '../dlp/policy';
import { scanFile } from '../dlp/scanner';
import { httpEnvelope } from './transport';
import type { Review, Reply } from './bridge';

const failures = {
  'file-limit': 'Selection exceeds the file or batch limit.',
  'file-read': 'File could not be read.',
  'unsupported-picker': 'This picker is unsupported. Use an attachment control, drop, or paste.',
  'unsupported-socket': 'Unknown message format. Transmission blocked.',
  'clipboard-read': 'Use the paste shortcut or attachment button to review clipboard files.'
} as const;

export const health = (page: Page) => page.evaluate(() => window.__walledHealth?.() ?? null).catch(() => null);

export function tabStatus(page: Page) {
  return page.evaluate(() => {
    const guard = window.__walledHealth?.();
    const checking = /^just a moment[.\s…]*$/i.test(document.title) ||
      [...document.querySelectorAll<HTMLIFrameElement>('iframe[src^="https://challenges.cloudflare.com/"]')].some(frame => frame.checkVisibility());
    return { guarded: Boolean(guard), ready: Boolean(guard?.editor), verification: checking && !guard?.editor };
  }).catch(() => ({ guarded: false, ready: false, verification: false }));
}

export async function installEnforcement(context: BrowserContext, script: string, scanner: string, decisions: Decisions) {
  const grants = new Approvals<Page>();
  const lifetimes = new WeakMap<Page, AbortController>();
  const documents = new WeakMap<Page, string>();
  let scans = 0;
  function invalidate(page: Page) {
    lifetimes.get(page)?.abort();
    grants.clear(page);
    lifetimes.set(page, new AbortController());
  }
  function rememberDocument(page: Page, document: string) {
    const previous = documents.get(page);
    if (previous && previous !== document) invalidate(page);
    documents.set(page, document);
  }
  function attach(page: Page) {
    if (lifetimes.has(page)) return;
    invalidate(page);
    page.on('framenavigated', frame => {
      if (page.mainFrame() !== frame) return;
      const prior = documents.get(page);
      if (!prior) return;
      // SPA replaceState/pushState can happen inside the approved send. The
      // document nonce distinguishes that transition from a reload at the same URL.
      void health(page).then(current => {
        if (documents.get(page) === prior && current?.document !== prior) {
          documents.delete(page);
          invalidate(page);
        }
      });
    });
    page.once('close', () => { lifetimes.get(page)?.abort(); grants.clear(page); });
  }
  context.on('page', attach);
  context.pages().forEach(attach);
  function lifetime(page: Page) {
    attach(page);
    return AbortSignal.any([lifetimes.get(page)!.signal, AbortSignal.timeout(120_000)]);
  }

  await context.exposeBinding('__walledReview', async ({ page, frame }, doc: unknown, input: Review): Promise<Reply> => {
    const href = frame.url();
    const site = platformFor(href);
    const deny = { allow: false, message: 'Protection unavailable or page changed. Action blocked.' };
    if (!site || frame !== page.mainFrame() || typeof doc !== 'string' || !input || typeof input !== 'object') return deny;
    if ((await health(page))?.document !== doc || frame.url() !== href) return deny;
    rememberDocument(page, doc);
    const signal = lifetime(page);
    const action = { platform: site.name, kind: 'Prompt' as const };
    if (input.type === 'revoke') { grants.clear(page); return deny; }
    if (input.type === 'failure' && Object.hasOwn(failures, input.reason)) {
      const reason = failures[input.reason];
      await decisions.decide({ ...action, kind: input.reason === 'unsupported-socket' ? 'Prompt' : 'File' }, 'Unscannable', reason, signal);
      return { allow: false, message: reason };
    }
    if (input.type === 'prompt' || input.type === 'socket') {
      if (typeof input.text !== 'string' || input.text.length > MAX_PROMPT) {
        await decisions.decide(action, 'Unscannable', 'Prompt exceeds inspection limit.', signal);
        return { allow: false, message: 'Prompt exceeds inspection limit.' };
      }
      if (input.type === 'socket' && grants.consume(page, doc, site.origin, input.text)) return { allow: true };
      grants.clear(page);
      const hit = sensitive(input.text);
      const allow = await decisions.decide(action, hit ? 'Sensitive' : 'Clean', input.text, signal);
      if (!allow || signal.aborted || frame.url() !== href || (await health(page))?.document !== doc) return { allow: false };
      if (input.type === 'socket') return { allow: true };
      if (!hit || !['enter','click','submit'].includes(input.gesture)) return deny;
      // Retrieve only the element from the held gesture. A normal Chrome input
      // event preserves frameworks' trusted-event and native default behavior.
      const handle = await page.evaluateHandle(({doc, text}) => window.__walledArm?.(doc, text) ?? null, {doc, text:input.text});
      try {
        const element = handle.asElement();
        if (!element || signal.aborted) return { allow:false, message:'The draft changed. Submit it again.' };
        grants.issue(page, doc, site.origin, input.text);
        await page.bringToFront();
        if (input.gesture === 'enter') {
          const key = [input.ctrl && 'Control', input.meta && 'Meta', input.alt && 'Alt', 'Enter'].filter(Boolean).join('+');
          await element.press(key, {timeout:3000});
        } else if (input.gesture === 'click') {
          await element.click({timeout:3000});
        } else {
          await element.evaluate(form => { if (!(form instanceof HTMLFormElement)) throw Error(); form.requestSubmit(); });
        }
        return {allow:true};
      } catch {
        grants.clear(page);
        return {allow:false, message:'The original control is unavailable. Please retry.'};
      } finally { await handle.dispose(); }
    }
    if (input.type !== 'file' || typeof input.name !== 'string' || input.name.length > 255 || typeof input.data !== 'string' ||
        input.data.length > 4 * Math.ceil(MAX_BYTES / 3) || !/^[A-Za-z0-9+/]*={0,2}$/.test(input.data)) return deny;

    const fileAction = { ...action, kind: 'File' as const };
    if (scans >= 2) {
      const message = 'Two scans are running. Please retry.';
      await decisions.decide(fileAction, 'Unscannable', message, signal);
      return { allow: false, message };
    }
    const started = performance.now();
    scans++;
    let scan;
    try { scan = await scanFile(input.name, Buffer.from(input.data, 'base64'), scanner, signal); }
    finally { scans--; }
    const allow = await decisions.decide(fileAction, scan.result, scan.result === 'Unscannable' ? scan.reason : input.name, signal, started);
    return { allow: allow && !signal.aborted && frame.url() === href && (await health(page))?.document === doc, message: scan.reason || undefined };
  });

  async function intercept(route: Route) {
    const request = route.request();
    if (!['POST', 'PUT', 'PATCH'].includes(request.method())) return route.fallback();
    let frame;
    try { frame = request.frame(); } catch { return route.fallback(); }
    const site = platformFor(frame.url());
    if (!site || frame !== frame.page().mainFrame()) return route.fallback();
    const url = new URL(request.url());
    const type = request.headers()['content-type'] || '';
    if (/multipart\/|application\/octet-stream|^image\//i.test(type) && httpEnvelope(site.name, url, '').kind === 'pass') return route.fallback();
    const raw = request.postData() ?? '';
    const envelope = httpEnvelope(site.name, url, raw);
    const page = frame.page();
    const action = { platform: site.name, kind: 'Prompt' as const };
    if (envelope.kind === 'unknown' || (envelope.kind === 'pass' && sensitive(raw))) {
      await decisions.decide(action, 'Unscannable', 'Unrecognized outgoing prompt format.', lifetime(page));
      return route.abort('blockedbyclient');
    }
    if (envelope.kind !== 'prompt') return route.fallback();
    const doc = (await health(page))?.document;
    if (!doc || envelope.text.length > MAX_PROMPT) {
      await decisions.decide(action, 'Unscannable', 'Document guard unavailable or prompt too large.', lifetime(page));
      return route.abort('blockedbyclient');
    }
    rememberDocument(page, doc);
    const signal = lifetime(page);
    const hit = sensitive(envelope.text);
    if (hit && grants.consume(page, doc, site.origin, envelope.text) && !signal.aborted) return route.fallback();
    const allow = await decisions.decide(action, hit ? 'Sensitive' : 'Clean', envelope.text, signal);
    // Allow same-document SPA navigation, but require the original document
    // and trusted origin to remain valid before forwarding the request.
    const currentDoc = (await health(page))?.document;
    const currentSite = platformFor(frame.url());

    if (allow && !signal.aborted && !page.isClosed() &&
        currentDoc === doc && currentSite?.origin === site.origin) {
      return route.fallback();
    }
    return route.abort('blockedbyclient');
  }
  await context.route(url => Boolean(platformFor(url.href)), route => intercept(route).catch(async (error) => {
    console.error('[DLP ROUTE ERROR]', error instanceof Error ? error.name : 'Unknown error');
    await route.abort('blockedbyclient').catch(() => {});
  }));
  const source = await readFile(script, 'utf8');
  await context.addInitScript({ content: source });
  // Restored tabs may have loaded before Chrome registered the document guard.
  // Reload those documents so interception runs before the site's event handlers.
  await Promise.all(context.pages().map(async page => {
    const href = page.url();
    if (!platformFor(href)) return;
    const status = await tabStatus(page);
    if (status.guarded || page.isClosed() || page.url() !== href) return;
    if (status.verification) {
      // Keep an in-progress human check in place. The normal guard still runs
      // here and the init script already covers the site's next document.
      await page.evaluate(source).catch(() => {});
      if (await health(page)) return;
    }
    if (!page.isClosed() && page.url() === href) await page.reload({waitUntil: 'commit', timeout: 20_000}).catch(() => {});
  }));
  return { get scans() { return scans; } };
}
