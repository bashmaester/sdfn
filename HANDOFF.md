# Hyperform handoff

## Immediate issue: preview does not load

The user reports that the app page does not load, including after repeated server restarts. **The root cause is not known; do not treat HTTP 200 as confirmation that the app works.** We have not obtained a browser console error, network trace, screenshot, or a description of whether the failure is a blank page, an error, or a loading spinner.

- The Vite server was last started as process `hyperform-preview-07fa7e67`, listening on `0.0.0.0:5173` with `npm run dev -- --host 0.0.0.0 --port 5173 --strictPort`. Process IDs may change between sessions; inspect before restarting.
- `vite.config.ts` permits `.e2b.app` preview hosts. An earlier 403 host rejection was fixed. Curl requests with a preview-like `Host` returned HTTP 200 for `/` and `/src/main.tsx`; that only verifies server responses inside the sandbox, not browser rendering or external proxy reachability.
- Rendering the React app to a string using Vite SSR succeeded. This does not run browser effects, WebGL initialization, shaders, or the preview proxy.
- A headless-browser investigation was attempted by installing `playwright-core` and `@sparticuz/chromium` with `--no-save --package-lock=false`. Chromium could not launch because the sandbox lacks `libnspr4.so`, `libnss3.so`, and `libnssutil3.so`; `apt-get install` could not locate packages. These temporary packages are not part of `package.json` or the lockfile. No browser test was completed.

### Recommended next steps

1. Reproduce using a real browser against the actual live preview URL. Capture the exact browser error, failing network requests, console exceptions, and WebGL/shader errors. Check proxy reachability separately from application rendering. Ask the user for the error or screenshot if browser access is unavailable.
2. Inspect `src/main.tsx`, `src/app/App.tsx`, `src/editor/Viewport.tsx`, `src/renderer/SDF4Renderer.ts`, and `src/renderer/shaders/`. In particular, WebGL creation happens inside a React effect and could fail in unsupported environments; shader compilation and uniform limits have not been validated. These are hypotheses, not diagnosed causes.
3. Add a browser-level regression test that checks that the UI mounts and the viewport renders or displays a meaningful WebGL error. Avoid claiming a fix until verified in the preview.

## Project state

The original request is to implement the extensive Hyperform 4D SDF modeler specification provided earlier in the conversation, with GitHub Pages CI and periodic deployment, deployable from any branch. The current code is **an incomplete prototype**, not the full spec.

- `src/math4/`: 4D vectors, matrices, quaternion-pair rotations, transforms, slices, and bounds.
- `src/sdf/`, `src/scene/`: primitive fields, Boolean operations, modifiers, scene representation, generated GLSL and CPU evaluator.
- `src/renderer/`, `src/editor/`: WebGL2 Three.js raymarching, viewport, hierarchy, inspector, primitive palette, and slice navigator.
- `src/app/`: React workspace and Zustand editor state. `src/examples/`: example scenes.
- `src/io/`: scene JSON and experimental STL slice mesh extraction. Extraction does not guarantee valid or watertight meshes.
- `src/animation/`, `src/physics4/`: experimental modules, not integrated into the editor.
- `tests/`: 17 unit tests. Most recent `npm test` and `npm run build` passed before the last server restarts. There are no browser, GPU shader, or rendering regression tests.
- `README.md` lists limitations and run instructions.

Major unfinished features include reliable rendering and near-tangent handling, hierarchical transforms, GPU/CPU equivalence validation, robust mesh extraction and GLB export, node graph, extensive interaction and visualization features, and integrated animation and physics. Existing shader/compiler/physics code should be treated as experimental until verified. See the original specification for full acceptance criteria.

## CI / deployment

`.github/workflows/pages.yml` was added for tests/builds on PRs, Pages deployments for pushes on any branch, manual dispatch with an optional ref, and a weekly schedule. GitHub Pages was observed configured for GitHub Actions at `https://bashmaester.github.io/sdfn/`. **No workflow has been pushed or run and no deployment has been verified.** GitHub schedules and the workflow-dispatch UI require the workflow to exist on the default branch; repository environment branch restrictions may also affect deployments. All branches deploy to the same Pages site, not separate previews.

## Git and environment

Current branch: `arena/0813686e-sdfn`, based on `d83e84305b53463b49299d0182ca130aac5e601a`. Existing work is uncommitted and unpushed: `README.md` is modified and the application, tests, configuration, and workflow are untracked. Preserve all existing changes; do not switch branches. `node_modules` is ignored and not guaranteed to persist. Run `npm ci` to restore dependencies if needed.
