import { spawn } from 'node:child_process';
import { extname } from 'node:path';
import { MAX_BYTES, MARKER, sensitive } from './policy';
import type { Verdict } from './decisions';

export type Scan = { result: Verdict; reason: string };
const failed = (reason: string): Scan => ({ result: 'Unscannable', reason });
const verdict = (hit: boolean): Scan => ({ result: hit ? 'Sensitive' : 'Clean', reason: '' });

export function decodeText(bytes: Buffer) {
  const utf16 = bytes.subarray(0, 2).toString('hex');
  const encoding = utf16 === 'fffe' ? 'utf-16le' : utf16 === 'feff' ? 'utf-16be' : 'utf-8';
  const decoded = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  if (/[\u0000-\u0008\u000e-\u001f]/.test(decoded)) throw Error('Invalid text');
  return decoded;
}

function detect(bytes: Buffer) {
  const head = bytes.subarray(0, 12);
  if (head.toString('ascii', 0, 5) === '%PDF-') return 'pdf';
  if (head.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (head.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpeg';
  if (head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return 'txt';
}

export async function scanFile(name: string, bytes: Buffer, binary: string, signal: AbortSignal): Promise<Scan> {
  if (signal.aborted || bytes.length > MAX_BYTES) return failed('Scan canceled or size limit exceeded');
  const ext = extname(name).slice(1).toLowerCase().replace(/^jpg$/, 'jpeg');
  const format = detect(bytes);
  if (format !== ext) return failed('Unsupported format or file signature mismatch');
  if (format === 'txt') {
    try { return verdict(sensitive(decodeText(bytes))); } catch { return failed('Invalid text encoding'); }
  }
  return new Promise(resolve => {
    const proc = spawn(binary, [format, MARKER], { stdio: ['pipe', 'pipe', 'ignore'] });
    let output = '';
    let timedOut = false;
    const stop = () => { proc.kill('SIGKILL'); };
    const timeout = setTimeout(() => { timedOut = true; stop(); }, 45_000);
    signal.addEventListener('abort', stop, { once: true });
    if (signal.aborted) stop();
    proc.stdout.on('data', chunk => {
      output += chunk.toString('ascii');
      if (output.length > 64) stop();
    });
    proc.stdin.on('error', () => {}); // A failed or canceled helper can close its pipe first.
    proc.on('error', () => resolve(failed('Scanner unavailable')));
    proc.on('close', code => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', stop);
      if (code === 0 && !signal.aborted && /^(CLEAN|SENSITIVE)\n$/.test(output)) resolve(verdict(output.trim() === 'SENSITIVE'));
      else resolve(failed(timedOut ? 'Inspection timed out' : 'Incomplete extraction, locked or damaged file, or resource limit'));
    });
    proc.stdin.end(bytes);
  });
}
