import { Vector4 } from '../../math4/Vector4';
import { Bounds4, boundsFromCenterRadius } from '../../math4/Bounds4';
import { FieldType } from '../Field';

export type PrimitiveKind =
  | 'sphere4' | 'box4' | 'roundedBox4' | 'plane4' | 'capsule4'
  | 'spherinder' | 'duocylinder' | 'circleTube4' | 'cliffordTorusTube'
  | 'cell16' | 'ellipsoid4';

export interface PrimitiveParams {
  radius?: number;
  halfSize?: [number, number, number, number];
  roundRadius?: number;
  normal?: [number, number, number, number];
  offset?: number;
  a?: [number, number, number, number];
  b?: [number, number, number, number];
  spherinderRadius?: number;
  halfHeight?: number;
  radiusXY?: number;
  radiusZW?: number;
  majorRadius?: number;
  minorRadius?: number;
  radii?: [number, number];
  thickness?: number;
  radii4?: [number, number, number, number];
}

export function defaultParams(kind: PrimitiveKind): PrimitiveParams {
  switch (kind) {
    case 'sphere4': return { radius: 1 };
    case 'box4': return { halfSize: [1,1,1,1] };
    case 'roundedBox4': return { halfSize: [1,1,1,1], roundRadius: 0.15 };
    case 'plane4': return { normal: [0,1,0,0], offset: 0 };
    case 'capsule4': return { a: [-1,0,0,0], b: [1,0,0,0], radius: 0.4 };
    case 'spherinder': return { spherinderRadius: 1, halfHeight: 1 };
    case 'duocylinder': return { radiusXY: 1, radiusZW: 1 };
    case 'circleTube4': return { majorRadius: 1.2, minorRadius: 0.4 };
    case 'cliffordTorusTube': return { radii: [1.2, 1.2], thickness: 0.4 };
    case 'cell16': return { radius: 1.5 };
    case 'ellipsoid4': return { radii4: [1.4, 1, 1, 1] };
  }
}

export function primitiveBounds(kind: PrimitiveKind, p: PrimitiveParams): Bounds4 {
  const R = (v: number) => Math.max(Math.abs(v), 1e-6);
  switch (kind) {
    case 'sphere4': return boundsFromCenterRadius(new Vector4(0,0,0,0), R(p.radius ?? 1));
    case 'box4': { const h = p.halfSize ?? [1,1,1,1]; return { min: new Vector4(-h[0],-h[1],-h[2],-h[3]), max: new Vector4(h[0],h[1],h[2],h[3]) }; }
    case 'roundedBox4': { const h = p.halfSize ?? [1,1,1,1]; return { min: new Vector4(-h[0],-h[1],-h[2],-h[3]), max: new Vector4(h[0],h[1],h[2],h[3]) }; }
    case 'plane4': return boundsFromCenterRadius(new Vector4(0,0,0,0), 10);
    case 'capsule4': {
      const a = Vector4.fromArray(p.a ?? [-1,0,0,0]), b = Vector4.fromArray(p.b ?? [1,0,0,0]), r = R(p.radius ?? 0.4);
      return boundsFromCenterRadius(a.add(b).scale(0.5), a.sub(b).length()/2 + r);
    }
    case 'spherinder': { const r = R(p.spherinderRadius ?? 1), h = R(p.halfHeight ?? 1); return { min: new Vector4(-r,-r,-r,-h), max: new Vector4(r,r,r,h) }; }
    case 'duocylinder': { const a = R(p.radiusXY ?? 1), b = R(p.radiusZW ?? 1); return { min: new Vector4(-a,-a,-b,-b), max: new Vector4(a,a,b,b) }; }
    case 'circleTube4': { const M = R(p.majorRadius ?? 1.2), m = R(p.minorRadius ?? 0.4); return { min: new Vector4(-M-m,-M-m,-m,-m), max: new Vector4(M+m,M+m,m,m) }; }
    case 'cliffordTorusTube': { const r = p.radii ?? [1.2,1.2], t = R(p.thickness ?? 0.4); return { min: new Vector4(-r[0]-t,-r[0]-t,-r[1]-t,-r[1]-t), max: new Vector4(r[0]+t,r[0]+t,r[1]+t,r[1]+t) }; }
    case 'cell16': return boundsFromCenterRadius(new Vector4(0,0,0,0), R(p.radius ?? 1.5));
    case 'ellipsoid4': { const r = p.radii4 ?? [1.4,1,1,1]; return { min: new Vector4(-r[0],-r[1],-r[2],-r[3]), max: new Vector4(r[0],r[1],r[2],r[3]) }; }
  }
}

export function primitiveFieldType(kind: PrimitiveKind): FieldType {
  switch (kind) {
    case 'sphere4': case 'box4': case 'roundedBox4': case 'plane4': case 'capsule4':
    case 'spherinder': case 'duocylinder': case 'circleTube4': case 'cliffordTorusTube':
      return FieldType.EXACT_DISTANCE;
    case 'cell16': return FieldType.CONSERVATIVE_DISTANCE;
    case 'ellipsoid4': return FieldType.CONSERVATIVE_DISTANCE;
  }
}

