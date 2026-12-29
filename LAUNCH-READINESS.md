# Tablecraft public launch review

## Implementation update

The original assessment below records the pre-implementation state. The local pilot now includes reversible headings, preserved sparse lines and identifiers, cell-level review history, defended exports, validation and replacement recovery, local OCR assets, the revised interface, Docker packaging, CI and an opt-in scheduled production check.

| Executed check | Outcome |
|---|---|
| Clean synthetic screenshot and scan simulations | 300/300 exact cells across 20 images. The first conversion took 1.12 seconds on this machine. |
| Ten tilted, lower-contrast simulations | All ten shapes correct after tilt correction, with 139/150 cells correct. Eleven values still required correction. These cases informed tuning. |
| Chrome and Excel | Local Docker workflows passed. Chrome checked 320, 390, 768 and 1024 pixel layouts. Excel preserved 00123 and literal =1+2 without a formula. CSV output inspected. |
| Packaging | Clean Docker build, healthy container, HTTP 200 health check, missing asset 404 and security headers verified. npm audit returned zero findings after patches. |

Before public release, confirm a reachable support channel and owner, test with five people using representative documents, check physical phones, screen readers, Safari, Firefox and LibreOffice, and verify live HTTPS, monitoring and rollback on the chosen host. The sample is synthetic and the score does not predict accuracy on arbitrary photographs. The scheduled workflow requires a configured repository URL and publication of the workflow.

## Original assessment

**Decision on 12 December 2026 — proceed to a private pilot. Target a public beta on 9 January 2027, with 10–12 January reserved for fixes and release verification.** The app already has a short path from image to editable Excel file. The biggest uncertainty is whether a first-time user can detect an incorrect or missing value before downloading. A successful build offers little evidence about that question.

## Product and evidence

Aim the first release at someone retyping a single, clearly printed English table from a screenshot or front-facing scan. The promise should be “Choose an image, check the cells against the original, download Excel.” Keep the desktop side-by-side workspace, mobile image/table switch, local processing, and editable results. Defer accounts, cloud storage, PDFs, handwriting, batch jobs and model training until pilot evidence identifies a reason to expand.

Reviewed the React interface, CSS, OCR geometry, workbook and clipboard paths, dependencies, README, and Docker/Nginx/Caddy release files from commit `2e5ec2e` plus the local changes below. The audit used source inspection and local software checks. Visual findings come from the components and responsive styles. Real-image accuracy, rendered accessibility, spreadsheet application behavior, production network traffic and public uptime still need measurement.

| Check | Result on this checkout |
|---|---|
| TypeScript and Vite production build | Passed before and after fixes. Final entry JS was 78.01 kB gzipped. The lazy workbook chunk adds 141.25 kB gzipped on export. OCR runtime downloads are additional. |
| Oxlint | Passed before and after fixes. |
| Extraction regression suite | Three tests passed on Node 24.16. They exercise the production word-to-table function with known bounding boxes. Actual image decoding and OCR remain outside their scope. |
| Public Compose configuration | `docker compose --profile public config --quiet` passed. The Docker Desktop Linux engine pipe was absent, so container startup, TLS and production headers remain unverified. |
| Existing release evidence | The repository contains deployment instructions and a health endpoint. At the reviewed revision it had no test script, checked-in image benchmark or CI workflow. The example domain is a placeholder. |

## Changes made in this review

| Location | Change and reason |
|---|---|
| `src/lib/tableExtraction.ts` | Removed a median-based rule that silently swapped quantity and price. A printed order of 100 pens at 2 each now retains those values when OCR supplies the correct positions. Preserved literal header wording, including “Quantity”. |
| Same file | Reserved existing header names when disambiguating duplicates, and matched each cell only to an unused anchor. Both changes prevent one cell from overwriting another. Geometric alignment still needs accuracy testing. |
| `src/App.tsx` | Add column now finds an unused name. The download button names Excel explicitly, the empty preview no longer says “Synced”, and choosing the same file again triggers processing. |
| `tests/table-extraction.test.mjs`, `package.json` | Added `npm test` for bulk quantities, colliding headers and competing column anchors. |

## Remaining engineering changes

