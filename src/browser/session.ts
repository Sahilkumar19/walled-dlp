import type { BrowserContext } from 'playwright-core';
import { access, constants } from 'node:fs/promises';
import { Decisions } from '../dlp/decisions';
import { adapters, platformFor, type Platform } from '../dlp/policy';
import { tabStatus, installEnforcement } from './enforce';
import { launchManaged } from './launch';
import { openSignIn } from './sign-in';

type State = 'Stopped' | 'Initializing' | 'Protected' | 'Degraded' | 'Error';
export class Session {
  private context?: BrowserContext;
  private setup?: Awaited<ReturnType<typeof openSignIn>>;
  private guard?: Awaited<ReturnType<typeof installEnforcement>>;
  private state: State = 'Stopped';
  private note = 'Start a dedicated Chrome session to review prompts and uploads.';
  private serial: Promise<unknown> = Promise.resolve();
  constructor(private profile: string, private script: string, private scanner: string, private decisions: Decisions) {}

  run(operation: () => Promise<void>) {
    const next = this.serial.then(operation);
    this.serial = next.catch(() => {});
    return next;
  }
  async signIn(platform: Platform) {
    if (this.context || this.setup) return;
    try {
      const setup = await openSignIn(this.profile, platform);
      this.setup = setup;
      this.state = 'Stopped';
      this.note = 'Protection is paused. Sign in to ' + platform + ' in ordinary Chrome, then select Finish sign-in.';
      void setup.closed.then(() => {
        if (this.setup !== setup) return;
        this.setup = undefined;
        this.note = 'Sign-in window closed. Start a session to enable protection.';
      });
    } catch {
      this.state = 'Error';
      this.note = 'Could not open Google Chrome for account sign-in.';
    }
  }
  async start() {
    if (this.context) return;
    const first = this.setup?.platform ?? 'ChatGPT';
    if (this.setup) {
      const setup = this.setup;
      try { await setup.close(); }
      catch {
        this.note = 'Quit the dedicated sign-in Chrome window, then start protection.';
        return;
      }
      this.setup = undefined;
    }
    this.state = 'Initializing';
    this.note = 'Connecting to Chrome and installing protection.';
    try {
      await access(this.scanner, constants.X_OK);
      const context = await launchManaged(this.profile);
      this.context = context;
      context.once('close', () => {
        if (this.context !== context) return;
        this.context = undefined;
        this.guard = undefined;
        this.state = 'Degraded';
        this.note = 'Chrome disconnected. Start a new protected session.';
      });
      this.guard = await installEnforcement(context, this.script, this.scanner, this.decisions);
      this.note = 'Waiting for a supported editor.';
      await this.open(first);
    } catch {
      await this.stop();
      this.state = 'Error';
      this.note = 'Could not start protection. Check Google Chrome, the scanner build and the dedicated profile.';
    }
  }
  async open(name: Platform) {
    const site = adapters.find(adapter => adapter.name === name);
    if (!site || !this.context || !this.guard) return;
    const existing = this.context.pages().find(page => platformFor(page.url())?.name === name);
    if (existing) { await existing.bringToFront(); return; }
    const page = this.context.pages().find(page => page.url() === 'about:blank') ?? await this.context.newPage();
    await page.bringToFront();
    await page.goto(site.origin, { waitUntil: 'commit', timeout: 20_000 }).catch(() => {
      this.note = 'Page could not load. Check your connection and reload.';
    });
  }
  async stop() {
    const context = this.context;
    const setup = this.setup;
    this.setup = undefined;
    this.context = undefined;
    this.guard = undefined;
    this.state = 'Stopped';
    this.note = 'Protection is stopped. Your dedicated Chrome profile is saved.';
    if (context) await context.close().catch(() => {});
    if (setup) await setup.close().catch(() => {});
  }
  async snapshot() {
    const context = this.context;
    const pages = context?.pages().filter(page => platformFor(page.url())) ?? [];
    const monitored = await Promise.all(pages.map(async page => ({
      name: platformFor(page.url())!.name, ...await tabStatus(page)
    })));
    let state = this.state;
    let note = this.note;
    if (context && this.guard && this.context === context) {
      if (!monitored.length) { state = 'Initializing'; note = 'Open ChatGPT or Perplexity to begin.'; }
      else if (monitored.some(tab => tab.verification)) { state = 'Degraded'; note = 'Complete the browser verification in the managed Chrome tab. This dashboard updates when the prompt box is ready.'; }
      else if (monitored.some(tab => !tab.ready)) { state = 'Degraded'; note = 'Waiting for a supported prompt box. If the prompt box is already visible, reload that managed tab.'; }
      else { state = 'Protected'; note = 'The document guard and prompt request filter are active in the listed tabs.'; }
    }
    return { state, note, signingIn: this.setup?.platform ?? null, connected: Boolean(this.context), monitored, counts: this.decisions.counts,
      scans: this.guard?.scans ?? 0, pending: this.decisions.pending, history: this.decisions.history };
  }
}
export type Snapshot = Awaited<ReturnType<Session['snapshot']>>;
