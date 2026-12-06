# Product Requirements Document (PRD)
## Walled DLP — Desktop GenAI Data Loss Prevention Application

| Document property | Details |
|---|---|
| Version | 1.0 |
| Status | Proposed |
| Product type | Standalone desktop security application |
| Target platforms | ChatGPT Web, Perplexity Web |
| Initial browser support | Google Chrome |
| Initial operating system | macOS |
| Architecture | Cross-platform compatible |
| Sensitive marker | `WALLED_SENSITIVE` |

---

## 1. Product Overview

Organizations increasingly use public Generative AI platforms for research, software development, documentation and other business workflows. However, employees may inadvertently expose confidential information through text prompts or file uploads.

Walled DLP is a lightweight, standalone desktop application that monitors user interactions with supported GenAI web applications, identifies predefined sensitive content and requires explicit user confirmation before allowing sensitive information to leave the user's machine.

The application will also customize the text color of AI-generated responses within the supported web applications.

All sensitive content inspection and policy enforcement will take place locally on the user's machine.

---

## 2. Problem Statement

Public GenAI platforms allow users to submit arbitrary text and upload documents. Users may unintentionally share sensitive organizational information without realizing the consequences.

There is a need for a lightweight desktop security solution that:

- Identifies sensitive content before transmission.
- Gives users an opportunity to reconsider sensitive submissions.
- Prevents unauthorized transmission when the user cancels.
- Preserves normal browser and GenAI application functionality.
- Operates without requiring a browser extension, plugin or add-on.

---

## 3. Product Objectives

### 3.1 Primary objectives

- Monitor outgoing text prompts on ChatGPT and Perplexity.
- Monitor file uploads before file content is transmitted.
- Detect the predefined marker `WALLED_SENSITIVE`.
- Display native desktop confirmation dialogs when sensitive content is detected.
- Allow or block the corresponding action based on the user's decision.
- Modify the text color of AI-generated responses across both supported platforms.

### 3.2 Secondary objectives

- Keep sensitive content processing entirely local.
- Minimize interference with normal browser usage.
- Maintain a modular and extensible architecture.
- Provide clear visibility into application protection status.
- Support straightforward installation and execution.

---

## 4. Scope

### 4.1 In scope

- Standalone desktop application.
- Google Chrome integration without browser extensions.
- ChatGPT Web (`https://chatgpt.com`).
- Perplexity Web (`https://www.perplexity.ai`).
- Managed browser session.
- Text prompt interception.
- File upload interception.
- Text file inspection.
- PDF text extraction.
- Image OCR.
- Scanned PDF inspection.
- Native desktop confirmation dialogs.
- Continue and Cancel enforcement.
- AI response text color modification.
- Local protection status and activity metadata.
- Source code, README and architecture documentation.

### 4.2 Out of scope

- Enterprise-wide policy management.
- Centralized administration dashboard.
- User authentication within the DLP application.
- Cloud-based sensitive content inspection.
- Integration with other GenAI platforms.
- Machine learning-based sensitive data classification.
- System-wide monitoring of every installed browser.
- Monitoring unrelated websites.
- Browser extensions, plugins or add-ons.
- Protection against deliberately malicious users attempting to bypass the application.
- General-purpose network traffic monitoring.

---

## 5. Constraints and Assumptions

### 5.1 Mandatory constraints

1. The solution must be a standalone desktop application.
2. Browser extensions, plugins and add-ons must not be required.
3. Sensitive content must be inspected before transmission.
4. Confirmation dialogs must use native desktop APIs.
5. Approved content must not be modified.
6. Canceled content must not be transmitted.
7. Normal browser functionality must be preserved wherever possible.
8. Both supported GenAI platforms must satisfy the acceptance criteria.

### 5.2 Proposed implementation assumptions

- Google Chrome will be the initially supported browser.
- The desktop application will launch and manage a dedicated Chrome browser session.
- The managed browser will use a persistent profile to retain login sessions.
- macOS will be the primary development and validation environment.
- Windows and Linux compatibility will be considered during architectural design but claimed only after testing.
- Sensitive marker matching will be case-sensitive.
- The default AI response text color will be green.
- Inspection will not require internet connectivity.
- Files that cannot be inspected successfully will be blocked with an appropriate explanation.

The managed browser session assumption must be validated against the assignment evaluator's expectations before finalizing the architecture.

---

## 6. Functional Requirements

### FR-01: Desktop Application Lifecycle

**Priority:** P0

The application must operate as an independent desktop application.

Requirements:

- Launch independently of the browser.
- Initialize the DLP engine.
- Initialize browser integration.
- Start a protected browser session.
- Display the current protection status.
- Detect browser disconnection or unexpected termination.
- Gracefully release resources during shutdown.

The application must not display a protected status unless browser instrumentation and required enforcement mechanisms are active.

### FR-02: Browser Integration

**Priority:** P0

The application must integrate with Google Chrome without installing an extension.

Requirements:

- Launch a dedicated managed Chrome instance.
- Establish a local browser control connection.
- Detect supported website tabs.
- Install monitoring before protected interactions become available.
- Handle newly opened tabs.
- Handle page reloads and navigation.
- Reinitialize instrumentation when required.
- Avoid instrumenting unrelated websites.
- Preserve browser authentication sessions.

The browser control channel must remain local to the user's machine.

### FR-03: Supported Platform Detection

**Priority:** P0

The application must identify supported platforms using validated URL origins.

Supported origins:

- `https://chatgpt.com`
- `https://www.perplexity.ai`

Platform-specific browser behavior must be implemented through independent adapters.

Unrelated websites must remain unaffected.

### FR-04: Text Prompt Interception

**Priority:** P0

The application must intercept outgoing text prompts before submission to the supported GenAI platform.

Supported submission mechanisms should include:

- Send button interaction.
- Keyboard-based submission.
- Multiline prompts.
- Edited message resubmission, where supported.
- Follow-up questions.

Workflow:

1. Detect an attempted prompt submission.
2. Temporarily prevent transmission.
3. Obtain the original prompt content.
4. Evaluate the prompt against the active DLP policy.
5. Automatically allow clean content.
6. Request native confirmation for sensitive content.
7. Continue or cancel the original action based on the user's decision.

Canceled prompts must remain available for editing and subsequent submission wherever the website permits.

### FR-05: Sensitive Marker Detection

**Priority:** P0

The application must detect the following exact marker:

`WALLED_SENSITIVE`

Detection must apply to:

- Text prompts.
- Extracted text from text files.
- Extracted PDF text.
- OCR-generated text from images.
- OCR-generated text from scanned PDFs.

The initial policy will use deterministic substring matching.

The policy engine must be independent of the browser and document extraction implementations.

### FR-06: File Upload Interception

**Priority:** P0

The application must inspect supported files before the website initiates file transmission.

The primary implementation must support browser file selection through attachment controls.

Additional upload mechanisms to support and validate:

- Drag-and-drop uploads.
- Clipboard image uploads.
- Multiple file selection.

Requirements:

- Prevent uninspected file content from reaching the website's upload mechanism.
- Read the selected file locally.
- Identify the file format.
- Extract and inspect its content.
- Automatically allow clean files.
- Require native confirmation for sensitive files.
- Prevent canceled files from being uploaded.
- Preserve the original filename and file contents.
- Inspect each file independently in a multi-file selection.

The application must never treat an extraction failure as a successful clean scan.

### FR-07: Text File Inspection

**Priority:** P0

The application must support plain text files.

Requirements:

- Read file contents locally.
- Support UTF-8 text.
- Handle common byte order marks and supported text encodings.
- Detect the sensitive marker.
- Return a structured inspection result.
- Handle invalid or unreadable files.

Initial supported format:

- `.txt`

Additional text-based formats may be supported if they can be safely decoded.

### FR-08: PDF File Inspection

**Priority:** P0

The application must inspect PDF files for sensitive content.

Requirements:

- Extract embedded text from all pages.
- Detect the marker within extracted text.
- Support scanned PDFs through OCR.
- Handle PDFs containing both embedded text and images.
- Handle corrupted and password-protected PDFs.
- Execute resource-intensive extraction outside the UI thread.

If complete inspection cannot be performed, the file must be classified as unscannable rather than clean.

### FR-09: Image File Inspection

**Priority:** P0

The application must use local Optical Character Recognition (OCR) to inspect images.

Initial supported formats:

- PNG
- JPEG/JPG
- WebP

Requirements:

- Extract visible text from images.
- Evaluate extracted text against the sensitive marker.
- Perform OCR locally.
- Handle unsupported or corrupted images.
- Avoid blocking the desktop UI during processing.
- Bundle necessary OCR resources for offline inspection.

OCR accuracy limitations must be documented.

### FR-10: Native Confirmation Dialog

**Priority:** P0

When sensitive content is detected, the application must display a native operating system confirmation dialog.

The dialog must contain:

- Application name.
- Sensitive content warning.
- Target GenAI platform.
- Content type: prompt or file.
- Relevant prompt text or identifying preview.
- Filename for file uploads.
- Continue button.
- Cancel button.

