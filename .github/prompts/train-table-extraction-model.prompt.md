---
description: "Train or fine-tune a table-image extraction model from a labeled dataset and integrate it into this image-to-Excel app"
name: "Train Table Extraction Model"
argument-hint: "Dataset path, annotation format, target deployment, privacy constraints, or preferred model; leave blank to inspect the workspace"
agent: "agent"
---
You are responsible for improving the existing image-to-Excel application with a data-driven table extraction model.

Dataset and constraints:
${input:dataset:Provide the dataset path, annotation format, target deployment, privacy requirements, or preferred model. Leave blank to inspect the workspace.}

## Goal

Use the supplied table-image dataset to produce more accurate structured tables, especially for:

- Correct column order and header recognition
- Empty cells between populated cells
- Numeric columns such as Qty, Price, Amount, and totals
- Row-number gutters and summary rows
- Merged cells, multiple layouts, low-quality scans, and variable text lengths

The final result must be integrated into the existing React + TypeScript + Vite application. It must be a real working workflow, not a placeholder model, hard-coded correction, fabricated training result, or UI-only demo.

## Inspect before changing anything

- Inspect the repository, package scripts, current OCR implementation, and [README](../../README.md).
- The current browser extractor is in `src/lib/tableExtraction.ts` and uses Tesseract.js plus geometry-based grouping. Treat it as the baseline to measure against, not as ground truth.
- Check for dataset files, labels, annotation schemas, notebooks, Python environments, model configuration, and deployment configuration.
- Do not assume the dataset is correctly labeled. Report missing, malformed, ambiguous, or inconsistent labels before training.
- State one falsifiable implementation hypothesis and the cheapest check that could disprove it before the first edit.

## Dataset requirements

Accept common forms such as:

- Image plus JSON/CSV/JSONL table records
- Image plus cell bounding boxes and row/column indices
- Image plus HTML tables
- Image plus spreadsheet ground truth
- OCR tokens with table structure annotations

If labels are not sufficient for supervised training, create a small validation/conversion utility only when it can be deterministic and documented. Never infer ground-truth values from the current model output and call them labels without explicit approval.

Validate and report:

- Image/label pairing and unreadable files
- Duplicate or conflicting examples
- Missing cells, headers, and empty-cell representation
- Column order consistency
- Row and column counts
- Character encoding and numeric formats
- Class or layout imbalance
- Leakage risks from near-duplicate images

Split data by document/template source where possible, not merely random image rows. Keep training, validation, and test sets separate, and never tune against the final test set.

## Model strategy

1. Establish a measurable baseline using the current Tesseract.js and geometry pipeline.
2. Prefer a proven pretrained table-recognition or document-AI model before proposing custom training. Consider options such as Table Transformer, PaddleOCR table recognition, or another maintained model appropriate to the annotation format.
3. Fine-tune only if the dataset is large and consistent enough to support it. Explain the model choice, input/output schema, compute requirements, license, expected accuracy, and maintenance cost.
4. Separate OCR text recognition from table-structure recognition when that gives a more reliable system. Preserve OCR text and bounding boxes so the model does not need to relearn text recognition unnecessarily.
5. Do not train a model merely to solve one screenshot. The solution must generalize to held-out images and must beat the baseline on the relevant metrics.

## Evaluation

Implement a reproducible evaluation script or notebook that reports, at minimum:

- Table detection success rate
- Row and column count accuracy
- Cell occupancy accuracy, including empty cells
- Cell-level exact match and normalized text accuracy
- Header/order accuracy
- Numeric value accuracy
- Summary-row accuracy
- End-to-end table-to-Excel accuracy
- Baseline versus trained/fine-tuned model comparison

Include representative examples of failures and explain whether each failure comes from OCR, table geometry, header semantics, or post-processing. Do not report only a single overall score.

## Integration requirements

- Keep the extraction engine behind a typed adapter boundary so the app can choose the improved model or the current local fallback.
- If the model is small enough and licensing permits, provide a browser-compatible build with loading progress, caching, cancellation, and cleanup.
- If the model requires Python, GPU, or server-side dependencies, implement a clear API boundary instead of bundling an unusable model into the browser. Document the server setup, request/response schema, environment variables, privacy behavior, CORS, file-size limits, timeouts, and failure states.
- Never hard-code credentials, model secrets, or private endpoints.
- Never silently fall back to fabricated rows. A missing model or backend must produce an honest actionable error.
- Preserve the current UI workflow: upload/drop/paste, image preview, progress, review/edit, confidence indicators, undo/redo, XLSX export, CSV, and copy.
- Preserve empty cells and original row/column positions through the entire pipeline.
- Keep user edits separate from model output and do not overwrite edits with late asynchronous results.
- Add model version and extraction metadata where useful for debugging, without exposing unnecessary implementation details to normal users.

## Engineering workflow

1. Inspect and validate the dataset and current baseline.
2. Choose the smallest credible model approach and explain why custom training is or is not justified.
3. Add reproducible preprocessing, training/fine-tuning, evaluation, and inference scripts only when needed.
4. Train or fine-tune using the supplied data, recording configuration, random seed, dependencies, and output artifacts.
5. Evaluate on the held-out test split and compare against the current baseline.
6. Integrate inference into the app through the appropriate adapter.
7. Add focused tests for annotation conversion, empty-cell preservation, column order, numeric fields, summary rows, malformed model output, and fallback/error behavior.
8. Update `README.md` with dataset format, training commands, evaluation commands, model artifacts, deployment, licensing, privacy, and known limitations.
9. Run the narrowest validation after each substantive change, then run the project lint/build checks and the model evaluation command.
10. Exercise the browser workflow with representative images at desktop and mobile widths when browser tooling is available.

## Quality bar

- No fabricated labels, fake metrics, hard-coded corrections tied to one image, or claims that a model was trained when training was skipped.
- No data leakage between training and test sets.
- No untracked large model files committed accidentally; use documented artifact storage or ignore rules where appropriate.
- No new TypeScript, Python, lint, build, or runtime errors.
- Do not remove the working local fallback unless the replacement is demonstrably better and operationally available.
- If the dataset is insufficient or the environment cannot train the chosen model, stop at the highest honest stage: provide the diagnosis, baseline measurements, exact blocker, and the next command or data requirement instead of pretending the task is complete.

At the end, summarize:

- Dataset validation findings
- Baseline and improved metrics
- Model and training/fine-tuning approach
- Files and scripts changed
- How to run training, evaluation, inference, and the website
- Required environment variables or model artifacts
- Privacy/licensing implications
- Remaining limitations and recommended next improvements