/** CPU SDF evaluation in local (untransformed) coordinates. */
export function evaluatePrimitive(kind: PrimitiveKind, p: Vector4, prm: PrimitiveParams): number {
  switch (kind) {
    case 'sphere4': return p.length() - (prm.radius ?? 1);
    case 'box4': {
      const h = prm.halfSize ?? [1,1,1,1];
      const qx = Math.abs(p.x)-h[0], qy = Math.abs(p.y)-h[1], qz = Math.abs(p.z)-h[2], qw = Math.abs(p.w)-h[3];
      const ox = Math.max(qx,0), oy = Math.max(qy,0), oz = Math.max(qz,0), ow = Math.max(qw,0);
      return Math.hypot(ox,oy,oz,ow) + Math.min(Math.max(Math.max(qx,qy),Math.max(qz,qw)), 0);
    }
    case 'roundedBox4': {
      const h = prm.halfSize ?? [1,1,1,1], r = Math.min(prm.roundRadius ?? 0.15, Math.min(...h));
      const qx = Math.abs(p.x)-(h[0]-r), qy = Math.abs(p.y)-(h[1]-r), qz = Math.abs(p.z)-(h[2]-r), qw = Math.abs(p.w)-(h[3]-r);
      const ox = Math.max(qx,0), oy = Math.max(qy,0), oz = Math.max(qz,0), ow = Math.max(qw,0);
      return Math.hypot(ox,oy,oz,ow) + Math.min(Math.max(Math.max(qx,qy),Math.max(qz,qw)), 0) - r;
    }
    case 'plane4': {
      const n = Vector4.fromArray(prm.normal ?? [0,1,0,0]).normalize();
      return p.dot(n) - (prm.offset ?? 0);
    }
    case 'capsule4': {
      const a = Vector4.fromArray(prm.a ?? [-1,0,0,0]), b = Vector4.fromArray(prm.b ?? [1,0,0,0]);
      const pa = p.sub(a), ba = b.sub(a);
      const len2 = ba.dot(ba);
      if (len2 < 1e-12) return pa.length() - (prm.radius ?? 0.4);
      const h = Math.min(1, Math.max(0, pa.dot(ba)/len2));
      return pa.sub(ba.scale(h)).length() - (prm.radius ?? 0.4);
    }
    case 'spherinder': {
      const dx = Math.hypot(p.x,p.y,p.z) - (prm.spherinderRadius ?? 1);
      const dy = Math.abs(p.w) - (prm.halfHeight ?? 1);
      return Math.hypot(Math.max(dx,0), Math.max(dy,0)) + Math.min(Math.max(dx,dy), 0);
    }
    case 'duocylinder': {
      const dx = Math.hypot(p.x,p.y) - (prm.radiusXY ?? 1);
      const dy = Math.hypot(p.z,p.w) - (prm.radiusZW ?? 1);
      return Math.hypot(Math.max(dx,0), Math.max(dy,0)) + Math.min(Math.max(dx,dy), 0);
    }
    case 'circleTube4': {
      const qx = Math.hypot(p.x,p.y) - (prm.majorRadius ?? 1.2);
      return Math.hypot(qx, p.z, p.w) - (prm.minorRadius ?? 0.4);
    }
    case 'cliffordTorusTube': {
      const r = prm.radii ?? [1.2,1.2];
      const qx = Math.hypot(p.x,p.y) - r[0], qy = Math.hypot(p.z,p.w) - r[1];
      return Math.hypot(qx,qy) - (prm.thickness ?? 0.4);
    }
    case 'cell16': {
      // Conservative: (|x|+|y|+|z|+|w| - r) * 0.5 (facet normal norm = 2).
      return (Math.abs(p.x)+Math.abs(p.y)+Math.abs(p.z)+Math.abs(p.w) - (prm.radius ?? 1.5)) * 0.5;
    }
    case 'ellipsoid4': {
      const r = prm.radii4 ?? [1.4,1,1,1];
      const q = new Vector4(p.x/r[0], p.y/r[1], p.z/r[2], p.w/r[3]);
      const k = Math.min(r[0],r[1],r[2],r[3]);
      return (q.length() - 1) * k;
    }
  }
}

/** GLSL SDF function body for a primitive (local coords `q`). */
export function primitiveGLSL(kind: PrimitiveKind): string {
  switch (kind) {
    case 'sphere4': return `return length(q) - PARAM0;`;
    case 'box4': return `vec4 qq = abs(q) - PARAM0; return length(max(qq, vec4(0.0))) + min(max(max(qq.x, qq.y), max(qq.z, qq.w)), 0.0);`;
    case 'roundedBox4': return `vec4 qq = abs(q) - (PARAM0 - PARAM1.x); return length(max(qq, vec4(0.0))) + min(max(max(qq.x, qq.y), max(qq.z, qq.w)), 0.0) - PARAM1.x;`;
    case 'plane4': return `return dot(q, normalize(PARAM0)) - PARAM1.x;`;
    case 'capsule4': return `vec4 pa = q - PARAM0; vec4 ba = PARAM1 - PARAM0; float l2 = dot(ba,ba); float hh = (l2 < 1e-12) ? 0.0 : clamp(dot(pa,ba)/l2, 0.0, 1.0); return length(pa - ba*hh) - PARAM2.x;`;
    case 'spherinder': return `vec2 d = vec2(length(q.xyz) - PARAM0.x, abs(q.w) - PARAM0.y); return length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0);`;
    case 'duocylinder': return `vec2 d = vec2(length(q.xy) - PARAM0.x, length(q.zw) - PARAM0.y); return length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0);`;
    case 'circleTube4': return `vec3 qq = vec3(length(q.xy) - PARAM0.x, q.z, q.w); return length(qq) - PARAM0.y;`;
    case 'cliffordTorusTube': return `vec2 qq = vec2(length(q.xy), length(q.zw)) - PARAM0; return length(qq) - PARAM1.x;`;
    case 'cell16': return `return (dot(abs(q), vec4(1.0)) - PARAM0) * 0.5;`;
    case 'ellipsoid4': return `vec4 qq = q / PARAM0; return (length(qq) - 1.0) * min(min(PARAM0.x, PARAM0.y), min(PARAM0.z, PARAM0.w));`;
  }
}