P0 items gate public release. P1 items improve the pilot experience and should land before publicity. Estimates are planning assumptions for one developer with part-time QA and access to devices and hosting.

| Priority and area | Implementation sequence | Acceptance evidence |
|---|---|---|
| P0 · Missing rows and IDs | In `tableExtraction.ts`, retain single-cell lines and uncertain words as review candidates. Make the header and numeric-gutter decisions reversible. Check the special total-row placement against geometry. Provide a first-row-as-data action and editable header labels. | Ground truth includes headerless tables, blank cells, totals, sparse rows, repeated names and a meaningful numeric ID column. Every expected row, ID and total is preserved or explicitly surfaced for review. |
| P0 · Accuracy benchmark | Collect 30 synthetic or permission-cleared images with manually transcribed matrices. Split evenly across screenshots, clean scans and angled or low-contrast photos. Hold half back during tuning. Run the complete browser import and compare cell positions and values, counting missing and extra cells. Report results by input group. | Proposed launch threshold for supported clean inputs is at least 95% exact cells, with zero silent lost rows or switched numeric columns in the release fixtures. Report raw counts. Use difficult photos to set support boundaries. |
| P0 · Confidence and edit history | In `App.tsx`, replace row-index/header keys with stable row and column IDs. Track reviewed status in the same history entry as edits and deletions. Make review move focus to the next unresolved cell. Snapshot on a completed edit or store patches. Today every keystroke clones the table and deletions leave confidence attached to stale indices. | Edit, delete, undo and redo a flagged row. Highlight, count, focus and downloaded values must refer to the same cells throughout. Measure typing responsiveness on the largest advertised table. |
| P0 · Input and recovery | Share one allowlist across picker, drop and paste. Verify decodability and bound decoded dimensions as well as compressed size. Check TIFF preview and OCR separately across supported browsers, then implement a decoder or remove TIFF from launch copy. Keep the previous editable table until a replacement succeeds. | Check malformed, oversized, huge-dimension, empty and unsupported inputs, a failed replacement, and repeat selection. Every error leaves a usable next action and preserves existing edits. |
| P0 · Worker lifecycle | Route progress to the active job, display loading/recognition/grouping as distinct stages, and guard success, failure and progress with a job ID. Add cancellation that terminates active OCR and recreates a worker on retry. Bound stalled downloads. Today cancellation is checked around recognition and a replacement waits in the queue. | Start A, select B, cancel, then retry. Only the active job may change the screen. Repeat with first-load network failure and two warm-cache conversions. |
| P0 · Export integrity | Centralize the ordered matrix for all outputs. Write XLSX values as explicit text by default to preserve identifiers. Define safe literal handling for formula-like text in CSV and TSV, including headers. Handle embedded tabs, newlines, quotes and Unicode. Catch clipboard and download errors. Currently absent clipboard support can still show a success message. | Open XLSX and CSV in Excel and LibreOffice and paste TSV into a sheet. Check leading zeros, negative amounts, formula-like labels, multiline cells and column counts. Document any text-format limitations. Denied clipboard access must offer a working alternative. |
| P0 · First-use reliability and privacy | Pin and host the OCR worker, compatible core variants and English model alongside the app. Set workerPath, corePath and langPath for the installed version. Describe downloads, local processing, session lifetime and hosting logs in Help. Inspect a clean-browser network trace through export. | Staging completes a cold conversion with third-party network requests blocked. No image bytes, cell values or filenames leave the browser. Publish measured download size and first-use timing. [Tesseract local installation guide](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md) |
| P0 · Dependencies and delivery | Review locked production and build dependencies. The workbook path imports the legacy npm SheetJS distribution. Evaluate a maintained upstream build, verify provenance, pin the chosen artifact and rerun export fixtures. Record advisory applicability to this write-only use. Add CI running clean install, lint, tests and production build on a pinned Node version. | A fresh checkout passes CI. Retain the dependency review and exported fixtures with the release. [SheetJS installation guidance](https://docs.sheetjs.com/docs/getting-started/installation/frameworks/) |
| P0 · Hosting and recovery | Use the existing Compose public profile on an owner-controlled host. Set the real DOMAIN, configure DNS and persist Caddy volumes. In nginx.conf restrict immutable caching to fingerprinted files, verify security headers on each response type, and return real 404s for missing OCR assets. Test a worker-compatible content security policy on staging. Build a versioned image once, retain its predecessor and rehearse switching back. | External HTTPS loads the app, /healthz responds, cold OCR and export succeed, and rollback restores the known-good artifact. Monitor both uptime and a periodic synthetic conversion using a public test image. |
| P1 · Support and public materials | Replace Vite boilerplate in README with a supported-format matrix, example, limitations, reproducible checks and release instructions. Choose a monitored support address. Publish a privacy explanation and list bundled component/model notices. If publishing the source, confirm ownership and choose its license. | A new tester runs the project from a clean checkout and can report a problem without sharing their document. A named owner handles launch-week reports. |

## Required UI changes

| Where | Change in order | How to verify |
|---|---|---|
| First visit | Make “Choose image” the primary action. Place supported formats, English-language scope and local processing beside it. Add one synthetic “Try a sample” that runs the real pipeline. Collapse the second upload prompt until a document exists. | A first-time visitor can reach a reviewed workbook without instructions or a personal document. |
| Processing and failure | Show “Downloading English OCR” on first use, followed by “Reading image” and “Building table”. Put Cancel and Retry beside status. Add an accessible status region and persistent inline errors with recovery actions. | With slow or blocked networking, a keyboard or screen-reader user can identify the current step and recover. |
| Review | Keep the source and table aligned on desktop. Add a visible focus target and non-color marker for uncertain cells. Support “Next cell to check”, editable headers, and explicit “Mark reviewed”. Keep row actions visible on touch and keyboard focus. Enable panning at high zoom. | A tester locates and corrects an uncertain amount using only a keyboard, then repeats on a phone. |
| Small screens | Give Image and Table accessible selection and keyboard behavior. Increase small controls and low-contrast 9–10 px labels. Handle long filenames and let only the grid scroll horizontally. Preserve a visible privacy explanation on mobile. | Check 320, 390, 768 and 1024 px widths, 200% zoom, long filenames, and touch deletion. Record screenshots and keyboard results. |
| Finish and restart | Group Download Excel, CSV and Copy TSV at review. Show success only after the operation succeeds. Rename Reset to describe its effect, retain Undo, and distinguish clearing the table from starting another image. Wire the currently inactive Help button to format, privacy and support information. | A pilot user can export, recover an accidental clear and start the next table without reloading. |

## Four-week delivery plan

| Dates | Accountable role | Work in sequence and exit condition |
|---|---|---|
| 12–18 Dec | Product owner + developer | Confirm domain, host, launch owner and supported devices. Set up staging and CI. Freeze fixture labels, measure the untouched OCR baseline, then address header, gutter and sparse-row loss. Exit with a reproducible scorecard and a staging URL. |
| 19–25 Dec | Developer | Finish confidence/history, input validation, worker recovery and export handling. Deliver first-run, review and mobile UI changes. Exit with the original-to-export flow demonstrated on desktop and phone. |
| 26 Dec–1 Jan | Developer + QA | Host runtime assets, measure cold/warm runs, test privacy and dependencies, and exercise Excel/LibreOffice outputs. Run held-out fixtures and keyboard/mobile checks. Exit with measured results, triaged defects and a versioned release candidate. |
| 2–8 Jan | Product owner + QA | Pilot with five people who regularly retype tables. Ask each to convert, correct and export unaided. Proposed gate is at least four of five completing the task, with no unresolved data-loss or privacy failures. Retest fixes, verify monitoring, rehearse rollback, and name the release operator. |
| 9–12 Jan | Release operator | Target 9 Jan for public beta after all P0 gates pass. Promote the tested image, verify HTTPS, run an external cold conversion and reopen the download. Reserve 10–12 Jan for fixes. Roll back on wrong-column exports, external document disclosure or widespread conversion failure. If a P0 remains open, keep the pilot restricted and publish the specific blocker. |

The hosting and DNS owner must supply the deployment destination and access before the staging milestone. The final go-live record should identify the URL, release commit and image digest, measured accuracy and timings, browser/device matrix, rollback target and support owner. This review delivered local fixes and a release plan. Deployment and those production measurements remain outstanding.
