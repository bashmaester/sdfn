# Hyperform

An experimental browser-based 4D SDF modeling prototype. A 3D camera views a slice through a persistent four-dimensional field; the slice offset and orientation can be changed independently of the geometry.

## Run locally

Requires Node.js 20 or newer and a browser with WebGL2.

```sh
npm ci
npm run dev
```

Run `npm test` for the unit tests and `npm run build` to type-check and build the static site. The project uses relative asset URLs so the output can be served from a GitHub Pages project path.

## Using the prototype

Choose **Create** to add primitives and wrap the selection in Boolean operations or modifiers. Select nodes in the hierarchy or viewport, change primitive parameters and 4D transforms in the inspector, and navigate the slice using the purple fourth-dimension bar. Use **Wireframe** in the viewport toolbar to show see-through procedural slice-space surface wires, including surfaces behind gaps (not extracted triangle edges; up to eight crossings per ray). Scenes can be saved as JSON and reloaded; STL export samples the current slice within a fixed region. Examples are available in the top bar.

## GitHub Pages

The Pages site is configured for GitHub Actions. The workflow in `.github/workflows/pages.yml` tests and builds pull requests, deploys pushes from **any branch**, and redeploys weekly from the default branch. The most recent deployment replaces the one Pages site; branches do not have isolated preview URLs. After the workflow exists on the default branch, it can also be launched with **Actions → Build and deploy Pages → Run workflow**, optionally specifying a branch, tag or commit in `ref`. Repository environment restrictions must permit the branch being deployed. Scheduled runs use the default branch; scheduling is subject to GitHub Actions availability and can be disabled by GitHub for inactive repositories.

## Status and limitations

This is not a complete implementation of the draft specification. It includes an initial 4D math and scene representation, CPU evaluator, generated GLSL raymarcher, basic editor, scene JSON, exploratory mesh extraction, and experimental physics and animation modules. The physics and animation modules are not integrated into the editor. Hierarchical transforms, validated near-tangent intersection solving, full CPU/GPU equivalence, robust mesh extraction, GLB export, a node graph, and many rendering and interaction features remain to be implemented. The STL exporter is a basic sampling prototype and does not guarantee a watertight or correctly triangulated mesh. Distorted fields are approximate; no safety guarantee is made. Shader output and GPU behavior have not yet been validated with automated browser regression tests.
