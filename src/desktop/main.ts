import { app, BrowserWindow, ipcMain, Menu } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Session } from '../browser/session';
import { confirmSharing } from './confirmation';
import { Decisions } from '../dlp/decisions';

app.setName('Walled DLP');
const single = app.requestSingleInstanceLock();
let dashboard: BrowserWindow | undefined;
let session: Session | undefined;
let quitting = false;

function show() {
  if (dashboard?.isMinimized()) dashboard.restore();
  dashboard?.show();
  dashboard?.focus();
}

if (!single) app.quit();
else {
  app.on('second-instance', show);
  app.on('activate', show);
  app.whenReady().then(async () => {
    const file = join(__dirname, 'index.html');
    const trustedURL = pathToFileURL(file).href;
    dashboard = new BrowserWindow({
      title: 'Walled DLP', width: 900, height: 690, minWidth: 640, minHeight: 520, backgroundColor: '#f6f7f3',
      webPreferences: { preload: join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false }
    });
    dashboard.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    dashboard.webContents.on('will-navigate', event => event.preventDefault());
    dashboard.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    const decisions = new Decisions(async (notice, signal) =>
      dashboard ? confirmSharing(dashboard, notice, signal) : false);
    session = new Session(join(app.getPath('userData'), 'managed-chrome'), join(__dirname, 'document.js'),
      app.isPackaged ? join(process.resourcesPath, 'scanner') : join(__dirname, 'scanner'), decisions);

    ipcMain.handle('walled:dashboard', async (event, command: unknown) => {
      if (!dashboard || !session || event.sender !== dashboard.webContents || event.senderFrame !== event.sender.mainFrame ||
          event.senderFrame.url !== trustedURL) throw new Error('Invalid dashboard sender');
      const current = session;
      switch (command) {
        case 'status': break;
        case 'start': await current.run(() => current.start()); break;
        case 'stop': await current.run(() => current.stop()); break;
        case 'sign-in-chatgpt': await current.run(() => current.signIn('ChatGPT')); break;
        case 'sign-in-perplexity': await current.run(() => current.signIn('Perplexity')); break;
        case 'chatgpt': await current.run(() => current.open('ChatGPT')); break;
        case 'perplexity': await current.run(() => current.open('Perplexity')); break;
        default: throw new Error('Unknown dashboard command');
      }
      return current.snapshot();
    });
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]));
    await dashboard.loadFile(file);
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', event => {
    if (quitting || !session) return;
    event.preventDefault();
    quitting = true;
    const current = session;
    void current.run(() => current.stop()).finally(() => app.quit());
  });
}
