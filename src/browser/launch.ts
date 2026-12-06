import { chromium } from 'playwright-core';
import { chmod, mkdir } from 'node:fs/promises';

export async function launchManaged(profile: string) {
  await mkdir(profile, { recursive: true, mode: 0o700 });
  await chmod(profile, 0o700);
  return chromium.launchPersistentContext(profile, {
    channel: 'chrome', headless: false, viewport: null, chromiumSandbox: true,
    serviceWorkers: 'block', args: ['--disable-session-crashed-bubble'],
    // The persistent profile must use Chrome's normal OS credential storage
    // across both manual sign-in and protected launches.
    ignoreDefaultArgs: ['--use-mock-keychain', '--password-store=basic']
  });
}
