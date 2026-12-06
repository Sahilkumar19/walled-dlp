# Walled DLP

Walled DLP is a standalone macOS app for using ChatGPT and Perplexity in a dedicated Google Chrome window. Before you send a prompt or attach a file, it checks locally for the exact, case-sensitive marker `WALLED_SENSITIVE`. A match opens a macOS **Cancel / Continue** dialog. AI responses appear in green. The app runs without a browser extension.

## Set up on a new Mac

The public repository distributes the source. The verified setup is an Apple Silicon Mac running macOS 15.6. The scanner uses macOS frameworks, and this project currently targets macOS.

1. Install Google Chrome in `/Applications` and Node.js 22.12 or newer with npm.
2. Install the Xcode Command Line Tools if needed. Run `xcode-select --install` in Terminal and wait for the installer to finish. They provide Git and the compiler for the local PDF and image scanner.
3. Run the following commands in Terminal. The first launch needs internet access to download dependencies and the Electron runtime.

   ```sh
   git clone https://github.com/Sahilkumar19/walled-dlp.git
   cd walled-dlp
   npm ci
   npm start
   ```

`npm start` builds the scanner and opens the **Protection overview** dashboard. For later launches, run `npm start` from the same folder. If you already have a compatible **Walled DLP.app** bundle, open it from Finder and continue below. The bundle includes Electron and the scanner. Google Chrome must also be installed.

## Start a protected session

1. Click **Start session**. Walled DLP opens ChatGPT in its dedicated Chrome window. Click **Open ↗** beside Perplexity to open that site too. Protection applies to the tabs at `https://chatgpt.com` and `https://www.perplexity.ai` in this window.
2. If a service requires an account for uploads, click **Stop session**, then **Sign in** beside that service. Sign in with your own account in the Chrome window that opens. On the dashboard, click **Finish sign-in**. Protection resumes in the same profile. Use the sign-in window only for account setup.
3. Wait for **Editor connected** beside the site and **Protected** on the dashboard. If the dashboard shows **Degraded** with the prompt box already visible, reload the affected managed tab. If the site displays a sign-in or verification screen, complete it first.
4. When finished, click **Stop session**. The app closes managed Chrome and keeps its profile for your next session.

## Try it on both sites

Use the synthetic files in [tests/fixtures](tests/fixtures). In the macOS file picker, press **⌘⇧G** and enter the path to the `tests/fixtures` folder inside your clone.

| Action | Expected behavior |
| --- | --- |
| Submit `What is a tide pool?` | The site receives the prompt directly. |
| Submit `Demo WALLED_SENSITIVE` and choose Cancel | The draft stays in the recognized editor. Retrying opens a fresh confirmation. |
| Choose Continue on the retry | The submission proceeds with the original text. |
| Attach `tests/fixtures/sensitive.txt`, `sensitive.pdf`, `scanned.pdf` or `sensitive.png` | The native sheet identifies the file and destination before the site receives the file. |
| Attach `tests/fixtures/clean.txt` or `clean.pdf` | The approved snapshot reaches the file input without a confirmation. |
| Attach `tests/fixtures/corrupt.pdf` | The failed inspection blocks delivery and shows an explanation. |
| Select `sensitive.txt`, `sensitive.pdf` and `sensitive.png` together. Choose Cancel for the TXT and Continue for the PDF and PNG. | Only the PDF and PNG appear as attachments. You can check the result in the draft before sending a message. |
| Read an assistant response | Supported answer containers and arriving text are colored `#16A34A`. |

The dashboard displays recent decisions, counters and scan status. **Approved** counts affirmative decisions on sensitive actions. **Inspected** includes clean and unscannable actions.

## Run tests or build a Finder app

From the project folder, run `npm run typecheck` and `npm test` to run the TypeScript checks and automated suite. The tests use disposable Chrome profiles, a local receiver and synthetic files. They need a graphical macOS session and run without a ChatGPT or Perplexity account.

To create a double-clickable app on Apple Silicon, quit the running dashboard and run the following commands.

```sh
npm run package
open "release/mac-arm64/Walled DLP.app"
```

This produces a locally ad-hoc-signed development build. A copy downloaded on another Mac may trigger Gatekeeper because the build lacks Developer ID signing and notarization. Building from source is the verified onboarding path.

## Supported files and limits

- Plain `.txt` supports UTF-8 and byte-order-marked UTF-16 LE/BE. Invalid text is blocked.
- PDFs are checked for embedded text and every page is rendered for OCR, including mixed-content pages.
- Single-frame PNG, JPEG and WebP images are recognized locally with Apple Vision. The filename extension must agree with the detected format.
- Limits are 8 MiB per file, 16 files and 32 MiB per selection, 50 PDF pages, 20 megapixels per image or rendered page, two concurrent scans, and 45 seconds per native scan. Oversized, encrypted, unsupported or unscannable files are blocked.
- OCR can miss very small, rotated, obscured or low-contrast text and can misread punctuation. A clean OCR result means the marker was absent from the recognized text.

## Privacy and compatibility

The DLP engine keeps up to 60 metadata-only events in memory. It does not write prompts, filenames, extracted text or file contents to activity logs. The scanner receives bytes over stdin and returns a verdict. The user-selected file path is never needed by the desktop bridge. Chrome manages its own cookies, caches and site storage in the application's `managed-chrome` profile.

Site layouts, request schemas, account tiers and regional rollouts change. The request filter covers known prompt endpoints and selected text WebSocket messages. DOM interception covers the supported editor and user-driven file paths. Signed upload URLs are protected by reviewing the file before giving it to the website. This is a scoped desktop DLP demonstrator. Its dashboard health check cannot certify every possible website transport.

The prototype blocks service workers throughout the dedicated profile to keep supported HTTP routes observable. It does not monitor other Chrome profiles. Sites that depend on service workers may behave differently in managed Chrome. Some sites require login for uploads or reject replayed drop/paste events. Use the attachment button in that case.

## Troubleshooting

- **Chrome will not start** — Finish installing Google Chrome, quit any Chrome window using the dedicated profile, then start again. Check the scanner build with `npm run build`.
- **Google says the browser may not be secure** — Stop the protected session, choose **Sign in** beside the service, and finish the provider's normal sign-in in the separate Chrome window. Choose **Finish sign-in** to restart DLP. Google documents software-controlled browsers as one possible cause. [Google Account Help](https://support.google.com/accounts/answer/7675428?hl=en)
- **Waiting for editor** — Finish sign-in or the site's browser check. Reload the page. A persistent degraded state can indicate that an adapter needs updating.
- **ChatGPT stays on human verification** — Complete the check directly in managed Chrome. While the editor is unavailable the dashboard reports degraded protection. Earlier live runs encountered this condition. The subsequent signed-in ChatGPT upload test passed. See the [test report](docs/TESTING.md) for the observed file outcomes.
- **Upload blocked** — The dashboard records the failure category. Check size, format, encryption and image dimensions. Retry after other scans finish.
- **Build fails** — Check `node --version` and `xcrun --find clang`, then run `npm ci` from this project. Native OCR and GUI tests need a graphical macOS login with access to Vision and Chrome.
- **A site changed** — Run `npm run probe` to check public composer recognition. The compatibility probe cancels a synthetic prompt on each public composer. Use the acceptance matrix to record the affected path.

## Project documentation

- [Architecture overview and enforcement flow](docs/ARCHITECTURE.md)
- [Test results and live verification checklist](docs/TESTING.md)
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md)
- [Original product requirements](docs/PRD.md)