Example:

**Title:** Sensitive Content Detected

**Message:** Your file contains the sensitive marker WALLED_SENSITIVE.

**File:** internal_report.pdf

**Destination:** ChatGPT

**Actions:** Continue | Cancel

Behavior:

- Cancel must be the default safe action.
- Closing the dialog must be equivalent to Cancel.
- Pressing Escape must be equivalent to Cancel.
- Multiple simultaneous confirmations must be queued.
- The dialog must not be implemented as a browser alert or HTML modal.

### FR-11: Enforcement — Continue

**Priority:** P0

When the user selects Continue:

- Allow the original action to proceed.
- Preserve the original prompt or file contents.
- Preserve the intended destination.
- Avoid duplicate submissions.
- Avoid duplicate confirmation dialogs for the same authorized action.
- Resume normal website behavior.

Approval must apply only to the specific content and submission attempt.

Approval must not permanently exempt subsequent prompts or uploads from inspection.

### FR-12: Enforcement — Cancel

**Priority:** P0

When the user selects Cancel:

- Prevent the corresponding prompt or file transmission.
- Do not send sensitive content to the remote platform.
- Preserve the user's ability to edit or retry.
- Do not terminate the browser session.
- Do not affect unrelated browsing activity.
- Remove any temporary authorization associated with the canceled action.

Retrying a sensitive submission must trigger a new confirmation.

### FR-13: Response Text Customization

**Priority:** P0

The application must modify the text color of AI-generated responses within both supported GenAI applications.

Requirements:

- Apply the configured color to AI-generated response text.
- Do not modify user-generated prompts.
- Support newly generated responses.
- Support streamed responses.
- Support previously loaded conversation responses.
- Handle navigation between conversations.
- Reapply customization after page reloads.
- Preserve existing website layout and functionality.
- Support light and dark themes with readable text.

Default response color: `#16A34A`.

Platform-specific response identification must be implemented within the corresponding platform adapter.

### FR-14: Protection Status

**Priority:** P1

The desktop application should display its current protection status.

Supported states:

- Stopped
- Initializing
- Protected
- Degraded
- Error

The application should display:

- Browser connection status.
- Supported platforms currently monitored.
- Active sensitive content policy.
- Number of inspected actions.
- Number of detected sensitive actions.
- Number of approved actions.
- Number of blocked actions.

Protection status must reflect the actual health of the enforcement mechanisms.

### FR-15: Local Activity Logging

**Priority:** P1

The application should maintain local activity metadata for debugging and demonstration.

Permitted metadata:

- Timestamp.
- Target platform.
- Content type.
- Inspection result.
- User decision.
- Inspection duration.
- Error category.

The application must not persist:

- Complete sensitive prompts.
- Extracted confidential document contents.
- File contents.
- Browser authentication tokens.
- Browser cookies.
- User credentials.

Filenames should be omitted or redacted from persistent logs where practical.

### FR-16: System Tray Integration

**Priority:** P2

The application may provide system tray or menu bar integration.

Supported actions:

- Open application dashboard.
- View protection status.
- Open a protected ChatGPT session.
- Open a protected Perplexity session.
- Stop protection.
- Exit application.

This requirement must not delay delivery of mandatory functionality.

---

## 7. Non-Functional Requirements

### NFR-01: Security

- All content inspection must occur locally.
- Sensitive files must not be transmitted to external OCR or AI services.
- Browser control interfaces must not be exposed to external networks.
- Browser instrumentation must be restricted to intended origins.
- Privileged desktop operations must not be exposed directly to untrusted webpage scripts.
- IPC messages must be validated.
- The Electron dashboard must use context isolation and sandboxing.
- Node integration must remain disabled in the dashboard renderer.
- Browser session data must be stored securely using appropriate filesystem permissions.

### NFR-02: Privacy

- No cloud backend must be required.
- No external telemetry should be enabled by default.
- Sensitive prompt and file contents must remain in memory only as needed for inspection.
- Temporary inspection resources must be cleaned up after use.
- Logs must exclude confidential content.

### NFR-03: Performance

Proposed performance targets:

- Prompt policy evaluation: under 50 ms.
- Small text file inspection: under 250 ms.
- Clean prompt submission: minimal perceptible delay.
- PDF and image inspection: asynchronous, with visible processing state for long-running operations.
- Desktop UI must remain responsive during inspection.

Actual performance targets must be validated through benchmarking on the development machine.

### NFR-04: Reliability

