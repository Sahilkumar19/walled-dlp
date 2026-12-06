import { BrowserWindow, dialog } from 'electron';
import type { Notice } from '../dlp/decisions';

export async function confirmSharing(window: BrowserWindow, notice: Notice, signal: AbortSignal) {
  if (window.isDestroyed() || signal.aborted) return false;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
  const answer = await dialog.showMessageBox(window, {
    type: 'warning', title: 'Walled DLP', message: 'Sensitive content detected',
    detail: 'Walled DLP found WALLED_SENSITIVE in a ' + notice.kind.toLowerCase() + ' for ' + notice.platform + '.\n\n' +
      (notice.kind === 'File' ? 'File: ' : 'Prompt: ') + notice.detail + '\n\nContinue to share it with ' + notice.platform + '?',
    buttons: ['Cancel', 'Continue'], defaultId: 0, cancelId: 0, noLink: true, signal
  });
  return !signal.aborted && answer.response === 1;
}
