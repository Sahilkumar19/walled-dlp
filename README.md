# Walled DLP

Walled DLP is a macOS desktop app that reviews prompts and attachments in a dedicated Google Chrome session. It checks for the exact, case-sensitive string `WALLED_SENSITIVE` locally. A match opens a native **Cancel / Continue** sheet. Recognized assistant responses appear in green.

## Run the app

On the development Mac, open **Walled DLP.app** under `release/mac-arm64/`. Google Chrome must be installed. The packaged app includes its own runtime and scanner and uses the PDF and OCR frameworks provided by macOS.

1. For first-time account setup, select **Sign in** beside the service while protection is stopped. Sign in directly in ordinary Chrome and select **Finish sign-in** on the dashboard. The app closes the setup browser and starts protection using the same private profile. Use this setup window only for signing in.
2. To use an existing session, click **Start session**. The app launches Chrome with a separate profile and opens ChatGPT.
3. Use **Open** beside Perplexity to open its managed tab. Sign in inside this Chrome profile if the site requires an account. Complete any site verification in that window.
4. Check the dashboard. **Protected** means each listed tab has an installed document guard and a recognized, visible editor, and the session request filter is installed. **Degraded** identifies a missing editor or a disconnected browser.
5. **Stop session** closes managed Chrome. The dedicated profile retains its website sessions for the next launch. Closing the dashboard exits the desktop app.

Protection applies to the top-level pages at `https://chatgpt.com` and `https://www.perplexity.ai` in this session. You can continue using your ordinary Chrome profile independently.

## Build from source

Use macOS, Google Chrome in its standard installation location, Node.js 22.12 or later, npm, and the Xcode Command Line Tools (`xcode-select --install`). The tested host is macOS 15.6 on Apple Silicon. Network access is needed for the initial dependency and Electron downloads and for browsing the two services.

```sh
git clone https://github.com/Sahilkumar19/walled-dlp.git
cd walled-dlp
npm ci
npm start
```

`npm start` compiles the native scanner and TypeScript bundles, then opens the dashboard. Run it again after source changes. The app uses an inherited private pipe to control Chrome. There is no browser extension to install.

```sh
npm run typecheck
npm test
npm run package
```

Packaging produces a locally ad-hoc-signed development app under `release/`. The macOS build has no Developer ID notarization. Windows and Linux builds have not been validated.

## Demonstrate the policy

Use synthetic content in the managed tabs.

| Action | Expected behavior |
| --- | --- |
| Submit `What is a tide pool?` | The site receives the prompt directly. |
| Submit `Demo WALLED_SENSITIVE` and choose Cancel | The draft stays in the recognized editor. Retrying opens a fresh confirmation. |
| Choose Continue on the retry | The submission proceeds with the original text. |
| Attach `tests/fixtures/sensitive.txt`, `sensitive.pdf`, `scanned.pdf` or `sensitive.png` | The native sheet identifies the file and destination before the site receives the file. |
| Attach `tests/fixtures/clean.txt` or `clean.pdf` | The approved snapshot reaches the file input without a confirmation. |
| Attach `tests/fixtures/corrupt.pdf` | The failed inspection blocks delivery and shows an explanation. |
| Select a mixture of files, paste an image, or drop files | Each file is inspected independently. Only approved snapshots reach the site. |
| Read an assistant response | Supported answer containers and arriving text are colored `#16A34A`. |

The dashboard displays recent decisions, counters and scan status. **Approved** counts affirmative decisions on sensitive actions. **Inspected** includes clean and unscannable actions.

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

The [implementation plan](docs/IMPLEMENTATION_PLAN.md), [architecture](docs/ARCHITECTURE.md), [test evidence and live checklist](docs/TESTING.md), and [original PRD](docs/PRD.md) are in `docs/`.