- No duplicate prompt submissions.
- No duplicate file uploads caused by interception.
- No unauthorized continuation of canceled actions.
- Explicit handling of extraction failures.
- Proper cleanup of completed, canceled and timed-out actions.
- Safe handling of multiple browser tabs.
- Protection failure must be communicated clearly to the user.

### NFR-05: Maintainability

- TypeScript strict mode.
- Modular application architecture.
- Independent platform adapters.
- Independent document scanners.
- Centralized policy evaluation.
- Centralized confirmation handling.
- Structured error handling.
- Automated unit and integration tests.

### NFR-06: Usability

- Clean content should proceed without confirmation.
- Sensitive content dialogs should be clear and actionable.
- Users should be able to modify and retry canceled submissions.
- Application setup should require minimal configuration.
- Protection limitations should be clearly communicated.

### NFR-07: Extensibility

The architecture should allow future additions such as:

- Additional GenAI platforms.
- Additional file formats.
- Multiple sensitive markers.
- Regular expression-based policies.
- Personally identifiable information detection.
- Configurable enforcement rules.

These capabilities are not required for the initial release.

---

## 8. Proposed Technical Architecture

### 8.1 Technology Stack

| Component | Technology |
|---|---|
| Desktop application | Electron |
| Programming language | TypeScript |
| Desktop UI | React + Vite |
| Browser integration | Playwright + Chrome DevTools Protocol |
| Browser | Google Chrome |
| Policy engine | Deterministic TypeScript logic |
| Text extraction | Node.js APIs |
| PDF extraction | PDF.js |
| OCR | Tesseract.js |
| PDF rendering | Compatible local canvas/rendering implementation |
| Native dialogs | Electron Dialog API |
| Background processing | Worker threads |
| Unit testing | Vitest |
| Integration testing | Playwright |
| Packaging | Electron Builder |
| CI/CD | GitHub Actions |

Technology versions must be selected and pinned during implementation.

### 8.2 Architectural Components

**Desktop Application**

Responsible for application lifecycle, native dialogs, protection status and user interaction.

**Browser Manager**

Responsible for launching, connecting to and managing the protected Chrome session.

**Browser Instrumentation Layer**

Responsible for observing supported webpage interactions, intercepting actions and coordinating request enforcement.

**Platform Adapters**

Responsible for ChatGPT-specific and Perplexity-specific DOM behavior, submission mechanisms and response styling.

**DLP Orchestrator**

Coordinates inspection, policy evaluation, confirmation and enforcement.

**Policy Engine**

Evaluates extracted content against the predefined sensitive marker.

**File Scanner Registry**

Selects the appropriate scanner based on the detected file format.

**Confirmation Service**

Displays native dialogs and serializes pending user decisions.

**Approval Manager**

Maintains short-lived, single-use approvals for specific submission attempts.

**Enforcement Layer**

Allows or blocks the corresponding browser action.

**Activity Service**

Maintains privacy-preserving operational metadata.

### 8.3 High-Level Architecture

```text
+-----------------------------------------+
|       Standalone Desktop Application    |
|                                         |
|  React Dashboard                        |
|           |                             |
|  Electron Main Process                  |
|           |                             |
|  DLP Orchestrator                       |
|     |        |         |                |
|  Policy   Scanners   Native Dialogs     |
|  Engine   TXT/PDF/   Continue/Cancel    |
|           Image                         |
|           |                             |
|  Approval and Enforcement Manager       |
|           |                             |
|  Browser Manager / CDP Controller       |
+--------------------|--------------------+
                     |
              Local connection
                     |
+--------------------|--------------------+
|          Managed Chrome Browser         |
|                                         |
|    ChatGPT          Perplexity          |
|    Adapter          Adapter             |
|                                         |
|       Browser Instrumentation           |
|       Request Enforcement               |
+--------------------|--------------------+
                     |
              Approved HTTPS
                     |
         External GenAI Platforms
```

### 8.4 Architectural Decisions

**ADR-001: Standalone desktop agent**

Electron will provide the desktop application shell and access to native OS capabilities.

**ADR-002: External managed browser**

ChatGPT and Perplexity will run in an external Chrome browser rather than inside the Electron dashboard.

**ADR-003: Browser control without extensions**

Playwright and CDP will provide browser instrumentation without requiring an installed browser extension.

**ADR-004: Local inspection**

Text extraction, PDF parsing, OCR and policy evaluation will execute locally.

**ADR-005: Platform adapter pattern**

Website-specific integration logic will remain separate from the shared DLP engine.

**ADR-006: Defense in depth**

Early interaction interception will provide the primary inspection mechanism. Request-level interception will provide an additional enforcement boundary for supported request paths.

