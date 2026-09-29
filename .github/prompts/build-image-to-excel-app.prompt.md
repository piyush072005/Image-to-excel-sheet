---
description: "Turn this React image-to-Excel demo into a working production-ready image table extraction website"
name: "Build Image To Excel App"
argument-hint: "Optional constraints such as OCR provider, deployment target, privacy requirements, or supported document types"
agent: "agent"
---
You are taking ownership of the existing workspace and must turn it into a genuinely working image-to-Excel web application, not a visual mockup.

User constraints or preferences:
${input:constraints:Optional OCR provider, deployment target, privacy requirement, or document type constraints; leave blank to choose sensible defaults.}

## Starting point

- Inspect the repository before editing. It is a React + TypeScript + Vite app.
- Preserve the existing product intent and visual language in `src/App.tsx`, `src/App.css`, and `src/index.css` unless a change is required for usability or correctness.
- The app already uses `xlsx` for workbook generation and `lucide-react` for icons. Reuse existing dependencies and patterns where sensible.
- Treat simulated sample data, fake extraction timers, and demo-only states as temporary implementation. Replace them with real behavior.
- Check for a workspace design reference such as `Spotify/DESIGN.md` before changing the interface. Follow it when present.

## Required outcome

Build the smallest maintainable architecture that supports this complete user journey:

1. User selects, drops, pastes, or replaces an image containing one or more tables.
2. The app validates the file, shows a useful preview, and reports actionable errors.
3. A real OCR and table-structure extraction pipeline reads the image and produces rows and columns from the actual uploaded file.
4. The user can review and correct the extracted cells, add or remove rows and columns, and see uncertain values clearly.
5. The user exports the reviewed data as a valid `.xlsx` file and, where already supported, CSV or tab-separated text.
6. The workflow remains usable on desktop and mobile, with accessible keyboard and screen-reader behavior.

## Implementation decisions

- First determine whether a reliable browser-only solution is practical for this repository. Prefer client-side processing for privacy if quality is acceptable, but do not pretend that local extraction works when it is only a placeholder.
- If an OCR or table-extraction library is needed, add a maintained package with the minimum necessary dependencies and explain why. Handle model/runtime loading, progress, cancellation, cleanup, and errors.
- If accurate extraction requires a server or external OCR API, implement a clear adapter boundary and a local/mock-free development path. Document required environment variables, request/response shapes, deployment assumptions, privacy implications, and how a user can run it locally. Never hard-code credentials or silently send images to an undocumented service.
- Do not train a custom AI/ML model unless the existing requirements and available data demonstrate that it is necessary. Start with a proven OCR/table extraction approach, then leave a clean extension point for a future model if needed.
- Use typed domain models for source files, extraction status, tables, cells, confidence, and validation errors. Keep extraction logic separate from React presentation code.
- Ensure object URLs, workers, and other resources are cleaned up. Prevent stale asynchronous extraction results from overwriting a newer upload.
- Do not lose user edits during re-rendering. Make undo/redo behavior correct for all table mutations, including cell edits if the existing UX promises undo/redo.
- Make export robust: preserve headers and cell order, escape CSV correctly if applicable, use a stable worksheet name, and derive a safe output filename from the source image.
- Support realistic edge cases: no detectable table, multiple tables, merged cells, rotated or low-resolution images, empty cells, duplicate headers, very large files, unsupported formats, OCR failure, cancellation, and repeated uploads.

## UI and UX requirements

- Keep the existing focused image-plus-spreadsheet workflow, but ensure every visible state corresponds to real application state.
- Include clear idle, validating, loading OCR/model, extracting, review, exporting, success, empty-result, and failure states.
- Show extraction progress when the implementation can measure it; otherwise use honest indeterminate progress text.
- Make the primary action obvious without adding a marketing landing page.
- Preserve useful controls such as image preview, zoom, replace/upload, table editing, confidence review, undo/redo, export, CSV, and copy if they work correctly.
- Do not expose internal implementation details or tell users to edit source code to complete normal tasks.
- Use accessible labels, focus management for errors and completed exports, keyboard-operable controls, semantic table markup, and sufficient color contrast.
- Keep layout stable while OCR is running and make long cell values usable without overlap or accidental resizing.

## Engineering workflow

1. Inspect the existing source, styles, configuration, and package scripts. Identify which behavior is currently mocked and where the owning logic should live.
2. State a short implementation hypothesis and the cheapest check that can disprove it before making the first edit.
3. Implement the smallest coherent end-to-end slice first: real image input -> real extraction -> editable table -> working export.
4. Add focused tests or lightweight validation for extraction normalization, malformed/empty OCR output, filename handling, and export data shape wherever the repository supports tests. Do not introduce a large test framework just for ceremony.
5. Run the narrowest relevant validation immediately after each substantive edit, then run `npm run lint` and `npm run build` before finishing.
6. If browser interaction is available, exercise upload, extraction, editing, and download behavior at desktop and mobile widths. Otherwise, document the manual verification steps and any limitation.
7. Update `README.md` with setup, supported formats, processing/privacy behavior, OCR limitations, configuration, and deployment instructions.

## Quality bar

- No fake extraction timers, hard-coded invoice rows, or success messages that claim work happened when it did not.
- No TypeScript errors, lint errors introduced by this task, broken imports, leaked object URLs/workers, or unhandled promise rejections.
- Do not rewrite unrelated code or replace the established design without evidence that it blocks the required behavior.
- If an external service is unavoidable, fail clearly when it is not configured and provide a safe local development experience rather than silently falling back to fabricated data.

At the end, summarize the files changed, the extraction approach and its tradeoffs, commands run, manual verification performed, required environment variables, and any remaining limitations. Do not claim the app is production-ready if a required OCR service or deployment dependency is still missing.
