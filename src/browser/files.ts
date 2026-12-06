import { MAX_BYTES } from '../dlp/policy';
import type { Reply, Review } from './bridge';

const block = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };

export function guardFiles(review: (request: Review) => Promise<Reply>, notify: (message: string) => void) {
  const replay = new WeakSet<Event>();
  const staged = new WeakSet<HTMLInputElement>();
  const active = new WeakSet<HTMLInputElement>();
  const nativePicker = HTMLInputElement.prototype.showPicker;

  function deliver(target: EventTarget, event: Event) {
    replay.add(event);
    target.dispatchEvent(event);
  }
  async function inspect(files: File[]) {
    const approved = new DataTransfer();
    if (files.length > 16 || files.reduce((total, file) => total + file.size, 0) > MAX_BYTES * 4) {
      notify((await review({ type: 'failure', reason: 'file-limit' })).message || 'Selection exceeds inspection limits.');
      return approved;
    }
    for (const file of files) {
      if (file.size > MAX_BYTES) {
        notify((await review({ type: 'failure', reason: 'file-limit' })).message || 'File exceeds inspection limit.');
        continue;
      }
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const chunks: string[] = [];
        for (let i = 0; i < bytes.length; i += 16384) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 16384)));
        const reply = await review({ type: 'file', name: file.name, data: btoa(chunks.join('')) });
        if (reply.allow) approved.items.add(new File([bytes], file.name, { type: file.type, lastModified: file.lastModified }));
        else notify(reply.message || 'Upload canceled.');
      } catch { notify((await review({ type: 'failure', reason: 'file-read' })).message || 'File could not be inspected.'); }
    }
    return approved;
  }
  function select(input: HTMLInputElement) {
    if (active.has(input) || input.disabled) return;
    const proxy = document.createElement('input');
    proxy.type = 'file';
    proxy.multiple = input.multiple;
    proxy.accept = input.accept;
    staged.add(proxy);
    const location = window.location.href;
    active.add(input);
    proxy.oncancel = () => { active.delete(input); deliver(input, new Event('cancel', { bubbles: true })); };
    proxy.onchange = async () => {
      try {
        const approved = await inspect(Array.from(proxy.files ?? []));
        if (location !== window.location.href || !approved.files.length) return;
        input.files = approved.files;
        deliver(input, new Event('input', { bubbles: true, composed: true }));
        deliver(input, new Event('change', { bubbles: true }));
      } finally { active.delete(input); }
    };
    try { nativePicker.call(proxy); } catch { active.delete(input); notify('Use the attachment button to select files.'); }
  }
  // Chrome opens a native picker for a private, detached input. Site handlers only
  // receive the reconstructed, independently approved FileList.
  window.addEventListener('click', event => {
    const input = event.composedPath()[0];
    if (input instanceof HTMLInputElement && input.type === 'file' && !staged.has(input)) {
      block(event);
      select(input);
    }
  }, true);
  // Detached inputs are common in upload widgets and do not bubble to window.
  const nativeClick = HTMLElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file' && !staged.has(this)) return select(this);
    nativeClick.call(this);
  };
  HTMLInputElement.prototype.showPicker = function () {
    if (this.type === 'file' && !staged.has(this)) return select(this);
    nativePicker.call(this);
  };
  for (const type of ['input', 'change']) window.addEventListener(type, event => {
    const input = event.composedPath()[0];
    if (input instanceof HTMLInputElement && input.type === 'file' && !replay.has(event)) {
      block(event);
      input.value = '';
      notify('Unreviewed selection blocked. Use the attachment button.');
    }
  }, true);

  for (const type of ['drop', 'paste'] as const) window.addEventListener(type, event => {
    if (replay.has(event)) return;
    const transfer = event instanceof DragEvent ? event.dataTransfer : (event as ClipboardEvent).clipboardData;
    if (!transfer || (!transfer.types.includes('Files') && !transfer.files.length)) return;
    block(event);
    const files = Array.from(transfer.files);
    const target = event.composedPath()[0];
    const href = location.href;
    if (!files.length || [...transfer.items].some(item => item.webkitGetAsEntry?.()?.isDirectory)) {
      notify('Folder uploads are blocked. Attach individual files.');
      return;
    }
    void inspect(files).then(approved => {
      if (location.href !== href || !approved.files.length || !(target instanceof Node) || !target.isConnected) return;
      const options = { bubbles: true, cancelable: true, composed: true };
      const next = type === 'paste' ? new ClipboardEvent(type, { ...options, clipboardData: approved }) :
        new DragEvent(type, { ...options, dataTransfer: approved });
      deliver(target, next);
    });
  }, true);
  if (typeof Clipboard !== 'undefined' && typeof Clipboard.prototype.read === 'function') {
    Clipboard.prototype.read = async () => {
      const result = await review({ type: 'failure', reason: 'clipboard-read' });
      notify(result.message || 'Paste the file into the editor to review it.');
      throw new DOMException('Use the reviewed paste interaction', 'NotAllowedError');
    };
  }
  if ('showOpenFilePicker' in window) {
    Object.defineProperty(window, 'showOpenFilePicker', { configurable: true, value: async () => {
      const result = await review({ type: 'failure', reason: 'unsupported-picker' });
      notify(result.message || 'Use the standard attachment control.');
      throw new DOMException('Unsupported file picker', 'AbortError');
    } });
  }
}