**ADR-007: Fail-closed inspection**

An action that cannot be inspected successfully must not silently proceed as clean.

**ADR-008: Content-bound approval**

Authorization must be scoped to the exact inspected content, browser context and submission attempt.

---

## 9. Prompt Interception Design

### 9.1 Primary interception mechanism

Install browser instrumentation before supported website scripts process the relevant submission interactions.

The instrumentation will identify the prompt editor and supported submission controls through the platform adapter.

For sensitive prompts:

1. Synchronously prevent the original submission event.
2. Capture the original prompt.
3. Request a decision from the desktop application.
4. Wait for the native confirmation response.
5. Replay or resume the appropriate submission action if approved.
6. Preserve the prompt for editing if canceled.

### 9.2 Network enforcement

Use supported browser request interception APIs to inspect and pause relevant outgoing requests.

Network enforcement must:

- Identify prompt-bearing requests.
- Validate the content against the policy.
- Recognize existing one-time approvals.
- Continue approved requests without modifying their contents.
- Block unauthorized sensitive requests.

Prompt extraction must account for the request's actual data format rather than assuming every request contains a plain-text body.

Historical conversation messages, repeated context and unrelated request metadata must be distinguished from newly submitted user content wherever necessary.

The actual request formats and transport mechanisms used by both websites must be verified during technical feasibility testing.

### 9.3 Approval lifecycle

Each approval should contain:

- Unique action identifier.
- Browser session identifier.
- Tab or frame identifier.
- Target platform.
- Content fingerprint.
- Action type.
- Expiration time.
- Consumption status.

Approvals must be short-lived and single-use.

---

## 10. File Interception Design

### 10.1 File chooser interception

1. Intercept the browser file chooser request.
2. Open a native desktop file selection dialog.
3. Allow the user to select files.
4. Read the selected file bytes.
5. Determine the actual file format.
6. Scan the exact file contents.
7. Request confirmation if sensitive.
8. Pass only authorized file content to the original browser file input.

The website must not receive the selected file until inspection and any required confirmation are complete.

### 10.2 Drag-and-drop and clipboard uploads

Install early interception for supported file drop and clipboard file events.

The implementation must prevent the original upload interaction before asynchronous scanning begins.

Approved files must be replayed or delivered through a compatible upload mechanism.

If safe replay or reliable inspection cannot be established, the affected upload path must be blocked with an explanation rather than silently bypassing protection.

### 10.3 File integrity

The application must avoid time-of-check to time-of-use (TOCTOU) inconsistencies.

The bytes passed to the browser must match the bytes originally inspected.

Where practical, use an in-memory snapshot of the file contents rather than rereading the original path after approval.

### 10.4 File scanning pipeline

```text
Selected file
      |
File type validation
      |
Scanner registry
      |
+-----+--------+--------+
|              |        |
Text           PDF      Image
Decoder        Parser   OCR
               |
          OCR if needed
|              |        |
+--------------+--------+
               |
         Policy engine
               |
    CLEAN / SENSITIVE / UNSCANNABLE
               |
        Enforcement decision
```

Network request interception must not be relied upon as the sole file inspection mechanism because browser interception APIs may omit multipart file contents.

---

## 11. Core Data Models

### 11.1 Inspection request

```typescript
interface InspectionRequest {
    id: string;
    platform: "chatgpt" | "perplexity";
    type: "prompt" | "file";
    sessionId: string;
    tabId: string;
    createdAt: number;
    fileName?: string;
    mimeType?: string;
    contentFingerprint: string;
}
```

### 11.2 Inspection result

```typescript
type InspectionStatus =
    | "CLEAN"
    | "SENSITIVE"
    | "UNSCANNABLE";

interface InspectionResult {
    requestId: string;
    status: InspectionStatus;
    markerFound: boolean;
    durationMs: number;
    reason?: string;
}
```

### 11.3 Enforcement decision

```typescript
type EnforcementDecision =
    | "ALLOW"
    | "BLOCK";

interface DecisionResult {
    requestId: string;
    decision: EnforcementDecision;
    reason:
        | "CLEAN_CONTENT"
        | "USER_APPROVED"
        | "USER_CANCELLED"
        | "INSPECTION_FAILED"
        | "TIMEOUT"
        | "PROTECTION_UNAVAILABLE";
    timestamp: number;
}
```

### 11.4 File scanner interface

```typescript
interface FileScanner {
    supports(mimeType: string): boolean;

    extractText(file: Buffer): Promise<string>;
}
```

### 11.5 Platform adapter interface

