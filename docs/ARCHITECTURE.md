# Architecture

Electron owns the dashboard, native confirmations and Chrome lifecycle. Playwright launches the user's installed Chrome with a dedicated persistent profile over a private DevTools pipe. Websites run in Chrome. Browser control, file scanning and policy decisions run on the Mac.

```mermaid
flowchart LR
  UI[Sandboxed dashboard] -->|Allowlisted IPC| Main[Electron main process]
  Main -->|Private pipe| Chrome[Managed Google Chrome]
  Chrome -->|Origin and document checked| Policy[Policy and decision queue]
  Policy --> Sheet[Native macOS confirmation]
  Policy -->|Immutable bytes| Scanner[PDFKit and Vision helper]
  Main -->|Metadata only| UI
  Chrome -->|Released action| Site[ChatGPT or Perplexity]
```

For identity providers that require a human-operated browser, the stopped dashboard offers a sign-in action. It starts ordinary Chrome in the same dedicated profile without DevTools or instrumentation. The dashboard explicitly reports that protection is paused. Finish sign-in closes only that setup process and relaunches the protected browser. Both launches use the normal macOS keychain. Setup requests a clean macOS application quit so Chrome can flush its profile before the protected launch. Chrome retains the authenticated session. The app never reads or transfers credentials or cookies.

## Interception

The browser context receives the document-start script and request routes before the app opens a protected website. New tabs and reloads inherit the hooks. The script checks the exact origin and main frame before modifying the document. Each site adapter declares editor, submit and response selectors independently. A sheet closure or native dialog error resolves to Cancel.

Sensitive keyboard, click and form submissions are suppressed synchronously. The page snapshots the draft, requests a decision and checks the original editor and URL again. Playwright delivers a trusted Chrome gesture to the held control for a single replay. Shift+Enter retains its ordinary multiline behavior. Clean submissions use the normal handlers. The HTTP interceptor parses recognized ChatGPT JSON conversations, URL-encoded public-chat forms and Perplexity JSON ask bodies and inspects the submitted user turn separately from history. Recognized Perplexity Socket.IO text frames are serialized in send order. Unrecognized payloads at a known prompt endpoint are blocked.

A DOM approval is bound to the page object, document identifier, destination origin and SHA-256 of the prompt. The request filter consumes it once within 12 seconds. A matching request continues with its original bytes. A sensitive prompt arriving directly at the known transport receives its own decision. Cross-document navigation, page closure and the two-minute review deadline invalidate pending work. Network-only cancellation can leave a website's optimistic UI in an error state.

```mermaid
flowchart TD
  A[Attempted action] --> I[Inspect locally]
  I -->|Clean| R[Release original content]
  I -->|Marker present| D[Queued native decision]
  I -->|Incomplete scan| B[Block and record category]
  D -->|Cancel or timeout| B
  D -->|Continue| V[Verify document and action]
  V -->|Still current| R
  V -->|Stale| B
```

## Attachments

The instrumentation redirects ordinary file-input clicks and `showPicker()` to a private, detached file input. Chrome displays its native picker. The site's input stays empty during review. Paste and drop handlers stop file-bearing events synchronously. Each selected file is read once, bounded, then scanned. The same byte array creates the approved browser File, preserving filename, type and modification time. Approved files are delivered through one change sequence or one replayed transfer event. Rejected files are excluded individually. Directory drops and the file-handle picker are blocked with feedback.

Text uses strict local decoding. PDF and image work runs in a separate native process with a deadline. PDFKit extracts embedded text and Core Graphics renders each page at 180 dpi. Vision performs local OCR on all rendered pages and supported images. A failed page makes the entire document unscannable. This macOS implementation uses system frameworks in place of the PRD's proposed PDF.js and Tesseract.js dependencies. It needs no downloaded OCR language packs.

## Response styling and health

A document-scoped constructed stylesheet targets assistant responses. CSS cascades to streamed and historical content. The Perplexity prose fallback is enabled on conversation routes. Explicit user-message and editor selectors are excluded. New documents reinstall the sheet, and in-document navigation refreshes route-specific rules.

The dashboard polls the main process for the managed connection and per-tab guard/editor readiness. A missing editor, challenge screen or browser disconnect changes the state. Closing the desktop app closes its managed browser. Reopening the session reuses only its dedicated profile.

## Trust boundaries

The dashboard uses a restrictive CSP, context isolation, renderer sandboxing and disabled Node integration. Its preload exposes a small command interface. The main process verifies the sender and its local document URL. The web-page binding validates origin, frame, document, payload type and size. It accepts file bytes and exposes no filesystem path, general-purpose command or shell operation. Logs exclude content. The managed profile directory has owner-only permissions.

Ordinary site use is the supported threat model. Page instrumentation does not defend against hostile page code or deliberate developer-tools bypass. Cross-origin embedded apps, browser extensions in other profiles, unknown transports and direct file-handle APIs are outside the demonstrated coverage. The compatibility results and live verification gaps are recorded in [TESTING.md](TESTING.md).
