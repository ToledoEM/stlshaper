# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

## [0.9.2] - 2026-12-25
### Added
- *Export to slicer* menu in the top bar, between *Export STL* and *Export Settings*. It opens the deformed model in PrusaSlicer, OrcaSlicer or PreForm (3.66 or later). The model is uploaded to Prusa's servers, which give the slicer a link that lasts 30 minutes; nothing is uploaded unless a slicer is chosen. The limit is 100 MB. PreForm is not offered on Linux, and the button is hidden on phones and tablets.
- Interface languages: English, Spanish, Simplified Chinese, German, French, Japanese and Korean. A dropdown with a translate icon sits in the top bar, left of the theme toggle. English is the default; the choice is saved in the browser and restored on the next visit.
- Everything the interface shows is translated: top bar, deformation panel, sliders and options, chain bar, scale prompt, welcome dialog, and the status and stats messages. Switching language also redraws the current status line, stats and chain slots.
- Technical terms (deformation and parameter names) are translated only where the term was found in an established localized source, mainly Blender's official translations and manual, and Wikipedia. Terms with no source, or an ambiguous one, stay in English, as do proper names such as IDW Shepard, Perlin and Menger Sponge. `i18n.js` lists the sources and the terms kept in English.
- `i18n.js`: the translation dictionaries and the code that applies them. It needs no library and makes no network requests.
- 33 tests: every language has the same keys and placeholders as English, every key used in `index.html` exists, and switching language translates both the markup and the runtime messages.
- 18 tests for the slicer menu, covering the menu itself, the links it builds, the failure cases and the systems it is offered on. Uploads are mocked. The suite now has 616 tests.
- Cloudflare Web Analytics on the app page.
- ESLint, run with `npm run lint` and by a Lint workflow that fails on any error.

### Changed
- The documentation is built with Zensical instead of Quarto, from `docs/index.md`. A workflow spellchecks it, builds it in strict mode and publishes it with the app to the `gh-pages` branch. The generated `_site/` folder is no longer kept in the repository.

### Security
- Updated Vite from 8.3.5 to 8.4.5, which fixes a critical remote code execution flaw in its development server (CVE-2026-140097), and updated cross-spawn, minimatch and ws. Together they clear seven Dependabot alerts (2 critical). All four are development dependencies and none is loaded by the app.

### Fixed
- Returning to "Ready" three seconds after a successful load or deformation depended on the English word "successfully" in the message. It now uses an explicit flag, so it works in any language.

## [0.9.1] - 2026-11-01
### Security
- Upgraded the test tooling, Vitest and `@vitest/coverage-v8`, from 2.1.9 to 5.0.5, clearing 17 Dependabot alerts (3 critical). This updates Vite from 5.4.21 to 8.3.5 and source-map-js from 1.2.1 to 1.2.2, and removes tinypool, esbuild, minimatch and brace-expansion from the dependency tree. All of these are development dependencies used only to run the tests. None of them is loaded by the app, which still runs entirely in the browser on local files.
- CI workflow now runs with read-only `contents` permission.
- The test helper that loads `index.html` strips `<script>` tags by parsing the page instead of using a regex, which CodeQL flagged as an incomplete filter.

### Changed
- New coverage baseline for Vitest 5: statements 97% and branches 89%, with lines and functions still at 98%. Vitest 5 also counts the implicit else of guards such as `if (el) { ... }`. On the same code and tests, branch coverage measured 93.77% under Vitest 2 and 88.47% under Vitest 5, while line coverage rose.
- Two new tests: one boots the app with the optional controls removed, and one imports `worker.js` outside a worker. They bring the suite to 561 tests and `worker.js` back to 100% branch coverage.

## [0.9.0] - 2026-09-05
### Added
- Deformation chaining: a three-slot bar along the bottom of the viewport composes up to three deformations in order, each stage fed the previous stage's output instead of restarting from the original mesh. Click a slot to point the existing parameter panel at it, *Set Slot* to commit the current deformation and settings, *Calculate Output* to run the chain.
- Chain recipes in settings files: exports gain a `chain` array and imports fill the slots from it. Files written before chaining still load as a single deformation, and a chain file also carries the single-deformation fields so it degrades gracefully in older builds.
- A triangle-count projection that refuses to run a chain whose output would exceed 5,000,000 triangles, naming the slot responsible. Tessellate multiplies triangles fourfold per step, so three maxed-out slots would otherwise multiply the mesh by 262,144 and take the tab down.
- Test suite: 559 tests via Vitest and jsdom, covering 98% of `main.js` and 100% of `worker.js`, with coverage reported to Codecov and floors enforced in `vitest.config.js` so a regression fails the build.
- Regression tests for every defect fixed in this release, each verified to fail against the unfixed code.
- Noise type selector: white noise (the original hash) or Perlin, a coherent value-noise field that displaces in lumps rather than static.
- Seed control for the Noise deformation.
- CI workflow: JavaScript syntax checks, control-wiring validation, HTML validation.
- `scripts/check-control-ids.mjs`, which verifies that every deformation has its panel, every slider binds an element that exists, and the functions mirrored between `main.js` and `worker.js` have not drifted apart.
- IDW settings exports now record the control points actually used, so a recipe reproduces on re-import instead of regenerating different points.