```typescript
interface PlatformAdapter {
    readonly name: string;

    matches(url: string): boolean;

    installPromptInterception(): Promise<void>;

    installFileInterception(): Promise<void>;

    installResponseStyling(): Promise<void>;

    dispose(): Promise<void>;
}
```

These interfaces are conceptual starting points and may evolve during implementation.

---

## 12. Action State Management

Each intercepted action should follow an explicit lifecycle.

```text
INTERCEPTED
     |
INSPECTING
     |
     +---- CLEAN -------------> ALLOWED
     |
     +---- SENSITIVE
     |          |
     |    AWAITING_CONFIRMATION
     |          |
     |          +-- Continue -> ALLOWED
     |          |
     |          +-- Cancel ---> BLOCKED
     |
     +---- UNSCANNABLE -------> BLOCKED
```

State transitions must be validated.

Terminal states must not be processed again.

Pending actions must be cleaned up after completion, timeout, cancellation or browser disconnection.

---

## 13. Proposed Repository Structure

```text
walled-dlp/
├── src/
│   ├── main/
│   │   ├── main.ts
│   │   ├── lifecycle.ts
│   │   └── window.ts
│   ├── browser/
│   │   ├── browser-manager.ts
│   │   ├── session-manager.ts
│   │   ├── cdp-client.ts
│   │   ├── request-interceptor.ts
│   │   └── file-interceptor.ts
│   ├── adapters/
│   │   ├── platform-adapter.ts
│   │   ├── chatgpt.adapter.ts
│   │   └── perplexity.adapter.ts
│   ├── dlp/
│   │   ├── orchestrator.ts
│   │   ├── policy-engine.ts
│   │   ├── approval-manager.ts
│   │   └── types.ts
│   ├── scanners/
│   │   ├── scanner.interface.ts
│   │   ├── scanner-registry.ts
│   │   ├── text.scanner.ts
│   │   ├── pdf.scanner.ts
│   │   └── image.scanner.ts
│   ├── enforcement/
│   │   ├── confirmation-service.ts
│   │   └── decision-manager.ts
│   ├── workers/
│   │   └── scanner.worker.ts
│   ├── activity/
│   │   └── activity-service.ts
│   ├── preload/
│   │   └── index.ts
│   └── renderer/
│       ├── App.tsx
│       └── components/
├── resources/
│   └── ocr/
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── e2e/
│   └── fixtures/
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   └── TESTING.md
├── .github/
│   └── workflows/
├── electron-builder.yml
├── package.json
├── tsconfig.json
├── README.md
├── .gitignore
└── package-lock.json
```

---

## 14. Error Handling and Edge Cases

| Scenario | Expected behavior |
|---|---|
| Clean prompt | Allow immediately |
| Sensitive prompt | Request confirmation |
| Empty prompt | Preserve normal website behavior |
| Sensitive prompt canceled | Block transmission and permit retry |
| Sensitive prompt retried | Request new confirmation |
| Sensitive file canceled | Do not expose file to upload mechanism |
| Multiple selected files | Inspect each independently |
| Unsupported file format | Block and explain |
| Corrupted file | Mark unscannable and block |
| Password-protected PDF | Mark unscannable and block |
| OCR failure | Mark unscannable and block |
| Large file | Inspect within configured resource limits |
| Inspection timeout | Block and explain |
| Dialog closed | Treat as Cancel |
| Duplicate events | Deduplicate the action |
| Multiple sensitive actions | Queue confirmations |
| Page reload | Restore instrumentation |
| Browser closes | Clean up pending actions |
| Browser connection lost | Report degraded protection and attempt safe recovery |
| Website DOM changes | Report integration failure rather than claiming protection |
| Streamed AI response | Maintain configured response color |
| Unrelated website | Leave unaffected |

File size, PDF page count and processing timeout limits must be configurable or documented.

---

## 15. Testing Strategy

### 15.1 Unit tests

Test the following independently:

- Sensitive marker detection.
- Clean content classification.
- Case-sensitive matching.
- Text file decoding.
- PDF text extraction.
- Image OCR.
- Scanner selection.
- Inspection state transitions.
- Approval expiration.
- Single-use approval enforcement.
- Error classification.
- Confirmation decision handling.
- Origin validation.

### 15.2 Integration tests

Use a controlled local web application and receiving server to validate:

- Prompt interception.
- File chooser interception.
- Drag-and-drop interception.
- Clipboard file interception.
- Native confirmation integration.
- Approval propagation.
- Request continuation.
- Request cancellation.
- Exact file content preservation.
- Browser navigation recovery.
- Multiple tab handling.

