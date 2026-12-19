import { SDFNode, Material4, defaultMaterial, makeId } from '../scene/SceneNode';
import { Transform4 } from '../math4/Transform4';
import { Vector4 } from '../math4/Vector4';
import { Rotation4 } from '../math4/Rotation4';
import { Slice4 } from '../math4/Slice4';
import { defaultParams } from '../sdf/primitives/Primitives';
import { defaultRenderSettings, defaultCamera } from '../scene/Scene4';

export interface ExampleScene { id: string; name: string; description: string; roots: SDFNode[]; materials: Material4[]; slice: Slice4; }

function prim(kind: any, name: string, materialId: string, pos?: [number,number,number,number], rot?: any, params?: any): SDFNode {
  return {
    id: makeId(kind), name, type: 'primitive', primitive: kind,
    enabled: true, visible: true, locked: false,
    transform: new Transform4(
      pos ? Vector4.fromArray(pos) : new Vector4(0,0,0,0),
      rot ?? Rotation4.identity(),
      new Vector4(1,1,1,1), new Vector4(0,0,0,0)),
    materialId, parameters: { ...defaultParams(kind), ...(params ?? {}) },
  } as SDFNode;
}
function bool(op: any, name: string, children: SDFNode[], smoothing = 0): SDFNode {
  return { id: makeId('bool'), name, type: 'boolean', operation: op, smoothing, children, enabled: true, visible: true, locked: false, transform: Transform4.identity() } as SDFNode;
}
function mod(kind: any, name: string, child: SDFNode, params: any): SDFNode {
  return { id: makeId('mod'), name, type: 'modifier', modifier: kind, parameters: params, child, enabled: true, visible: true, locked: false, transform: Transform4.identity() } as SDFNode;
}
function mat(id: string, name: string, color: [number,number,number], extra?: Partial<Material4>): Material4 {
  return { ...defaultMaterial(id, name), color, ...extra };
}

