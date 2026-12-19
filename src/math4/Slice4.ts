import { Vector4 } from './Vector4';
import { Matrix4D, PlaneAngles } from './Matrix4D';
import { Rotation4 } from './Rotation4';

export type SlicePreset = 'XYZ' | 'XYW' | 'XZW' | 'YZW';

/**
 * Arbitrary slicing hyperplane: origin + orthonormal frame [e1,e2,e3,n].
 * Embedding: P(q) = origin + qx*e1 + qy*e2 + qz*e3 + offset*n
 */
export class Slice4 {
  origin: Vector4;
  basisX: Vector4; basisY: Vector4; basisZ: Vector4; normal: Vector4;
  offset: number;
  constructor(origin?: Vector4, basisX?: Vector4, basisY?: Vector4, basisZ?: Vector4, normal?: Vector4, offset = 0) {
    this.origin = origin ?? new Vector4(0,0,0,0);
    this.basisX = basisX ?? new Vector4(1,0,0,0);
    this.basisY = basisY ?? new Vector4(0,1,0,0);
    this.basisZ = basisZ ?? new Vector4(0,0,1,0);
    this.normal = normal ?? new Vector4(0,0,0,1);
    this.offset = offset;
  }
  static xyz(offset = 0) { return new Slice4(new Vector4(0,0,0,0), new Vector4(1,0,0,0), new Vector4(0,1,0,0), new Vector4(0,0,1,0), new Vector4(0,0,0,1), offset); }
  static fromPreset(preset: SlicePreset, offset = 0): Slice4 {
    switch (preset) {
      case 'XYZ': return Slice4.xyz(offset);
      case 'XYW': return new Slice4(new Vector4(0,0,0,0), new Vector4(1,0,0,0), new Vector4(0,1,0,0), new Vector4(0,0,0,1), new Vector4(0,0,1,0), offset);
      case 'XZW': return new Slice4(new Vector4(0,0,0,0), new Vector4(1,0,0,0), new Vector4(0,0,1,0), new Vector4(0,0,0,1), new Vector4(0,1,0,0), offset);
      case 'YZW': return new Slice4(new Vector4(0,0,0,0), new Vector4(0,1,0,0), new Vector4(0,0,1,0), new Vector4(0,0,0,1), new Vector4(1,0,0,0), offset);
    }
  }
  clone() { return new Slice4(this.origin.clone(), this.basisX.clone(), this.basisY.clone(), this.basisZ.clone(), this.normal.clone(), this.offset); }
  /** 4x4 frame matrix with columns [basisX, basisY, basisZ, normal]. */
  frameMatrix(): Matrix4D { return Matrix4D.fromColumns(this.basisX, this.basisY, this.basisZ, this.normal); }
  /** Anchor point on the slice: origin + offset*normal. */
  anchor(): Vector4 { return this.origin.addScaled(this.normal, this.offset); }
  /** Embed a 3D slice point into 4D. */
  embed(x: number, y: number, z: number): Vector4 {
    return this.anchor().addScaled(this.basisX, x).addScaled(this.basisY, y).addScaled(this.basisZ, z);
  }
  /** Project a 4D point to slice coords + signed offset along normal. */
  project(p: Vector4): { x: number; y: number; z: number; signedOffset: number } {
    const d = p.sub(this.origin);
    return {
      x: d.dot(this.basisX), y: d.dot(this.basisY), z: d.dot(this.basisZ),
      signedOffset: d.dot(this.normal),
    };
  }
  /** Rotate the frame (basis + normal) by plane angles about the origin. */
  rotateFrame(angles: PlaneAngles) {
    const R = Rotation4.fromPlaneAngles(angles);
    this.basisX = R.apply(this.basisX);
    this.basisY = R.apply(this.basisY);
    this.basisZ = R.apply(this.basisZ);
    this.normal = R.apply(this.normal);
    this.orthonormalize();
  }
  /** Rotate frame so that its normal aligns with a direction (keeps basis as orthogonal as possible). */
  alignNormalTo(dir: Vector4) {
    const n = dir.normalize();
    // Pick a reference not parallel to n.
    let ref = Math.abs(n.x) < 0.9 ? new Vector4(1,0,0,0) : new Vector4(0,1,0,0);
    const e1 = ref.sub(n.scale(ref.dot(n))).normalize();
    const e2 = new Vector4(
      n.y*e1.z - n.z*e1.y, n.z*e1.x - n.x*e1.z, n.x*e1.y - n.y*e1.x, 0);
    // Build orthonormal basis via Gram-Schmidt in 4D.
    const b1 = e1.clone();
    let b2 = new Vector4(0,0,0,0);
    // Choose second basis from remaining axes.
    const candidates = [new Vector4(1,0,0,0), new Vector4(0,1,0,0), new Vector4(0,0,1,0), new Vector4(0,0,0,1)];
    let best: Vector4 | null = null; let bestScore = -1;
    for (const c of candidates) {
      const proj = c.sub(n.scale(c.dot(n))).sub(b1.scale(c.dot(b1)));
      const s = proj.length();
      if (s > bestScore) { bestScore = s; best = proj; }
    }
    b2 = best!.normalize();
    const b3 = new Vector4(
      b1.y*b2.z - b1.z*b2.y, b1.z*b2.x - b1.x*b2.z, b1.x*b2.y - b1.y*b2.x, 0);
    // 4D orthonormal completion: b3 must be orthogonal to n,b1,b2; use cross-like construction via Gram-Schmidt on a candidate.
    let b3full = new Vector4(0,0,0,0);
    let best3: Vector4 | null = null; let bestScore3 = -1;
    for (const c of candidates) {
      const proj = c.sub(n.scale(c.dot(n))).sub(b1.scale(c.dot(b1))).sub(b2.scale(c.dot(b2)));
      const s = proj.length();
      if (s > bestScore3) { bestScore3 = s; best3 = proj; }
    }
    b3full = best3!.normalize();
    void b3; void e2;
    this.basisX = b1; this.basisY = b2; this.basisZ = b3full; this.normal = n;
  }
  orthonormalize() {
    // Gram-Schmidt on [basisX, basisY, basisZ, normal].
    const cols = [this.basisX, this.basisY, this.basisZ, this.normal];
    const out: Vector4[] = [];
    for (const c of cols) {
      let v = c.clone();
      for (const o of out) v = v.sub(o.scale(v.dot(o)));
      const l = v.length();
      out.push(l > 1e-12 ? v.scale(1/l) : new Vector4(0,0,0,0));
    }
    [this.basisX, this.basisY, this.basisZ, this.normal] = out;
  }
  isOrthonormal(tol = 1e-6) {
    const cols = [this.basisX, this.basisY, this.basisZ, this.normal];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const d = cols[i].dot(cols[j]);
      const expected = i === j ? 1 : 0;
      if (Math.abs(d - expected) > tol) return false;
    }
    return true;
  }
  toJSON() {
    return {
      origin: this.origin.toArray(), basisX: this.basisX.toArray(), basisY: this.basisY.toArray(),
      basisZ: this.basisZ.toArray(), normal: this.normal.toArray(), offset: this.offset,
    };
  }
  static fromJSON(j: ReturnType<Slice4['toJSON']>): Slice4 {
    return new Slice4(Vector4.fromArray(j.origin), Vector4.fromArray(j.basisX), Vector4.fromArray(j.basisY), Vector4.fromArray(j.basisZ), Vector4.fromArray(j.normal), j.offset);
  }
}
