export type BooleanOp = 'union' | 'difference' | 'intersection' | 'smoothUnion' | 'smoothDifference' | 'smoothIntersection' | 'xor';

export function applyBoolean(op: BooleanOp, a: number, b: number, k: number): number {
  switch (op) {
    case 'union': return Math.min(a, b);
    case 'intersection': return Math.max(a, b);
    case 'difference': return Math.max(a, -b);
    case 'xor': return Math.min(Math.max(a, -b), Math.max(b, -a));
    case 'smoothUnion': return smoothUnion(a, b, k);
    case 'smoothIntersection': return -smoothUnion(-a, -b, k);
    case 'smoothDifference': return -smoothUnion(-a, b, k);
  }
}
export function smoothUnion(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b);
  const h = Math.min(1, Math.max(0, 0.5 + 0.5 * (b - a) / k));
  return b * (1 - h) + a * h - k * h * (1 - h);
}
export function smoothBlendFactor(a: number, b: number, k: number): number {
  if (k <= 0) return a < b ? 1 : 0;
  return Math.min(1, Math.max(0, 0.5 + 0.5 * (b - a) / k));
}
export function booleanGLSL(op: BooleanOp): string {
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
export const SMOOTH_OPS: BooleanOp[] = ['smoothUnion', 'smoothDifference', 'smoothIntersection'];
