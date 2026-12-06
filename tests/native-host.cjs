require('./load.cjs');
const { app, BrowserWindow } = require('electron');
const { confirmSharing } = require('../src/desktop/confirmation.ts');
app.whenReady().then(async () => {
  const window = new BrowserWindow({ width: 420, height: 220, title: 'Walled DLP native dialog test' });
  await window.loadURL('about:blank');
  const control = new AbortController();
  setTimeout(() => control.abort(), 800);
  const allow = await confirmSharing(window, { platform:'ChatGPT', kind:'Prompt', detail:'Synthetic WALLED_SENSITIVE' }, control.signal);
  app.exit(!allow && control.signal.aborted ? 0 : 1);
}).catch(() => app.exit(1));
