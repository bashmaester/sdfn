import { Vector4 } from './Vector4';

/**
 * Purely linear 4x4 matrix (column-major storage, GLSL mat4 compatible).
 * NOT a homogeneous 3D transform — translation lives separately (see Transform4).
 * Columns: [col0 | col1 | col2 | col3], each a Vector4.
 */
export class Matrix4D {
  // column-major: elements[col*4 + row]
  elements: Float32Array;
  constructor(elements?: Float32Array | number[]) {
    this.elements = elements ? new Float32Array(elements) : new Float32Array(16);
    if (!elements) this.setIdentity();
  }
  static identity() { return new Matrix4D(); }
  static fromColumns(c0: Vector4, c1: Vector4, c2: Vector4, c3: Vector4) {
    return new Matrix4D([
      c0.x, c0.y, c0.z, c0.w,
      c1.x, c1.y, c1.z, c1.w,
      c2.x, c2.y, c2.z, c2.w,
      c3.x, c3.y, c3.z, c3.w,
    ]);
  }
  static fromRows(r0: Vector4, r1: Vector4, r2: Vector4, r3: Vector4) {
    return new Matrix4D([
      r0.x, r1.x, r2.x, r3.x,
      r0.y, r1.y, r2.y, r3.y,
      r0.z, r1.z, r2.z, r3.z,
      r0.w, r1.w, r2.w, r3.w,
    ]);
  }
  setIdentity() {
    this.elements.fill(0);
    this.elements[0] = 1; this.elements[5] = 1; this.elements[10] = 1; this.elements[15] = 1;
    return this;
  }
  clone() { return new Matrix4D(this.elements); }
  get(col: number, row: number) { return this.elements[col * 4 + row]; }
  set(col: number, row: number, v: number) { this.elements[col * 4 + row] = v; return this; }
  column(col: number) { const e = this.elements; return new Vector4(e[col*4], e[col*4+1], e[col*4+2], e[col*4+3]); }
  row(row: number) { const e = this.elements; return new Vector4(e[row], e[4+row], e[8+row], e[12+row]); }
  multiply(m: Matrix4D) {
    const a = this.elements, b = m.elements, out = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0; for (let k = 0; k < 4; k++) s += a[k*4+r] * b[c*4+k];
      out[c*4+r] = s;
    }
    return new Matrix4D(out);
  }
  multiplyVector(v: Vector4) {
    const e = this.elements;
    return new Vector4(
      e[0]*v.x + e[4]*v.y + e[8]*v.z + e[12]*v.w,
      e[1]*v.x + e[5]*v.y + e[9]*v.z + e[13]*v.w,
      e[2]*v.x + e[6]*v.y + e[10]*v.z + e[14]*v.w,
      e[3]*v.x + e[7]*v.y + e[11]*v.z + e[15]*v.w,
    );
  }
  transpose() {
    const e = this.elements, out = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c*4+r] = e[r*4+c];
    return new Matrix4D(out);
  }
  determinant() {
    const e = this.elements;
    const a = (r: number, c: number) => e[c*4+r];
    // Laplace expansion along first row
    const det3 = (m: number[][]) =>
      m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])
      - m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])
      + m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]);
    let d = 0;
    for (let c = 0; c < 4; c++) {
      const minor: number[][] = [];
      for (let r = 1; r < 4; r++) {
        const row: number[] = [];
        for (let cc = 0; cc < 4; cc++) if (cc !== c) row.push(a(r, cc));
        minor.push(row);
      }
      d += (c % 2 === 0 ? 1 : -1) * a(0, c) * det3(minor);
    }
    return d;
  }
  isOrthogonal(tol = 1e-9) {
    const t = this.transpose().multiply(this);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      const expected = c === r ? 1 : 0;
      if (Math.abs(t.get(c, r) - expected) > tol) return false;
    }
    return true;
  }
  /** Plane rotation matrix for coordinates (i,j), i<j, angle in radians. */
  static planeRotation(i: number, j: number, angle: number) {
    const m = Matrix4D.identity();
    const c = Math.cos(angle), s = Math.sin(angle);
    m.set(i, i, c); m.set(j, j, c);
    m.set(j, i, -s); m.set(i, j, s);
    return m;
  }
  /** Diagonal scale matrix. */
  static scale(s: Vector4) {
    const m = Matrix4D.identity();
    m.set(0, 0, s.x); m.set(1, 1, s.y); m.set(2, 2, s.z); m.set(3, 3, s.w);
    return m;
  }
  toArray() { return Array.from(this.elements); }
}
export type PlaneName = 'XY' | 'XZ' | 'XW' | 'YZ' | 'YW' | 'ZW';
export const PLANE_INDICES: Record<PlaneName, [number, number]> = {
  XY: [0, 1], XZ: [0, 2], XW: [0, 3], YZ: [1, 2], YW: [1, 3], ZW: [2, 3],
};
/** Canonical composition order for the six plane angles (persisted in documents). */
export const PLANE_ORDER: PlaneName[] = ['XY', 'XZ', 'XW', 'YZ', 'YW', 'ZW'];
export interface PlaneAngles { XY: number; XZ: number; XW: number; YZ: number; YW: number; ZW: number; }
export function planeAnglesToMatrix(a: PlaneAngles): Matrix4D {
  // R = R_XY * R_XZ * R_XW * R_YZ * R_YW * R_ZW  (applied right-to-left to vectors)
  let m = Matrix4D.identity();
  for (const p of PLANE_ORDER) {
    const [i, j] = PLANE_INDICES[p];
    m = m.multiply(Matrix4D.planeRotation(i, j, a[p]));
  }
  return m;
}
