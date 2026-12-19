import { SDFNode, PrimitiveNode, Material4 } from '../../scene/SceneNode';
import { Vector4 } from '../../math4/Vector4';
import { primitiveBounds, evaluatePrimitive, PrimitiveKind, PrimitiveParams, primitiveFieldType } from '../primitives/Primitives';
import { applyBoolean, BooleanOp } from '../operations/Boolean';
import { applyDomainTransform, applyFieldTransform, displacePoint, ModifierKind, ModifierParams } from '../modifiers/Modifiers';
import { Bounds4, boundsUnion, boundsExpand, boundsFromCenterRadius } from '../../math4/Bounds4';
import { Transform4 } from '../../math4/Transform4';
import { FieldType } from '../Field';

export const MAX_NODES = 64;
export const MAX_MATERIALS = 32;

export interface CompiledScene {
  roots: SDFNode[];
  materials: Material4[];
  primitiveIndex: Map<string, number>; // node id -> uniform index
  /** GLSL scene field + material functions (without header). */
  glslField: string;
  glslMaterial: string;
  /** Uniform values for primitive transforms/params. */
  nodePos: Float32Array;
  nodeRotInv: Float32Array; // MAX_NODES * 16
  nodeScale: Float32Array;
  nodePivot: Float32Array;
  nodeMinScale: Float32Array;
  primA: Float32Array; // MAX_NODES * 4
  primB: Float32Array;
  primC: Float32Array;
  nodeMaterial: Int32Array;
  matColor: Float32Array;
  matRough: Float32Array;
  matMetal: Float32Array;
  matEmission: Float32Array;
  matEmissionStrength: Float32Array;
  matTexKind: Float32Array;
  matTexFreq: Float32Array;
  bounds: Bounds4;
  fieldType: FieldType;
  nodeCount: number;
}

function paramVectors(kind: PrimitiveKind, p: PrimitiveParams): { a: [number,number,number,number]; b: [number,number,number,number]; c: [number,number,number,number] } {
  switch (kind) {
    case 'sphere4': return { a: [p.radius ?? 1, 0,0,0], b: [0,0,0,0], c: [0,0,0,0] };
    case 'box4': return { a: p.halfSize ?? [1,1,1,1], b: [0,0,0,0], c: [0,0,0,0] };
    case 'roundedBox4': return { a: p.halfSize ?? [1,1,1,1], b: [p.roundRadius ?? 0.15,0,0,0], c: [0,0,0,0] };
    case 'plane4': return { a: p.normal ?? [0,1,0,0], b: [p.offset ?? 0,0,0,0], c: [0,0,0,0] };
    case 'capsule4': return { a: p.a ?? [-1,0,0,0], b: p.b ?? [1,0,0,0], c: [p.radius ?? 0.4,0,0,0] };
    case 'spherinder': return { a: [p.spherinderRadius ?? 1, p.halfHeight ?? 1, 0,0], b: [0,0,0,0], c: [0,0,0,0] };
    case 'duocylinder': return { a: [p.radiusXY ?? 1, p.radiusZW ?? 1, 0,0], b: [0,0,0,0], c: [0,0,0,0] };
    case 'circleTube4': return { a: [p.majorRadius ?? 1.2, p.minorRadius ?? 0.4, 0,0], b: [0,0,0,0], c: [0,0,0,0] };
    case 'cliffordTorusTube': return { a: [p.radii?.[0] ?? 1.2, p.radii?.[1] ?? 1.2, 0,0], b: [p.thickness ?? 0.4,0,0,0], c: [0,0,0,0] };
    case 'cell16': return { a: [p.radius ?? 1.5,0,0,0], b: [0,0,0,0], c: [0,0,0,0] };
    case 'ellipsoid4': return { a: p.radii4 ?? [1.4,1,1,1], b: [0,0,0,0], c: [0,0,0,0] };
  }
}

