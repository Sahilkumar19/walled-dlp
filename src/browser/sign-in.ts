import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmod, mkdir } from 'node:fs/promises';
import { promisify } from 'node:util';
import { adapters, type Platform } from '../dlp/policy';

const quitApplication = `function run(args) {
  ObjC.import('AppKit');
  for (let attempt = 0; attempt < 40; attempt++) {
    const app = $.NSRunningApplication.runningApplicationWithProcessIdentifier(Number(args[0]));
    if (app && app.isFinishedLaunching) return app.terminate;
    $.NSThread.sleepForTimeInterval(0.1);
  }
  return false;
}`;

// An ordinary Chrome process has no automation connection. A macOS Quit
// request lets it finish writing its own profile before the protected launch.
export async function openSetupChrome(profile: string, url: string) {
  await mkdir(profile, { recursive: true, mode: 0o700 });
  await chmod(profile, 0o700);
  const child = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
    '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--new-window', url
  ], { stdio: 'ignore' });
  const closed = new Promise<void>(resolve => { child.once('close', () => resolve()); });
  await once(child, 'spawn');
  return {
    closed,
    async close() {
      if (child.exitCode === null && child.signalCode === null && child.pid) {
        await promisify(execFile)('/usr/bin/osascript', ['-l', 'JavaScript', '-e', quitApplication, String(child.pid)], {timeout:5000});
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([closed, new Promise<void>((_,reject) => {
          timer = setTimeout(() => reject(Error('Finish quitting the sign-in window')), 8000);
        })]);
      } finally { clearTimeout(timer); }
    }
  };
}

export async function openSignIn(profile: string, name: Platform) {
  const site = adapters.find(adapter => adapter.name === name);
  if (!site) throw new Error('Unknown sign-in destination');
  return { platform:name, ...await openSetupChrome(profile,site.origin) };
}
