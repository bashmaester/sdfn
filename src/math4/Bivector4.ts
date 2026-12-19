import { Vector4 } from './Vector4';
import { Matrix4D } from './Matrix4D';

/** Six-component bivector: angular velocity / torque / angular momentum in 4D. */
export class Bivector4 {
  xy: number; xz: number; xw: number; yz: number; yw: number; zw: number;
  constructor(xy=0, xz=0, xw=0, yz=0, yw=0, zw=0) {
    this.xy=xy; this.xz=xz; this.xw=xw; this.yz=yz; this.yw=yw; this.zw=zw;
  }
  static zero() { return new Bivector4(); }
  clone() { return new Bivector4(this.xy,this.xz,this.xw,this.yz,this.yw,this.zw); }
  toArray(): [number,number,number,number,number,number] { return [this.xy,this.xz,this.xw,this.yz,this.yw,this.zw]; }
  static fromArray(a: [number,number,number,number,number,number]) { return new Bivector4(...a); }
  add(b: Bivector4) { return new Bivector4(this.xy+b.xy,this.xz+b.xz,this.xw+b.xw,this.yz+b.yz,this.yw+b.yw,this.zw+b.zw); }
  scale(s: number) { return new Bivector4(this.xy*s,this.xz*s,this.xw*s,this.yz*s,this.yw*s,this.zw*s); }
  dot(b: Bivector4) { return this.xy*b.xy+this.xz*b.xz+this.xw*b.xw+this.yz*b.yz+this.yw*b.yw+this.zw*b.zw; }
  length() { return Math.sqrt(this.dot(this)); }
  /** Wedge product a ∧ b. */
  static wedge(a: Vector4, b: Vector4): Bivector4 {
    return new Bivector4(
      a.x*b.y - a.y*b.x,
      a.x*b.z - a.z*b.x,
      a.x*b.w - a.w*b.x,
      a.y*b.z - a.z*b.y,
      a.y*b.w - a.w*b.y,
      a.z*b.w - a.w*b.z,
    );
  }
  /** Skew-symmetric 4x4 angular-velocity matrix Ω. */
  toSkewMatrix(): number[][] {
    return [
      [0, -this.xy, -this.xz, -this.xw],
      [this.xy, 0, -this.yz, -this.yw],
      [this.xz, this.yz, 0, -this.zw],
      [this.xw, this.yw, this.zw, 0],
    ];
  }
  /** Exponentiate Ω*t to a rotation matrix (R = e^{tΩ}) via scaling-and-squaring. */
  exp(t: number): Matrix4D {
    const Om = this.toSkewMatrix().map(r => r.map(v => v * t));
    // Scaling and squaring with Taylor series.
    const norm = Math.max(...Om.flat().map(Math.abs));
    const scale = norm > 0.5 ? Math.ceil(Math.log2(norm / 0.5)) : 0;
    const s = Math.pow(2, scale);
    const A = Om.map(r => r.map(v => v / s));
    // exp(A) ≈ I + A + A²/2! + ... (12 terms)
    let result = [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];
    let term = [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];
    const mul = (X: number[][], Y: number[][]) => {
      const Z = [[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]];
      for (let i=0;i<4;i++) for (let j=0;j<4;j++) { let v=0; for (let k=0;k<4;k++) v+=X[i][k]*Y[k][j]; Z[i][j]=v; }
      return Z;
    };
    for (let n = 1; n <= 12; n++) {
      term = mul(term, A).map(r => r.map(v => v / n));
      for (let i=0;i<4;i++) for (let j=0;j<4;j++) result[i][j] += term[i][j];
    }
    for (let i = 0; i < scale; i++) result = mul(result, result);
    const els = new Float32Array(16);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) els[c*4+r] = result[r][c];
    return new Matrix4D(els);
  }
}

/**
 * Generalized wedge operator [r]_star (6x4): r ∧ a = [r]_star * a.
 * Rows ordered [xy, xz, xw, yz, yw, zw].
 */
export function wedgeOperator(r: Vector4): number[][] {
  return [
    [-r.y, r.x, 0, 0],
    [-r.z, 0, r.x, 0],
    [-r.w, 0, 0, r.x],
    [0, -r.z, r.y, 0],
    [0, -r.w, 0, r.y],
    [0, 0, -r.w, r.z],
  ];
}
/** Point velocity: u = v + [r]_star^T ω. */
export function pointVelocity(v: Vector4, r: Vector4, omega: Bivector4): Vector4 {
  const W = wedgeOperator(r);
  const w = omega.toArray();
  const add = [0,0,0,0];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) add[j] += W[i][j] * w[i];
  return new Vector4(v.x + add[0], v.y + add[1], v.z + add[2], v.w + add[3]);
}