function transformBounds(b: Bounds4, t: Transform4): Bounds4 {
  // Transform 16 corners (conservative for rotations).
  const corners: Vector4[] = [];
  for (let i = 0; i < 16; i++) {
    const c = new Vector4(
      (i & 1) ? b.max.x : b.min.x, (i & 2) ? b.max.y : b.min.y,
      (i & 4) ? b.max.z : b.min.z, (i & 8) ? b.max.w : b.min.w);
    corners.push(t.localToWorld(c));
  }
  const min = new Vector4(Infinity,Infinity,Infinity,Infinity), max = new Vector4(-Infinity,-Infinity,-Infinity,-Infinity);
  for (const c of corners) {
    min.x = Math.min(min.x, c.x); min.y = Math.min(min.y, c.y); min.z = Math.min(min.z, c.z); min.w = Math.min(min.w, c.w);
    max.x = Math.max(max.x, c.x); max.y = Math.max(max.y, c.y); max.z = Math.max(max.z, c.z); max.w = Math.max(max.w, c.w);
  }
  return { min, max };
}

export function compileScene(roots: SDFNode[], materials: Material4[]): CompiledScene {
  const primitiveIndex = new Map<string, number>();
  const nodePos = new Float32Array(MAX_NODES*4);
  const nodeRotInv = new Float32Array(MAX_NODES*16);
  const nodeScale = new Float32Array(MAX_NODES*4);
  const nodePivot = new Float32Array(MAX_NODES*4);
  const nodeMinScale = new Float32Array(MAX_NODES);
  const primA = new Float32Array(MAX_NODES*4);
  const primB = new Float32Array(MAX_NODES*4);
  const primC = new Float32Array(MAX_NODES*4);
  const nodeMaterial = new Int32Array(MAX_NODES);
  const matIndex = new Map(materials.map((m, i) => [m.id, i]));
  let counter = 0;
  let bounds: Bounds4 | null = null;
  let fieldType: FieldType = FieldType.EXACT_DISTANCE;

  const rank = (ft: FieldType) => ({ EXACT_DISTANCE: 0, CONSERVATIVE_DISTANCE: 1, LIPSCHITZ_IMPLICIT: 2, APPROXIMATE_DISTANCE: 3, GENERAL_IMPLICIT: 4 }[ft]);
  const worsen = (ft: FieldType) => { if (rank(ft) > rank(fieldType)) fieldType = ft; };

  function registerPrimitive(n: PrimitiveNode): number {
    const idx = counter++;
    primitiveIndex.set(n.id, idx);
    const t = n.transform;
    nodePos.set(t.position.toArray(), idx*4);
    nodeRotInv.set(t.inverseLinearMatrix().elements, idx*16);
    nodeScale.set(t.scale.toArray(), idx*4);
    nodePivot.set(t.pivot.toArray(), idx*4);
    nodeMinScale[idx] = t.minScaleFactor();
    const pv = paramVectors(n.primitive, n.parameters);
    primA.set(pv.a, idx*4); primB.set(pv.b, idx*4); primC.set(pv.c, idx*4);
    nodeMaterial[idx] = n.materialId ? (matIndex.get(n.materialId) ?? 0) : 0;
    worsen(primitiveFieldType(n.primitive));
    const lb = transformBounds(primitiveBounds(n.primitive, n.parameters), t);
    bounds = bounds ? boundsUnion(bounds, lb) : lb;
    return idx;
  }

  // Pre-register all primitives for bounds + uniforms.
  function preWalk(nodes: SDFNode[]) {
    for (const n of nodes) {
      if (!n.enabled) continue;
      if (n.type === 'primitive') registerPrimitive(n);
      else if (n.type === 'boolean') preWalk(n.children);
      else preWalk([n.child]);
    }
  }
  preWalk(roots);
  if (!bounds) bounds = boundsFromCenterRadius(new Vector4(0,0,0,0), 3);

  // ---- GLSL generation ----
  const lines: string[] = [];
  const matLines: string[] = [];
  let fnCounter = 0;

  function genField(n: SDFNode): string {
    if (!n.enabled) return `1e9`;
    if (n.type === 'primitive') {
      const idx = primitiveIndex.get(n.id)!;
      const fn = `fieldPrim${fnCounter++}`;
      lines.push(`float ${fn}(vec4 p) { vec4 q = uNodeRotInv[${idx}] * (p - uNodePos[${idx}] - uNodePivot[${idx}]) + uNodePivot[${idx}]; float d = sd_${n.primitive}(q, uPrimA[${idx}], uPrimB[${idx}], uPrimC[${idx}]); return d * uNodeMinScale[${idx}]; }`);
      return `${fn}(p)`;
    }
    if (n.type === 'boolean') {
      const childExprs = n.children.filter(c => c.enabled).map(genField);
      if (childExprs.length === 0) return `1e9`;
      if (childExprs.length === 1) return childExprs[0];
      // Fold left-to-right for n-ary (binary ops use exactly 2 children).
      let expr = childExprs[0];
      for (let i = 1; i < childExprs.length; i++) {
        const fn = `fieldBool${fnCounter++}`;
        const k = n.smoothing;
        lines.push(`float ${fn}(vec4 p) { float a = ${expr}; float b = ${childExprs[i]}; float K = ${k.toFixed(6)}; return ${booleanGLSLExpr(n.operation)}; }`);
        expr = `${fn}(p)`;
      }
      return expr;
    }
    // modifier
    const childExpr = genField(n.child);
    const fn = `fieldMod${fnCounter++}`;
    const mp = n.parameters;
    let domain = `vec4 q = p;`;
    let fieldWrap = `float d = ${childExpr};`;
    if (n.modifier === 'twist') domain = `vec4 q = p; float ang = ${(mp.amount ?? 1).toFixed(6)} * q.w; float cc = cos(ang); float ss = sin(ang); q.xy = mat2(cc, ss, -ss, cc) * q.xy;`;
    else if (n.modifier === 'bend') domain = `vec4 q = p; float ang = ${(mp.amount ?? 0.5).toFixed(6)} * q.w * q.w; float cc = cos(ang); float ss = sin(ang); q.xy = mat2(cc, ss, -ss, cc) * q.xy;`;
    else if (n.modifier === 'repeat') {
      const per = mp.period ?? [2,2,2,2];
      domain = `vec4 q = p; q.x = mod(q.x + ${(0.5*per[0]).toFixed(6)}, ${per[0].toFixed(6)}) - ${(0.5*per[0]).toFixed(6)}; q.y = mod(q.y + ${(0.5*per[1]).toFixed(6)}, ${per[1].toFixed(6)}) - ${(0.5*per[1]).toFixed(6)}; q.z = mod(q.z + ${(0.5*per[2]).toFixed(6)}, ${per[2].toFixed(6)}) - ${(0.5*per[2]).toFixed(6)}; q.w = mod(q.w + ${(0.5*per[3]).toFixed(6)}, ${per[3].toFixed(6)}) - ${(0.5*per[3]).toFixed(6)};`;
    }
    else if (n.modifier === 'mirror') domain = `vec4 q = p; q.w = abs(q.w);`;
    else if (n.modifier === 'displace') domain = `vec4 q = p; float nn = sin(q.x*${(mp.frequency ?? 2).toFixed(6)}*3.1 + q.y*${(mp.frequency ?? 2).toFixed(6)}*1.7) * cos(q.z*${(mp.frequency ?? 2).toFixed(6)}*2.3 + q.w*${(mp.frequency ?? 2).toFixed(6)}*1.3) * ${(mp.amplitude ?? 0.05).toFixed(6)}; q += normalize(q + vec4(1e-5)) * nn;`;
    if (n.modifier === 'shell') fieldWrap = `float d = abs(${childExpr}) - ${(mp.thickness ?? 0.1).toFixed(6)};`;
    else if (n.modifier === 'offset') fieldWrap = `float d = ${childExpr} - ${(mp.amount ?? 0.1).toFixed(6)};`;
    else fieldWrap = `float d = ${childExpr.replaceAll('p', 'q')};`;
    // For twist/repeat/etc the child expr references `p`; rewrite to q.
    // (Child functions take a vec4 arg, so we pass q instead.)
    if (['twist','bend','repeat','mirror','displace'].includes(n.modifier)) {
      fieldWrap = `float d = ${childExpr.replace(/\(p\)/g, '(q)')};`;
    }
    lines.push(`float ${fn}(vec4 p) { ${domain} ${fieldWrap} return d; }`);
    return `${fn}(p)`;
  }

  function booleanGLSLExpr(op: BooleanOp): string {
    switch (op) {
      case 'union': return `min(a, b)`;
      case 'intersection': return `max(a, b)`;
      case 'difference': return `max(a, -b)`;
      case 'xor': return `min(max(a, -b), max(b, -a))`;
      case 'smoothUnion': return `opSmoothUnion(a, b, K)`;
      case 'smoothIntersection': return `-opSmoothUnion(-a, -b, K)`;
      case 'smoothDifference': return `-opSmoothUnion(-a, b, K)`;
    }
  }

  // Material GLSL: pick dominant primitive by evaluating leaf distances.
  function genMaterial(n: SDFNode): string {
    if (!n.enabled) return `0`;
    if (n.type === 'primitive') return `${n.materialId ? (matIndex.get(n.materialId) ?? 0) : 0}`;
    if (n.type === 'boolean') {
      const parts = n.children.filter(c => c.enabled).map(genMaterial);
      if (parts.length === 0) return `0`;
      if (parts.length === 1) return parts[0];
      // Choose child whose field is closest to the boolean result (dominant contribution).
      const fn = `matBool${fnCounter++}`;
      const childFields = n.children.filter(c => c.enabled).map(c => genFieldForMaterial(c));
      matLines.push(`int ${fn}(vec4 p) { float best = 1e9; int mid = 0; float f0 = ${childFields[0]}; best = abs(f0); mid = ${parts[0]}; ${childFields.slice(1).map((f, i) => `float f${i+1} = ${f}; if (abs(f${i+1}) < best) { best = abs(f${i+1}); mid = ${parts[i+1]}; }`).join(' ')} return mid; }`);
      return `${fn}(p)`;
    }
    return genMaterial(n.child);
  }
  // Material generation needs field exprs without duplicating fnCounter lines incorrectly;
  // we reuse genField which appends to `lines` — acceptable (extra unused fns are harmless).
  function genFieldForMaterial(n: SDFNode): string { return genField(n); }

  const rootExprs = roots.filter(r => r.enabled).map(genField);
  const sceneExpr = rootExprs.length === 0 ? `1e9` : rootExprs.reduce((a, b) => `min(${a}, ${b})`);
  const rootMats = roots.filter(r => r.enabled).map(genMaterial);
  const materialRoots = roots.filter(r => r.enabled);
  const rootFields = materialRoots.map(genFieldForMaterial);
  const rootMatBody = rootFields.length === 0 ? 'return 0;' : `float best = abs(${rootFields[0]}); int mid = ${rootMats[0]}; ${rootFields.slice(1).map((f, i) => `float f${i+1} = abs(${f}); if (f${i+1} < best) { best = f${i+1}; mid = ${rootMats[i+1]}; }`).join(' ')} return mid;`;
  // Build field GLSL last so material-helper field functions are included.
  const glslField = [...lines, `float sceneField(vec4 p) { return ${sceneExpr}; }`].join('\n');
  const glslMaterial = [...matLines, `int sceneMaterial(vec4 p) { ${rootMatBody} }`].join('\n');

  const matColor = new Float32Array(MAX_MATERIALS*3);
  const matRough = new Float32Array(MAX_MATERIALS);
  const matMetal = new Float32Array(MAX_MATERIALS);
  const matEmission = new Float32Array(MAX_MATERIALS*3);
  const matEmissionStrength = new Float32Array(MAX_MATERIALS);
  const matTexKind = new Float32Array(MAX_MATERIALS);
  const matTexFreq = new Float32Array(MAX_MATERIALS);
  materials.slice(0, MAX_MATERIALS).forEach((m, i) => {
    matColor.set(m.color, i*3); matRough[i] = m.roughness; matMetal[i] = m.metallic;
    matEmission.set(m.emission, i*3); matEmissionStrength[i] = m.emissionStrength;
    matTexKind[i] = m.texture?.kind === 'checker' ? 1 : m.texture?.kind === 'grid' ? 2 : m.texture?.kind === 'bands' ? 3 : 0;
    matTexFreq[i] = m.texture?.frequency ?? 2;
  });

  return {
    roots, materials, primitiveIndex, glslField, glslMaterial,
    nodePos, nodeRotInv, nodeScale, nodePivot, nodeMinScale, primA, primB, primC, nodeMaterial,
    matColor, matRough, matMetal, matEmission, matEmissionStrength, matTexKind, matTexFreq,
    bounds, fieldType, nodeCount: counter,
  };
}

