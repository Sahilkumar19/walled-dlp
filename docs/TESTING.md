# Verification

## Reproduce the checks

Run `npm ci`, `npm run typecheck` and `npm test` on a Mac with Chrome and the Command Line Tools. The test suite rebuilds the scanner and app. A native test sheet opens briefly and automatically cancels. Chrome integration tests use synthetic pages served by a temporary TLS receiver bound to loopback. Host mapping and the test certificate apply only to the disposable test browser. Production Chrome uses ordinary DNS and certificate validation.

`npm run package` builds a local app. `node scripts/smoke.cjs` launches the package in a disposable profile, starts real managed Chrome, opens both service landing pages, verifies the desktop controls, stops the session, and exits. `node scripts/fixtures.cjs` regenerates the checked-in synthetic fixture set using Chrome.

## Local acceptance evidence

On macOS 15.6 arm64 with Chrome 158, 28 automated tests passed. The production code is used for document interception, HTTP routing, policy and native scanning. Receiver tests substitute deterministic user decisions. A separate test opens the production Electron confirmation sheet and verifies that aborting a pending review resolves to Cancel.

| PRD criteria | Evidence |
| --- | --- |
| AC-01–04 and AC-11 | On both fixture origins, clean multiline text arrived without confirmation. Cancel preserved the sensitive draft and prevented delivery. Retry plus Continue delivered the exact text once. A direct HTTP retry required a new decision. |
| AC-05–10 | Tests exercised text, PDF and image decisions, a mixed picker selection, paste and drop. The receiver compared approved text, scanned PDF and pasted PNG bytes. It received none of the canceled or corrupt files. |
| AC-12–14 | Chrome computed green for assistant text, including appended stream nodes. The ChatGPT fixture checks saved replies before any decision, a reply to a clean prompt with zero confirmations, and a reply to a sensitive prompt approved once. User text kept its own color. The test also covers conversation navigation and reload. |
| AC-15–16 | The locally signed app bundle opened its dashboard and launched and stopped external Chrome. The native cancellation test ran in Electron on macOS. |
| AC-17–18 | An unrelated fixture origin submitted the marker without intervention. The local scanner recognized synthetic text, PDF, JPEG, PNG, WebP, image-only PDF and mixed PDF without a cloud service. |
| Reliability | Tests cover exact origin validation, strict decoding, mismatched signatures, corrupt and oversized files, queued decisions, cancellation, one-use approval expiry, changed drafts, and content-free activity records, and an ordinary-Chrome-to-protected-Chrome relaunch with a synthetic loopback session. |
| Signed-in ChatGPT editor | A fixture reproduces the signed-in rich-text composer, a hidden textarea and a separate search box. Clicking Send triggered review, Cancel kept the draft, and retrying with Enter and Continue delivered exactly one copy. A second test verified interception in a tab loaded before protection started. |
| Browser verification | A restored fixture showing a verification page loaded once. The guard installed in place, the status updated when the editor appeared after navigation, and a canceled marker prompt stayed local. |

A local microbenchmark sampled 1,000 iterations after 100 warm-ups. The p95 duration was below 0.001 ms for exact matching on a 4 KiB prompt and 0.034 ms for scanning a 64 KiB UTF-8 buffer. These figures measure the policy and text scanner in process. Browser routing, OCR and human confirmation time are additional.

## Live compatibility

`npm run probe` checks the public composers in a fresh Chrome session. It cancels the synthetic submission during the interactive check. `node scripts/live-check.cjs` performs a separate online check using a fixed synthetic prompt, with Cancel followed by Continue. It uses no account profile or local uploads. The probes exit nonzero when their checks cannot be completed. The receiver suite provides the assertions.

Live checks on December 6, 2026 recognized ChatGPT's alternate textarea and Perplexity's Lexical editor. Both reached a sensitive decision on submission. The Cancel attempt generated no observed marker-bearing HTTP request. A headless ChatGPT probe encountered browser verification. Availability and signed-out UI varied across runs.

For the optional account-backed Perplexity check, stop the desktop's managed session and run `node scripts/account-check.cjs`. First use the dashboard’s manual sign-in action if your identity provider requires ordinary Chrome. Stop the protected session, launch the check, then press Return in its terminal when the account is ready. This check sends a fixed synthetic prompt, cancels the TXT fixture, and approves the supplied synthetic PDF and PNG. To run only the upload check on ChatGPT, use `node scripts/account-check.cjs --chatgpt --files --sign-in`. It reuses the dedicated app profile and never reads credentials. The default automated suite runs without account access.

Live prompt and attachment tests use fresh synthetic content. The operator signed in directly to each service in the dedicated profile. The controlled receiver verifies delivery and exact bytes independently of either remote service.

| Live check | ChatGPT | Perplexity |
| --- | --- | --- |
| Recognized public composer and sensitive Cancel | Observed | Observed |
| Sensitive prompt, Cancel, retry and Continue | Exact form field observed, live answer returned and computed color verified | After sign-in the canceled draft was preserved. Continue produced a live answer. |
| Mixed live upload selection | Passed in signed-in managed Chrome. The canceled TXT was absent from the composer, observed file registrations and observed transfers. The PDF and PNG appeared in the composer. Successful upload responses corresponded to request bodies matching both fixtures byte for byte. | Canceled TXT excluded, approved PDF and PNG visible in composer, successful upload response observed |
| Live assistant color | Returned answer verified green | Answer computed as `rgb(22, 163, 74)` before and after reload. User text remained `rgb(11, 40, 51)`. |

A later signed-in ChatGPT report showed black replies for both a clean and a sensitive prompt. The expanded response selectors passed the local Chrome regression test. Cloudflare prevented a live recheck of that conversation with the updated styling.

The ChatGPT upload check selected `sensitive.txt`, `sensitive.pdf` and `sensitive.png` together through **Add photos & files → Upload from computer**. The account harness supplied Cancel for the TXT and Continue for the other two files. It observed two HTTP 200 and two HTTP 201 responses across the file requests, and consumed all three expected decisions. The files were attached to a draft. The separate native-sheet test exercises the desktop dialog. Earlier managed runs encountered HTTP 403 during browser verification.

The packaged app also passed a check on ChatGPT’s signed-in rich-text composer. The dashboard showed **Protected** and **Editor connected**. Clicking the site's **Send** button on a synthetic marker prompt opened the native Cancel / Continue sheet. The check canceled the sheet automatically, observed the Blocked activity entry, verified the draft was preserved and cleared it. No outgoing request containing the test prompt was observed.

## Manual account checks

1. Launch the app and open both managed tabs. Complete any sign-in, browser-verification or cookie-consent flow in the browser.
2. On each site, send a public clean prompt, then type a synthetic marker prompt. Try the send control and Enter. Confirm Shift+Enter keeps a line break.
3. Select Cancel, Escape and Continue on separate attempts. Check the prompt after Cancel and confirm that retrying opens a fresh sheet. Verify one submitted message after Continue.
4. Use the picker for clean and sensitive TXT, PDF, PNG, scanned and mixed PDF fixtures. Try a mixed selection, a corrupt PDF, a dragged file and a pasted image. Confirm only approved attachments appear once.
5. Check assistant text in light and dark modes, while streaming, after conversation navigation and after reload. Check that user text keeps the site's own color.
6. Repeat with a follow-up and an edited message. Open a second tab with a pending confirmation. Close or reload the original tab and verify that its previous decision cannot release a new action.
7. Close Chrome and confirm the dashboard reports loss of protection. Restart the session and verify that sign-in persists in the dedicated profile.
