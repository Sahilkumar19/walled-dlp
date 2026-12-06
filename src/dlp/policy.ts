import { chatgpt } from '../adapters/chatgpt';
import { perplexity } from '../adapters/perplexity';

export const adapters = [chatgpt, perplexity] as const;
export type Platform = typeof adapters[number]['name'];
export const MARKER = 'WALLED_SENSITIVE';
export const MAX_BYTES = 8 * 1024 * 1024;
export const MAX_PROMPT = 2 * 1024 * 1024;
export const sensitive = (value: string) => value.includes(MARKER);

export function platformFor(url: string) {
  try {
    const origin = new URL(url).origin;
    return adapters.find(site => site.origin === origin);
  } catch { return undefined; }
}

export function preview(text: string) {
  const start = Math.max(0, text.indexOf(MARKER) - 36);
  return (start ? '…' : '') + text.slice(start, start + 120);
}
