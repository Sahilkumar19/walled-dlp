# Architecture overview

Walled DLP is an Electron desktop app. Its main process owns the confirmation dialog, the policy decisions and a dedicated Google Chrome session. It uses Playwright over a private DevTools pipe to install checks on ChatGPT and Perplexity. The websites run in Chrome, and inspection runs locally on the Mac.

```mermaid
flowchart TD
  Dashboard[Desktop dashboard] -->|Start or stop session| Main[Electron main process]
  Chrome[Managed Chrome tab] -->|Held prompt or file bytes| Main
  Main -->|PDF or image bytes| Scanner[Local PDFKit and Vision helper]
  Scanner -->|Scan result| Main
  Main -->|Marker found| Dialog[Native Cancel / Continue dialog]
  Dialog -->|User decision| Main
  Main -->|Allow or block| Chrome
  Chrome -->|Released prompt or attachment| Site[ChatGPT or Perplexity]
```

## How a prompt is sent

1. A script installed at document start recognizes the site's prompt box and Send button. It listens for Enter, clicks and form submissions. If the draft contains `WALLED_SENSITIVE`, the script stops the submission before the site's handler runs and sends the draft to Electron for review.
2. Electron queues a native dialog with **Cancel** selected by default. Cancel keeps the draft available to edit. Continue rechecks the tab, document, URL and draft, then replays the original action once. A changed draft requires a fresh review.
3. A second check inspects the outgoing user turn on known HTTP routes and supported Perplexity Socket.IO messages. The matching request can consume its approval once within 12 seconds. The approval is tied to the tab, document, destination origin and hash of the prompt. A sensitive request arriving directly at a supported transport requires a decision of its own. An unreadable prompt payload on a known submit route is blocked.

The site adapters and request parsers define which editors, buttons and message formats the app recognizes. [Site adapters](../src/adapters) · [Document handlers](../src/browser/document.ts) · [Request enforcement](../src/browser/enforce.ts) · [Message parsers](../src/browser/transport.ts)

## How a file is attached

The app holds the file selection before the website can start an upload. For a file picker it uses a separate file input. For drag-and-drop and paste it intercepts the file-bearing event. Each file is read into memory and inspected independently.

| File | How the app looks for the marker |
| --- | --- |
| TXT | Decodes UTF-8 or byte-order-marked UTF-16, then searches for the exact marker. |
| PDF | Reads embedded text with PDFKit and renders every page for Apple Vision OCR, including scanned pages. |
| PNG, JPEG, WebP | Runs Vision OCR locally on a supported single-frame image. |

Clean files pass automatically. A marker opens the native dialog for that file. Only files that pass review are delivered to the site, using the same bytes that were scanned. A canceled, unreadable or over-limit file is withheld. This also covers sites that upload an attachment immediately upon selection. [File handlers](../src/browser/files.ts) · [Scanner](../src/dlp/scanner.ts) · [Native PDF and OCR helper](../native/Scanner.m)

## Display, session and privacy

- **Response color.** A stylesheet targets assistant responses, including text added while streaming, and colors them green (`#16A34A`). It excludes user messages and editors. Navigation refreshes the rules.
- **Session status.** The dashboard reports **Protected** when request interception is installed and each listed tab has an active document guard and a visible, recognized editor. At startup, restored tabs normally reload to install the guard. On a recognized verification page, the app first installs the guard in place so the user can finish the site’s check. The dashboard shows **Browser verification required** and updates when the editor returns.
- **Sign-in.** The setup window uses ordinary Chrome with protection paused. **Finish sign-in** relaunches protected Chrome with the same dedicated profile. Chrome manages the credentials and cookies.
- **Privacy and scope.** The sandboxed dashboard exposes a small set of commands. Electron checks the sender, and the page binding validates the origin, frame and document. The activity list holds up to 60 in-memory entries containing metadata only. Coverage applies to supported actions in the managed top-level tabs. Changes to site markup or request formats can require an adapter update. [Compatibility tests and limits](TESTING.md)