export function getExamples(): ExampleScene[] {
  const examples: ExampleScene[] = [];

  // 1. The fourth dimension
  {
    const m1 = mat('m-sphere', 'Sphere Coral', [0.9, 0.4, 0.3]);
    const m2 = mat('m-box', 'Box Teal', [0.2, 0.7, 0.7]);
    const m3 = mat('m-spher', 'Spherinder Violet', [0.6, 0.4, 0.9]);
    examples.push({
      id: 'fourth-dimension', name: 'The Fourth Dimension',
      description: 'Hypersphere vs hyperbox vs spherinder — move through W to compare cross-sections.',
      materials: [m1, m2, m3],
      roots: [
        prim('sphere4', 'Hypersphere', 'm-sphere', [-1.6, 0, 0, 0]),
        prim('box4', 'Hyperbox', 'm-box', [0, 0, 0, 0]),
        prim('spherinder', 'Spherinder', 'm-spher', [1.6, 0, 0, 0]),
      ],
      slice: Slice4.xyz(0),
    });
  }

  // 2. Rotating tesseract
  {
    const m = mat('m-tess', 'Tesseract Amber', [0.95, 0.7, 0.25], { texture: { kind: 'checker', frequency: 2 } });
    const rot = Rotation4.fromPlaneAngles({ XY: 0.3, XZ: 0.2, XW: Math.PI/4, YZ: 0.1, YW: 0.2, ZW: Math.PI/6 });
    examples.push({
      id: 'rotating-tesseract', name: 'Rotating Tesseract',
      description: 'Rounded hypercube with XW/ZW rotations — the flagship 4D demo.',
      materials: [m],
      roots: [prim('roundedBox4', 'Tesseract', 'm-tess', [0,0,0,0], rot, { halfSize: [1.1,1.1,1.1,1.1], roundRadius: 0.12 })],
      slice: Slice4.xyz(0.25),
    });
  }

  // 3. Carved hypercube
  {
    const mBox = mat('m-carve-box', 'Carved Box', [0.3, 0.5, 0.9]);
    const mCut = mat('m-carve-cut', 'Cutter', [0.9, 0.3, 0.3]);
    const box = prim('roundedBox4', 'Rounded Hypercube', 'm-carve-box', [0,0,0,0], undefined, { halfSize: [1.3,1.3,1.3,1.3], roundRadius: 0.15 });
    const cut = prim('sphere4', 'Hypersphere Cutter', 'm-carve-cut', [0.4, 0, 0, 0.3], undefined, { radius: 1.0 });
    examples.push({
      id: 'carved-hypercube', name: 'Hypercubes & Spherical Cuts',
      description: 'Smooth subtraction carves a cavity that appears and disappears through W.',
      materials: [mBox, mCut],
      roots: [bool('smoothDifference', 'Carved Hypercube', [box, cut], 0.12)],
      slice: Slice4.xyz(0.3),
    });
  }

  // 4. Clifford torus garden
  {
    const mA = mat('m-cliff-a', 'Clifford A', [0.3, 0.9, 0.5]);
    const mB = mat('m-cliff-b', 'Clifford B', [0.9, 0.5, 0.3]);
    const mC = mat('m-cliff-c', 'Clifford C', [0.5, 0.5, 0.95]);
    examples.push({
      id: 'clifford-garden', name: 'Clifford Torus Garden',
      description: 'Tubular Clifford tori — disconnected components merge and split through W.',
      materials: [mA, mB, mC],
      roots: [
        bool('union', 'Garden', [
          prim('cliffordTorusTube', 'Torus A', 'm-cliff-a', [-1.2, 0, 0, 0], undefined, { radii: [1.0, 1.0], thickness: 0.35 }),
          prim('cliffordTorusTube', 'Torus B', 'm-cliff-b', [1.2, 0, 0, 0.2], Rotation4.fromPlaneAngles({ XY: 0.5, XZ: 0, XW: 0.4, YZ: 0, YW: 0, ZW: 0.3 }), { radii: [0.9, 0.9], thickness: 0.3 }),
          prim('circleTube4', 'Circle Tube', 'm-cliff-c', [0, 0, 0, -0.3], undefined, { majorRadius: 1.4, minorRadius: 0.3 }),
        ]),
      ],
      slice: Slice4.xyz(0),
    });
  }

  // 5. Sculpture across W (twist + duocylinder)
  {
    const m = mat('m-sculpt', 'Sculpture', [0.85, 0.45, 0.75], { texture: { kind: 'bands', frequency: 1.5 } });
    const duo = prim('duocylinder', 'Duocylinder', 'm-sculpt', [0,0,0,0], undefined, { radiusXY: 1.1, radiusZW: 0.7 });
    const twisted = mod('twist', 'Twist XY/W', duo, { amount: 1.2 });
    const sphere = prim('sphere4', 'Hypersphere', 'm-sculpt', [0, 0, 0, 0], undefined, { radius: 0.6 });
    examples.push({
      id: 'sculpture-w', name: 'A Sculpture Across W',
      description: 'Twisted duocylinder — each W slice is a related but distinct 3D sculpture.',
      materials: [m],
      roots: [bool('smoothUnion', 'Sculpture', [twisted, sphere], 0.2)],
      slice: Slice4.xyz(0),
    });
  }

  // 6. Duocylinder rolling demo
  {
    const m = mat('m-duo', 'Duocylinder', [0.25, 0.8, 0.9]);
    examples.push({
      id: 'duocylinder', name: 'Duocylinder',
      description: 'Product of two disks — no conventional 3D equivalent. Rotate in XW/YW/ZW.',
      materials: [m],
      roots: [prim('duocylinder', 'Duocylinder', 'm-duo', [0,0,0,0], Rotation4.fromPlaneAngles({ XY: 0, XZ: 0, XW: 0.5, YZ: 0, YW: 0, ZW: 0.4 }), { radiusXY: 1.2, radiusZW: 0.8 })],
      slice: Slice4.xyz(0),
    });
  }

  return examples;
}

export function exampleToDocument(ex: ExampleScene): { roots: SDFNode[]; materials: Material4[]; slice: Slice4 } {
  return { roots: ex.roots, materials: ex.materials, slice: ex.slice };
}
export { defaultRenderSettings, defaultCamera };