### Fixed
- Perspective Distortion in exponential mode produced discontinuities at 10,000-vertex chunk boundaries; the normalization basis is now computed over the whole mesh.
- A failing worker left the app waiting forever with the status stuck on "Processing". Failed chunks now fall back to their original vertices and the operation always completes.
- Importing spherize or perspective settings updated the values but left every slider and the vanishing-point widget showing the previous state.
- Loading an STL threw if a value label was absent from the page.
- Vertex merge with epsilon 0 collapsed the entire mesh to a single point.
- The progress bar stayed stranded mid-fill after a failed deformation.
- Deformed geometries were never released, leaking GPU memory on each run.
- Binary STL loading produced two normals per vertex, leaving the normal attribute double-length and the mesh mis-shaded.
- Loading an STL smaller than 84 bytes threw a RangeError before the parser could read it.
- An indexed mesh lost its index through a worker deformation: the index was stored as a bare typed array with no `count`, so nothing drew.
- Stale vertex normals of the wrong length survived recalculation.
- IDW's interior-point sampling used a front-facing material, so rays cast from inside a mesh hit nothing and every candidate point was rejected.
- Importing IDW settings before the scene existed threw while adding markers.

### Changed
- `generateCurrent` is split: the per-deformation work moves into `runDeformation(geometry, key, params)`, which takes the geometry to operate on and returns the result. Single-deformation behaviour is unchanged.
- `generateIDWControlPoints` accepts the geometry to sample, defaulting to the loaded model, so a chained stage places control points inside the mesh it is actually deforming.
- `_quarto.yaml` is tracked, and the site build now includes the application itself; previously `_site` held a page whose scripts were missing.
- Sample STLs (54 MB) are excluded from the deployed site.
- Removed the unused Three.js shim and dead branches in `worker.js`.
- `CLAUDE.md` is no longer tracked in git.
- `main.js` and `worker.js` now carry ES module exports so the test suite can import them; both are loaded as modules by the page and the worker, and both guard their start-up side effects so importing them is inert.

## [0.8.0] - 2026-05-01
### Added
- Global scene, camera, and renderer exposure for browser console access.

### Changed
- Improved UI/GUI with enhanced styling and layout refinements.
- Canvas widget layout and interaction improvements.
- Documentation rendering and organization.

## [0.7.0] - 2026-04-21
### Added
- Perspective Distortion deformation with interactive vanishing-point picker widget.
- Circle canvas widget with draggable dot(s) to set distortion direction — dot position = stretch direction, centre = no effect.
- 1-point and 2-point mode: second orange dot adds a second independent vanishing point.
- Plane selector (XY / XZ / YZ) maps widget axes to model space.
- Linear and exponential falloff modes for distortion strength.
- Touch support for the canvas widget.

## [0.6.0] - 2026-02-10
### Added
- Importable deformation settings to reuse presets across STLs.
- On-screen axis gizmo with X/Y/Z labels.
- Multi-axis selection for axis-based deformations (twist, bend, ripple, hyper).

### Changed
- Axis gizmo placement and sizing for better visibility.
- Menger sponge now tessellates first, avoids edge carving, and refines removal logic.
- Tessellation range increased for more visible subdivision steps.
- Settings export now includes preprocess parameters.
- UI/camera interaction and performance improvements.

### Fixed
- Black/incorrect shading on some STLs by ensuring valid vertex normals.
- Assorted P0–P4 tracked issues and robustness fixes.

## Issue Set Definitions
### P0 (Critical)
- GPU memory leak from rebuilding meshes/materials without disposal. Leads to runaway memory use and degraded performance until the page becomes unusable.

### P1 (High)
- Bounds/centring invalidation: after `center()` the bounds are stale, breaking adaptive ranges and control-point placement.
- Camera UX scaling: fixed camera limits make small/large models hard to navigate; should scale to model size and offer reset.
- Rendering performance: recreating meshes on each update causes GC churn and frame drops; should update geometry/materials in place.

### P3 (Low)
- Help text/tooltips for controls.
- STL drag-and-drop.
- UI state persistence (local storage).
- Presets for quick exploration.
- Keyboard shortcuts for common actions.
- Accessibility improvements (labels/focus states).
- UI update throttling to reduce layout thrash.
- Optional help modal with examples.

### P4 (Unspecified)
- No P4 definition exists in the repo history. Add criteria and items here if/when P4 is introduced.

## [0.5.0] - 2026-02-08
### Changed
- Updated GUI and camera behaviour.

### Fixed
- Addressed P0, P1, P3, and P4 issue sets.

## [0.4.0] - 2025-10-28
### Added
- Settings workflow groundwork.
- Web worker processing for performance.

### Changed
- General refinements and cleanup.

## [0.3.0] - 2025-10-27
### Added
- Initial autoloader workflow.

## [0.2.0] - 2025-10-06
### Changed
- Bug fixes and iterative improvements.

## [0.1.0] - 2025-10-04
### Added
- Initial project scaffold and documentation.

### Changed
- Early scaling and info adjustments.
