import { Transform4 } from '../math4/Transform4';
import { PrimitiveKind, PrimitiveParams, defaultParams } from '../sdf/primitives/Primitives';
import { BooleanOp } from '../sdf/operations/Boolean';
import { ModifierKind, ModifierParams } from '../sdf/modifiers/Modifiers';

export interface Material4 {
  id: string;
  name: string;
  color: [number, number, number];
  roughness: number;
  metallic: number;
  emission: [number, number, number];
  emissionStrength: number;
  opacity: number;
  shadingMode: 'standard' | 'matcap' | 'unlit' | 'normal' | 'fourDimensional';
  texture?: { kind: 'checker' | 'grid' | 'bands' | 'none'; frequency: number };
}

export function defaultMaterial(id = 'mat-1', name = 'Material'): Material4 {
  return { id, name, color: [0.85, 0.35, 0.25], roughness: 0.45, metallic: 0.05, emission: [0,0,0], emissionStrength: 0, opacity: 1, shadingMode: 'standard', texture: { kind: 'none', frequency: 2 } };
}

export interface BaseNode {
  id: string;
  name: string;
  enabled: boolean;
  visible: boolean;
  locked: boolean;
  transform: Transform4;
  materialId?: string;
}

export interface PrimitiveNode extends BaseNode {
  type: 'primitive';
  primitive: PrimitiveKind;
  parameters: PrimitiveParams;
}
export interface BooleanNode extends BaseNode {
  type: 'boolean';
  operation: BooleanOp;
  smoothing: number;
  children: SDFNode[];
}
export interface ModifierNode extends BaseNode {
  type: 'modifier';
  modifier: ModifierKind;
  parameters: ModifierParams;
  child: SDFNode;
}
export type SDFNode = PrimitiveNode | BooleanNode | ModifierNode;

export function makeId(prefix = 'node'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createPrimitiveNode(kind: PrimitiveKind, name?: string): PrimitiveNode {
  return {
    id: makeId(kind), name: name ?? kind, type: 'primitive', primitive: kind,
    enabled: true, visible: true, locked: false,
    transform: Transform4.identity(), parameters: defaultParams(kind),
  };
}

export function findNode(roots: SDFNode[], id: string): SDFNode | null {
  for (const r of roots) {
    if (r.id === id) return r;
    if (r.type === 'boolean') { const f = findNode(r.children, id); if (f) return f; }
    if (r.type === 'modifier') { const f = findNode([r.child], id); if (f) return f; }
  }
  return null;
}
export function findParent(roots: SDFNode[], id: string): SDFNode | null {
  for (const r of roots) {
    if (r.type === 'boolean') {
      if (r.children.some(c => c.id === id)) return r;
      const f = findParent(r.children, id); if (f) return f;
    }
    if (r.type === 'modifier' && r.child.id === id) return r;
  }
  return null;
}
export function walkNodes(roots: SDFNode[], fn: (n: SDFNode) => void) {
  for (const r of roots) {
    fn(r);
    if (r.type === 'boolean') walkNodes(r.children, fn);
    if (r.type === 'modifier') walkNodes([r.child], fn);
  }
}
export function collectPrimitives(roots: SDFNode[]): PrimitiveNode[] {
  const out: PrimitiveNode[] = [];
  walkNodes(roots, n => { if (n.type === 'primitive') out.push(n); });
  return out;
}
