import { platformFor, sensitive } from '../dlp/policy';
import type { Reply, Review } from './bridge';
import { guardFiles } from './files';
import { socketEnvelope } from './transport';

function install() {
  const adapter = platformFor(location.href);
  if (!adapter || window.top !== window || window.__walledHealth) return;
  const id = crypto.randomUUID();
  const editorSelector = adapter.editors.join(',');
  const sendSelector = adapter.send.join(',');
  const labels: readonly string[] = adapter.sendLabels;
  type Attempt = { editor: HTMLElement; target: HTMLElement; text: string; href: string; type: string };
  let pending: Attempt | undefined;
  let armed = false;
  let inGesture = false;
  let banner: HTMLElement | undefined;
  let dismiss: ReturnType<typeof setTimeout>;
  function notify(message: string) {
    if (!document.body) return;
    banner?.remove();
    clearTimeout(dismiss);
    banner = document.createElement('div');
    banner.setAttribute('role', 'status');
    banner.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#18332a;color:white;padding:12px 18px;border-radius:9px;font:14px system-ui;z-index:2147483647;pointer-events:none';
    banner.textContent = 'Walled DLP · ' + message;
    document.body.append(banner);
    dismiss = setTimeout(() => banner?.remove(), 4500);
  }
  async function review(input: Review): Promise<Reply> {
    try { return await window.__walledReview(id, input); }
    catch { return { allow: false, message: 'Protection unavailable. Action blocked.' }; }
  }
  const visible = (el: HTMLElement) => el.checkVisibility({visibilityProperty:true}) && el.getClientRects().length > 0;
  function editorFor(element: Element) {
    const near = element.closest(editorSelector);
    if (near instanceof HTMLElement && visible(near)) return near;
    const scope = element.closest('form,[data-message-author-role="user"]');
    const local = scope && Array.from(scope.querySelectorAll<HTMLElement>(editorSelector)).filter(visible);
    const editors = local?.length ? local : Array.from(document.querySelectorAll<HTMLElement>(editorSelector)).filter(visible);
    return editors.find(editor => editor.contains(document.activeElement)) ?? editors.at(-1);
  }
  const read = (editor: HTMLElement) => editor instanceof HTMLTextAreaElement || editor instanceof HTMLInputElement ? editor.value : editor.innerText;
  window.__walledArm = (doc, text) => {
    if (doc !== id || !pending || pending.text !== text || !pending.editor.isConnected || !pending.target.isConnected ||
        pending.href !== location.href || read(pending.editor) !== text) return null;
    armed = true;
    return pending.target;
  };
  function handler(event: Event) {
    const target = event.composedPath()[0];
    if (!(target instanceof Element)) return;
    if (inGesture) return; // Default form submission nested inside the approved browser gesture.
    if (armed && pending && event.type === pending.type && pending.target.contains(target) && event.isTrusted) {
      armed = false;
      if (pending.href === location.href && read(pending.editor) === pending.text) {
        inGesture = true;
        setTimeout(() => { inGesture = false; }, 0);
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      void review({type:'revoke'});
      notify('The draft changed. Submit it again for review.');
      return;
    }
    const editor = editorFor(target);
    if (!editor) return;
    const button = target.closest<HTMLElement>('button,[role="button"]');
    if (event instanceof KeyboardEvent) {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing || !editor.contains(target)) return;
    } else if (event.type === 'click') {
      if (!button || !(button.matches(sendSelector) || labels.includes(button.innerText.trim()) ||
          (button.matches('button[type="submit"]') && button.closest('form')?.contains(editor)))) return;
    }
    const text = read(editor);
    if (!sensitive(text) && !pending) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (pending) return;
    const key = event instanceof KeyboardEvent ? event : null;
    // Some responsive composers reserve Enter for their own multiline behavior.
    // Use their enabled Send control for plain Enter where one is available.
    const scope = editor.closest('form,[data-message-author-role="user"]') ?? document;
    const sendButton = key && !key.ctrlKey && !key.metaKey && !key.altKey
      ? Array.from(scope.querySelectorAll<HTMLElement>(sendSelector)).find(el => visible(el) && !el.matches(':disabled,[aria-disabled="true"]'))
      : undefined;
    const gesture = sendButton || event.type === 'click' ? 'click' : key ? 'enter' : 'submit';
    const element = sendButton ?? (event.type === 'click' ? button : key ? editor : target);
    if (!(element instanceof HTMLElement)) return;
    pending = { editor, target:element, text, href:location.href, type:sendButton ? 'click' : event.type };
    void review({
      type:'prompt', text, gesture,
      ctrl:Boolean(key?.ctrlKey), meta:Boolean(key?.metaKey), alt:Boolean(key?.altKey)
    }).then(reply => {
      if (!reply.allow) notify(reply.message || 'Prompt canceled. You can edit and retry.');
    }).finally(() => { pending = undefined; armed = false; });
  }
  for (const type of ['click','keydown','submit']) window.addEventListener(type, handler, true);
  guardFiles(review, notify);

  // Install styling for the document regardless of any sharing decision. CSS
  // also matches new turns and descendants as the site streams and hydrates them.
  const sheet = new CSSStyleSheet();
  const { responses, conversation } = adapter;
  const excludedRegions = [
    '[data-message-author-role="user"]', '[data-message-role="user"]', '[data-turn="user"]', '[data-turn-role="user"]', '[data-testid="user-message"]',
    '[class~="group/user-bubble"]', '[data-message-bubble="user"]', '[data-author="user"]', 'form', '[contenteditable="true"]', 'button', '[role="toolbar"]'
  ];
  const exclude = ':not(:is(' + excludedRegions.map(selector => selector + ', ' + selector + ' *').join(', ') + '))';
  function style() {
    const selectors = conversation.path.test(location.pathname) ? [...responses, ...conversation.responses] : responses;
    const root = ':is(' + selectors.join(',') + ')' + exclude;
    sheet.replaceSync(root + ', ' + root + ' :is(p,span,div,li,strong,em,code,pre,a,blockquote,td,th,h1,h2,h3,h4,h5,h6)' + exclude + ' { color: #16a34a !important; }');
    if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  style();
  window.addEventListener('pageshow', style);
  (window as Window & { navigation?: EventTarget }).navigation?.addEventListener('navigatesuccess', style);

  if (adapter.name === 'Perplexity') {
    const send = WebSocket.prototype.send;
    const queues = new WeakMap<WebSocket, Promise<void>>();
    WebSocket.prototype.send = function(data) {
      const url = new URL(this.url);
      if (!(url.hostname === 'perplexity.ai' || url.hostname.endsWith('.perplexity.ai')) || !url.pathname.includes('socket.io')) return send.call(this, data);
      const packet = typeof data === 'string' ? socketEnvelope(data) : { kind: 'unknown' } as const;
      const previous = queues.get(this);
      if (!previous && packet.kind === 'pass') return send.call(this, data);
      const next = (previous ?? Promise.resolve()).then(async () => {
        const reply = packet.kind === 'pass' ? { allow: true } : await review(packet.kind === 'prompt'
          ? { type: 'socket', text: packet.text } : { type: 'failure', reason: 'unsupported-socket' });
        if (reply.allow && this.readyState === WebSocket.OPEN) send.call(this, data);
        if (!reply.allow) notify(reply.message || 'Message blocked.');
      }).catch(() => notify('Socket transmission failed.'));
      queues.set(this, next);
      void next.finally(() => { if (queues.get(this) === next) queues.delete(this); });
    };
  }
  window.__walledHealth = () => ({ document: id, editor: Array.from(document.querySelectorAll<HTMLElement>(editorSelector)).some(visible) });
}
install();
