# Implementation plan

The assignment applies to ChatGPT and Perplexity inside a dedicated, persistent Chrome profile launched by the desktop app. Ordinary Chrome profiles are outside the protection boundary.

| Stage | Deliverable | Verification |
| --- | --- | --- |
| 1. Establish the checkout | Track the existing GitHub main branch, retain its license, and capture the PRD | Inspect Git status and remote history |
| 2. Prove the browser boundary | Start Chrome over a private Playwright pipe, install origin-scoped document hooks before navigation, identify editors, and intercept outgoing requests | Use real Chrome with synthetic pages and a loopback HTTP receiver. Inspect the public live landing pages where accessible |
| 3. Implement prompt decisions | Case-sensitive marker detection, native Cancel-default confirmation, bounded one-use approval, and separate platform adapters | Exercise cancel, retry, continue, changed content, streaming responses, and a direct request |
| 4. Implement file decisions | Hold file selection, paste and drop before delivery, inspect immutable snapshots, and pass through approved bytes | Compare bytes at the receiver. Exercise independent decisions in mixed batches, malformed files and OCR |
| 5. Integrate the desktop app | Electron lifecycle, native dialogs, a small protection dashboard, isolated profile, bounded metadata-only activity | Launch the desktop build and verify state, packaging and shutdown |
| 6. Record acceptance evidence | Reproducible run instructions, architecture, synthetic fixtures, automated tests, and a live two-site checklist | Report local evidence and outstanding live account checks separately |

The macOS build uses PDFKit, ImageIO and Vision in a separate scanner process so the installer can use the offline OCR provided by the OS. The browser and policy layers use strict TypeScript. The initial dashboard stays small while live-site compatibility is being established.