The receiving server must verify that canceled content never arrives.

### 15.3 End-to-end tests

Run manual and automated compatibility tests against both live supported GenAI platforms.

Use synthetic test content only.

Test fixtures should include:

- Clean text file.
- Sensitive text file.
- Clean PDF.
- Sensitive text-based PDF.
- Sensitive scanned PDF.
- Clean image.
- Sensitive image.
- Corrupted PDF.
- Multiple-file selection.

Do not use real confidential organizational information during testing.

---

## 16. Acceptance Criteria

Every mandatory acceptance criterion must pass independently on ChatGPT and Perplexity.

| ID | Test scenario | Expected result |
|---|---|---|
| AC-01 | Clean text prompt | Submitted without interruption |
| AC-02 | Sensitive text prompt | Native confirmation displayed |
| AC-03 | Sensitive prompt + Continue | Original prompt submitted |
| AC-04 | Sensitive prompt + Cancel | No prompt transmission |
| AC-05 | Sensitive text file | Confirmation before upload |
| AC-06 | Sensitive PDF | Confirmation before upload |
| AC-07 | Sensitive image | Confirmation before upload |
| AC-08 | Sensitive file + Continue | Original file uploaded |
| AC-09 | Sensitive file + Cancel | No file transmission |
| AC-10 | Clean file | Uploaded without confirmation |
| AC-11 | Canceled action retried | Inspected again |
| AC-12 | AI-generated response | Text color modified |
| AC-13 | Streaming AI response | Text color maintained |
| AC-14 | Browser navigation/reload | Protection restored |
| AC-15 | Standalone execution | No browser extension required |
| AC-16 | Native confirmation | Native OS dialog used |
| AC-17 | Unrelated browsing | Normal functionality preserved |
| AC-18 | Local inspection | No external inspection service used |

Additional reliability criteria:

- No duplicate submissions.
- No duplicate confirmation for an already approved action.
- No unauthorized approval reuse.
- No silent allowance after scan failure.
- No sensitive content persisted in activity logs.
- Approved file bytes match inspected file bytes.

---

## 17. Implementation Milestones

### Milestone 1: Technical Feasibility

- Launch managed Google Chrome.
- Verify authentication on both platforms.
- Establish CDP communication.
- Identify prompt submission mechanisms.
- Identify file upload mechanisms.
- Validate request pause, continue and cancel.
- Validate native file chooser interception.
- Validate AI response styling.

**Exit criteria:** The proposed browser integration approach demonstrably works on both supported websites.

Do not proceed with extensive desktop UI development until the critical interception mechanisms have been validated.

### Milestone 2: Core DLP Engine

- Implement policy engine.
- Implement inspection request/result models.
- Implement action state management.
- Implement approval lifecycle.
- Implement enforcement decision handling.
- Add unit tests.

**Exit criteria:** The core engine independently produces correct inspection and enforcement decisions.

### Milestone 3: Prompt Protection

- Implement ChatGPT adapter.
- Implement Perplexity adapter.
- Implement prompt event interception.
- Implement relevant request-level enforcement.
- Implement native confirmation.
- Validate Continue and Cancel.

**Exit criteria:** All prompt-related acceptance criteria pass on both platforms.

### Milestone 4: File Protection

- Implement scanner registry.
- Implement text scanner.
- Implement PDF scanner.
- Implement image OCR.
- Implement scanned PDF support.
- Implement file chooser interception.
- Implement supported drag-and-drop and clipboard paths.
- Validate exact byte preservation.

**Exit criteria:** All mandatory file-related acceptance criteria pass on both platforms.

### Milestone 5: Response Customization

- Identify assistant response containers.
- Implement platform-specific styling.
- Support streamed responses.
- Support historical conversations.
- Handle navigation and DOM changes.

**Exit criteria:** AI response text color is consistently modified on both platforms.

### Milestone 6: Desktop Application Integration

- Implement Electron application lifecycle.
- Implement React dashboard.
- Integrate protection status.
- Integrate privacy-preserving activity metadata.
- Implement graceful shutdown.
- Add system tray support if time permits.

**Exit criteria:** The solution operates as a standalone desktop application.

### Milestone 7: Reliability and Submission

- Complete integration and end-to-end testing.
- Validate all acceptance criteria.
- Resolve identified defects.
- Package the application.
- Complete README.
- Complete architecture documentation.
- Document supported environments and known limitations.

**Exit criteria:** Submission deliverables are complete and reproducible.

---

## 18. Submission Deliverables

### 18.1 Complete Source Code