/** CPU scene evaluation (mirrors GLSL semantics). Returns distance in world units.
 * Note: only primitive nodes carry transforms; boolean/modifier transforms are
 * identity in both CPU and GLSL paths (hierarchical assembly is by nesting). */
export function evaluateSceneCPU(roots: SDFNode[], p: Vector4): number {
  let best = Infinity;
  for (const r of roots) {
    if (!r.enabled) continue;
    best = Math.min(best, evaluateNodeCPU(r, p));
  }
  return best === Infinity ? 1e9 : best;
}
export function evaluateNodeCPU(n: SDFNode, p: Vector4): number {
  if (!n.enabled) return 1e9;
  if (n.type === 'primitive') {
    const q = n.transform.worldToLocal(p);
    const d = evaluatePrimitive(n.primitive, q, n.parameters);
    return d * n.transform.minScaleFactor();
  }
  if (n.type === 'boolean') {
    const childVals = n.children.filter(c => c.enabled).map(c => evaluateNodeCPU(c, p));
    if (childVals.length === 0) return 1e9;
    let v = childVals[0];
    for (let i = 1; i < childVals.length; i++) v = applyBoolean(n.operation, v, childVals[i], n.smoothing);
    return v;
  }
  // modifier: domain warp in world space, then child evaluated at warped point.
  let dq = applyDomainTransform(n.modifier, p, n.parameters);
  if (n.modifier === 'displace') dq = displacePoint(dq, n.parameters);
  let d = evaluateNodeCPU(n.child, dq);
  d = applyFieldTransform(n.modifier, d, n.parameters);
  return d;
}

/** CPU material lookup: dominant primitive's material index. */
export function evaluateMaterialCPU(roots: SDFNode[], materials: Material4[], p: Vector4): number {
  let best = Infinity; let bestMat = 0;
  const matIndex = new Map(materials.map((m, i) => [m.id, i]));
  function visit(n: SDFNode, pw: Vector4) {
    if (!n.enabled) return;
    if (n.type === 'primitive') {
      const d = Math.abs(evaluateNodeCPU(n, pw));
      if (d < best) { best = d; bestMat = n.materialId ? (matIndex.get(n.materialId) ?? 0) : 0; }
      return;
    }
    if (n.type === 'boolean') { for (const c of n.children) visit(c, pw); return; }
    visit(n.child, pw);
  }
  for (const r of roots) visit(r, p);
  return bestMat;
}
