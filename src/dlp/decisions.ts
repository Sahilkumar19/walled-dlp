import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { preview, type Platform } from './policy';

export type Verdict = 'Clean' | 'Sensitive' | 'Unscannable';
export type Action = { platform: Platform; kind: 'Prompt' | 'File' };
export type Notice = Action & { detail: string };
export type Activity = Action & { time: number; result: Verdict; allowed: boolean; duration: number; reason?: string };

export class Decisions {
  private queue: Promise<unknown> = Promise.resolve();
  readonly history: Activity[] = [];
  readonly counts = { inspected: 0, sensitive: 0, approved: 0, blocked: 0 };
  pending = 0;

  constructor(private confirm: (notice: Notice, signal: AbortSignal) => Promise<boolean>) {}

  async decide(action: Action, verdict: Verdict, detail: string, signal: AbortSignal, started = performance.now()) {
    let allowed = verdict === 'Clean';
    if (verdict === 'Sensitive') {
      this.pending++;
      const next = this.queue.then(async () => {
        if (signal.aborted) return false;
        return this.confirm({ ...action, detail: action.kind === 'Prompt' ? preview(detail) : detail }, signal);
      });
      this.queue = next.catch(() => false);
      try { allowed = await next; } catch { allowed = false; } finally { this.pending--; }
    }
    allowed = allowed && !signal.aborted;
    this.counts.inspected++;
    if (verdict === 'Sensitive') this.counts.sensitive++;
    if (allowed && verdict === 'Sensitive') this.counts.approved++;
    if (!allowed) this.counts.blocked++;
    this.history.unshift({ ...action, time: Date.now(), result: verdict, allowed, duration: Math.round(performance.now() - started),
      ...(verdict === 'Unscannable' ? { reason: detail } : {}) });
    this.history.length = Math.min(this.history.length, 60);
    return allowed;
  }
}

type Grant = { document: string; location: string; digest: string; expires: number };
const digest = (text: string) => createHash('sha256').update(text).digest('hex');
export class Approvals<T extends object> {
  private grants = new WeakMap<T, Grant>();
  constructor(private now = Date.now) {}
  issue(tab: T, document: string, location: string, prompt: string) {
    this.grants.set(tab, { document, location, digest: digest(prompt), expires: this.now() + 12_000 });
  }
  clear(tab: T) { this.grants.delete(tab); }
  consume(tab: T, document: string, location: string, prompt: string) {
    const grant = this.grants.get(tab);
    if (!grant) return false;
    this.clear(tab);
    return grant.expires > this.now() && grant.document === document && grant.location === location && grant.digest === digest(prompt);
  }
}