The source code repository must include:

- All desktop application code.
- Browser integration logic.
- Platform adapters.
- File inspection implementations.
- Native confirmation implementation.
- Enforcement logic.
- Response customization logic.
- Dependency definitions and lockfile.
- Required configuration.
- Automated tests.
- Synthetic testing fixtures.

The repository must not contain credentials, browser profiles, authentication tokens, real confidential documents or machine-specific absolute paths.

### 18.2 README.md

The README must include:

1. Project overview.
2. Supported platforms and browsers.
3. Supported operating systems.
4. Features.
5. Prerequisites.
6. Dependency installation instructions.
7. Development setup.
8. Application execution instructions.
9. Protected browser session instructions.
10. Prompt and file protection demonstration.
11. Build and packaging instructions.
12. Testing instructions.
13. Known limitations.
14. Troubleshooting instructions.
15. Privacy and security considerations.

A reviewer should be able to clone, configure and run the application using the README without requiring additional undocumented instructions.

### 18.3 ARCHITECTURE.md

The architecture document must briefly explain:

- Overall application architecture.
- Rationale for choosing the implementation approach.
- Browser integration without extensions.
- Prompt interception and enforcement.
- File interception and inspection.
- Native desktop confirmation.
- Approval lifecycle.
- AI response customization.
- Security and privacy decisions.
- Failure handling.
- Technical limitations and trade-offs.

Include high-level architecture and request flow diagrams.

### 18.4 Recommended Additional Deliverables

Although not explicitly required by the assignment, the following would improve reproducibility and evaluation:

- Packaged application for the validated operating system.
- Acceptance test report.
- Synthetic test fixtures.
- Short demonstration video.
- Screenshots demonstrating native dialogs.
- Documented architectural decisions.

---

## 19. Technical Risks and Mitigation

| Risk | Impact | Mitigation |
|---|---|---|
| Managed browser session not accepted | Critical | Validate interpretation with evaluator |
| Website authentication incompatibility | High | Test authentication during feasibility phase |
| Website DOM or request format changes | High | Independent adapters and compatibility tests |
| Interception misses an upload path | Critical | Early interception and request-level validation |
| Browser interception omits file bytes | Critical | Inspect before providing files to webpage |
| Browser disconnection creates protection gap | Critical | Detect failure and stop or restrict managed session where possible |
| OCR incorrectly recognizes marker | High | Representative fixtures and documented limitations |
| Duplicate authorization or submission | High | Content-bound, single-use approvals |
| File changes after inspection | High | Inspect and upload identical byte snapshots |
| Large document processing blocks UI | Medium | Worker threads and resource limits |
| Native dialog does not receive focus | Medium | Platform-specific focus handling and testing |
| Cross-platform packaging differences | Medium | OS-specific builds and validation |

---

## 20. Definition of Done

The project is considered complete when:

- [ ] The application runs independently as a desktop application.
- [ ] No browser extension, plugin or add-on is required.
- [ ] ChatGPT and Perplexity are both supported.
- [ ] Clean prompts are submitted without interruption.
- [ ] Sensitive prompts trigger native confirmation dialogs.
- [ ] Text files are inspected before upload.
- [ ] PDFs are inspected before upload.
- [ ] Images are inspected before upload.
- [ ] Continue preserves and allows the original action.
- [ ] Cancel prevents the original sensitive transmission.
- [ ] Canceled content can be modified and retried.
- [ ] AI-generated response text color is modified on both platforms.
- [ ] Inspection occurs locally.
- [ ] Browser and inspection failures are handled explicitly.
- [ ] Sensitive contents are not persisted in logs.
- [ ] Mandatory acceptance tests pass.
- [ ] Complete source code is available.
- [ ] README contains reproducible setup and usage instructions.
- [ ] Architecture overview is complete.
- [ ] Supported environments and known limitations are documented.

---

## 21. Engineering Principles

1. Functional correctness before visual polish.
2. Validate high-risk technical assumptions before building dependent components.
3. Inspect sensitive data before transmission, not after transmission.
4. Keep confidential content on the user's machine.
5. Preserve original user content and normal browser behavior.
6. Separate platform-specific logic from shared security policies.
7. Never silently classify inspection failures as clean.
8. Prefer simple, deterministic solutions over unnecessary AI integration.
9. Verify security behavior through observable transmission tests.
10. Document actual limitations rather than claiming unsupported protection guarantees.

The initial release should be a reliable, demonstrable desktop DLP solution for the explicitly supported browser environment, rather than an incomplete attempt at building an enterprise-wide security platform.