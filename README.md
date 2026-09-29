# Tablecraft

Tablecraft extracts tabular data from an image, lets you correct the result, and downloads it as an Excel workbook.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Run Tablecraft

```bash
npm install
npm run dev
```

Run `npm run lint` and `npm run build` before deploying.

## Extraction and privacy

Images are validated and previewed locally. Tesseract.js performs OCR in the browser, then recognized words are grouped by their bounding boxes into lines and cells. Low-confidence cells are highlighted for review, and the edited table is exported with `xlsx` to `.xlsx`, CSV, or tab-separated clipboard text.

The first OCR run downloads the English language model from Tesseract.js's runtime source. Image data is processed in this browser and is not sent to an application server. No API keys are required.

## Supported input and limitations

PNG, JPEG, WEBP, and TIFF images up to 12 MB are supported. Clear, front-facing images with visible row and column spacing produce the best results. Complex merged cells, rotated documents, handwriting, and multiple unrelated tables may require manual correction. This is a browser OCR and geometry-based extractor, not a custom trained model.
