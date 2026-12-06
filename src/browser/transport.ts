import { sensitive, type Platform } from '../dlp/policy';

export type Envelope = { kind: 'prompt'; text: string } | { kind: 'unknown' | 'pass' };
const pass: Envelope = { kind: 'pass' };
const unknown: Envelope = { kind: 'unknown' };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function socketEnvelope(data: string): Envelope {
  // Engine.IO message / Socket.IO event, including optional acknowledgement ID.
  const packet = /^42\d*(\[.*\])$/s.exec(data);
  if (packet) {
    try {
      const args: unknown = JSON.parse(packet[1]);
      if (Array.isArray(args) && ['perplexity_ask', 'ask'].includes(args[0])) {
        const text = typeof args[1] === 'string' ? args[1] : args[1]?.query_str;
        return typeof text === 'string' ? { kind: 'prompt', text } : unknown;
      }
    } catch { return unknown; }
  }
  return sensitive(data) ? unknown : pass;
}

export function httpEnvelope(platform: Platform, url: URL, raw: string): Envelope {
  if (platform === 'ChatGPT' && url.origin === 'https://chatgpt.com' && url.pathname === '/unauth-mweb/conversation/updates') {
    const fields = new URLSearchParams(raw).getAll('prompt');
    return fields.length === 1 ? {kind:'prompt', text:fields[0].replace(/\r\n/g, '\n')} : unknown;
  }
  const chat = platform === 'ChatGPT' && url.origin === 'https://chatgpt.com' &&
    /^\/(?:backend-(?:anon|api)\/(?:f\/)?|unauth-mweb\/)conversation\/?$/.test(url.pathname);
  const pplx = platform === 'Perplexity' && url.origin === 'https://www.perplexity.ai' &&
    /^\/rest\/sse\/perplexity_ask\/?$/.test(url.pathname);
  if (!chat && !pplx) {
    if (platform === 'Perplexity' && url.pathname.startsWith('/socket.io/')) return socketEnvelope(raw);
    return pass;
  }
  try {
    const body: unknown = JSON.parse(raw);
    if (!record(body)) return unknown;
    if (pplx) {
      if (typeof body.query_str !== 'string') return unknown;
      const alternate = record(body.params) ? body.params.dsl_query : undefined;
      if (typeof alternate === 'string' && sensitive(alternate) && alternate !== body.query_str) return unknown;
      return { kind: 'prompt', text: body.query_str };
    }
    if (!Array.isArray(body.messages)) return ['continue', 'variant'].includes(String(body.action)) && !sensitive(raw) ? pass : unknown;
    const message = body.messages.findLast((item: unknown) => record(item) && record(item.author) && item.author.role === 'user');
    if (!record(message) || !record(message.content) || !Array.isArray(message.content.parts)) return unknown;
    const parts: string[] = [];
    for (const part of message.content.parts) {
      if (typeof part === 'string') parts.push(part);
      else if (record(part) && typeof part.text === 'string') parts.push(part.text);
      else if (!record(part) || part.content_type !== 'image_asset_pointer') return unknown;
    }
    return { kind: 'prompt', text: parts.join('\n') };
  } catch { return unknown; }
}
