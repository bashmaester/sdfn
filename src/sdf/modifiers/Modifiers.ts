import { Vector4 } from '../../math4/Vector4';

export type ModifierKind = 'twist' | 'repeat' | 'mirror' | 'shell' | 'offset' | 'bend' | 'displace';

export interface ModifierParams {
  amount?: number;           // twist strength / offset amount / shell thickness
  period?: [number, number, number, number];
  axes?: [boolean, boolean, boolean, boolean];
  plane?: string;            // mirror plane normal index or bend plane
  thickness?: number;
  amplitude?: number;
  frequency?: number;
}

export function defaultModifierParams(kind: ModifierKind): ModifierParams {
  switch (kind) {
    case 'twist': return { amount: 1.0 };
    case 'repeat': return { period: [2,2,2,2], axes: [true,true,true,true] };
    case 'mirror': return { plane: 'W' };
    case 'shell': return { thickness: 0.1 };
    case 'offset': return { amount: 0.1 };
    case 'bend': return { amount: 0.5 };
    case 'displace': return { amplitude: 0.05, frequency: 2.0 };
  }
}

/** Domain transform applied before child evaluation (CPU). */
export function applyDomainTransform(kind: ModifierKind, p: Vector4, prm: ModifierParams): Vector4 {
  switch (kind) {
    case 'twist': {
      const a = (prm.amount ?? 1) * p.w;
      const c = Math.cos(a), s = Math.sin(a);
      return new Vector4(c*p.x - s*p.y, s*p.x + c*p.y, p.z, p.w);
    }
    case 'repeat': {
      const per = prm.period ?? [2,2,2,2], ax = prm.axes ?? [true,true,true,true];
      const f = (v: number, i: number) => ax[i] ? ((((v + 0.5*per[i]) % per[i]) + per[i]) % per[i]) - 0.5*per[i] : v;
      return new Vector4(f(p.x,0), f(p.y,1), f(p.z,2), f(p.w,3));
    }
    case 'mirror': {
      const idx = { X:0, Y:1, Z:2, W:3 }[(prm.plane ?? 'W') as 'X'|'Y'|'Z'|'W'] ?? 3;
      const a = p.toArray(); a[idx] = Math.abs(a[idx]);
      return Vector4.fromArray(a as [number,number,number,number]);
    }
    case 'bend': {
      // Bend XY by W: rotate XY proportionally to distance along W (similar to twist but quadratic).
      const a = (prm.amount ?? 0.5) * p.w * p.w;
      const c = Math.cos(a), s = Math.sin(a);
      return new Vector4(c*p.x - s*p.y, s*p.x + c*p.y, p.z, p.w);
    }
    case 'displace': case 'shell': case 'offset':
      return p.clone();
  }
}

/** Post-evaluation field transform (CPU). */
export function applyFieldTransform(kind: ModifierKind, d: number, prm: ModifierParams): number {
  switch (kind) {
    case 'shell': return Math.abs(d) - (prm.thickness ?? 0.1);
    case 'offset': return d - (prm.amount ?? 0.1);
    case 'displace': return d; // displacement handled via domain warp below
    default: return d;
  }
}

/** Displacement warp (CPU): adds procedural noise to domain. */
export function displacePoint(p: Vector4, prm: ModifierParams): Vector4 {
  const amp = prm.amplitude ?? 0.05, f = prm.frequency ?? 2.0;
  const n = Math.sin(p.x*f*3.1 + p.y*f*1.7) * Math.cos(p.z*f*2.3 + p.w*f*1.3) * amp;
  const len = p.length() || 1;
  return p.add(p.scale(n / len));
}

export function modifierGLSL(kind: ModifierKind): { domain: string; field: string } {
  switch (kind) {
    case 'twist': return { domain: `vec4 q = p; float ang = PARAM0 * q.w; float cc = cos(ang); float ss = sin(ang); q.xy = mat2(cc, ss, -ss, cc) * q.xy;`, field: `return CHILD;` };
    case 'bend': return { domain: `vec4 q = p; float ang = PARAM0 * q.w * q.w; float cc = cos(ang); float ss = sin(ang); q.xy = mat2(cc, ss, -ss, cc) * q.xy;`, field: `return CHILD;` };
    case 'repeat': return { domain: `vec4 q = p; q.x = mod(q.x + 0.5*PARAM0.x, PARAM0.x) - 0.5*PARAM0.x; q.y = mod(q.y + 0.5*PARAM0.y, PARAM0.y) - 0.5*PARAM0.y; q.z = mod(q.z + 0.5*PARAM0.z, PARAM0.z) - 0.5*PARAM0.z; q.w = mod(q.w + 0.5*PARAM0.w, PARAM0.w) - 0.5*PARAM0.w;`, field: `return CHILD;` };
    case 'mirror': return { domain: `vec4 q = p; q.w = abs(q.w);`, field: `return CHILD;` };
    case 'shell': return { domain: `vec4 q = p;`, field: `return abs(CHILD) - PARAM0;` };
    case 'offset': return { domain: `vec4 q = p;`, field: `return CHILD - PARAM0;` };
    case 'displace': return { domain: `vec4 q = p; float nn = sin(q.x*PARAM1*3.1 + q.y*PARAM1*1.7) * cos(q.z*PARAM1*2.3 + q.w*PARAM1*1.3) * PARAM0; q += normalize(q + vec4(1e-5)) * nn;`, field: `return CHILD;` };
  }
}
