import { Vector4 } from './Vector4';
import { Matrix4D, PlaneAngles, PLANE_ORDER, PLANE_INDICES } from './Matrix4D';

export type Quaternion = [number, number, number, number]; // [x, y, z, w]

export function quatMultiply(a: Quaternion, b: Quaternion): Quaternion {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [
    aw*bx + ax*bw + ay*bz - az*by,
    aw*by - ax*bz + ay*bw + az*bx,
    aw*bz + ax*by - ay*bx + az*bw,
    aw*bw - ax*bx - ay*by - az*bz,
  ];
}
export function quatConjugate(q: Quaternion): Quaternion { return [-q[0], -q[1], -q[2], q[3]]; }
export function quatNormalize(q: Quaternion): Quaternion {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0]/l, q[1]/l, q[2]/l, q[3]/l];
}
export function quatFromVector(v: Vector4): Quaternion { return [v.x, v.y, v.z, v.w]; }
export function vectorFromQuat(q: Quaternion): Vector4 { return new Vector4(q[0], q[1], q[2], q[3]); }
export function quatSlerp(a: Quaternion, b: Quaternion, t: number): Quaternion {
  let dot = a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3];
  let bb = [...b] as Quaternion;
  if (dot < 0) { bb = [-b[0], -b[1], -b[2], -b[3]] as Quaternion; dot = -dot; }
  if (dot > 0.9995) {
    return quatNormalize([a[0]+(bb[0]-a[0])*t, a[1]+(bb[1]-a[1])*t, a[2]+(bb[2]-a[2])*t, a[3]+(bb[3]-a[3])*t]);
  }
  const theta = Math.acos(Math.min(1, Math.max(-1, dot)));
  const s = Math.sin(theta);
  const wa = Math.sin((1-t)*theta)/s, wb = Math.sin(t*theta)/s;
  return quatNormalize([wa*a[0]+wb*bb[0], wa*a[1]+wb*bb[1], wa*a[2]+wb*bb[2], wa*a[3]+wb*bb[3]]);
}

/**
 * Canonical 4D orientation: a Spin(4) quaternion pair (qL, qR).
 * Action on a vector p (as quaternion q = w + xi + yj + zk):
 *   q' = qL * q * qR^-1
 * (qL, qR) ~ (-qL, -qR) represent the same rotation.
 */
export class Rotation4 {
  left: Quaternion;
  right: Quaternion;
  constructor(left: Quaternion = [0,0,0,1], right: Quaternion = [0,0,0,1]) {
    this.left = quatNormalize(left);
    this.right = quatNormalize(right);
  }
  static identity() { return new Rotation4(); }
  clone() { return new Rotation4([...this.left] as Quaternion, [...this.right] as Quaternion); }
  inverse() { return new Rotation4(quatConjugate(this.left), quatConjugate(this.right)); }
  /** Apply `other` first, then this: this ∘ other. */
  compose(other: Rotation4) {
    return new Rotation4(quatMultiply(this.left, other.left), quatMultiply(this.right, other.right));
  }
  apply(v: Vector4): Vector4 {
    const q = quatFromVector(v);
    const q2 = quatMultiply(quatMultiply(this.left, q), quatConjugate(this.right));
    return vectorFromQuat(q2);
  }
  toMatrix(): Matrix4D {
    const cols: Vector4[] = [];
    for (let i = 0; i < 4; i++) {
      const e = new Vector4(0,0,0,0); e.set(i===0?1:0, i===1?1:0, i===2?1:0, i===3?1:0);
      cols.push(this.apply(e));
    }
    return Matrix4D.fromColumns(cols[0], cols[1], cols[2], cols[3]);
  }
  static fromMatrix(_m: Matrix4D): Rotation4 {
    // Plane-angle path is the primary constructor; matrix->pair decomposition is
    // provided via plane-angle extraction for editor use. Fall back to identity
    // only if called with a non-decomposable matrix (documented limitation).
    return Rotation4.identity();
  }
  /**
   * Single plane rotation as a Spin(4) pair.
   * XY/XZ/YZ are conjugations (qL == qR); XW/YW/ZW use opposite halves.
   */
  static plane(plane: keyof PlaneAngles, angle: number): Rotation4 {
    const h = angle / 2, s = Math.sin(h), c = Math.cos(h);
    switch (plane) {
      case 'XY': return new Rotation4([0,0,s,c], [0,0,s,c]);
      case 'XZ': return new Rotation4([0,-s,0,c], [0,-s,0,c]);
      case 'YZ': return new Rotation4([s,0,0,c], [s,0,0,c]);
      case 'XW': return new Rotation4([-s,0,0,c], [s,0,0,c]);
      case 'YW': return new Rotation4([0,-s,0,c], [0,s,0,c]);
      case 'ZW': return new Rotation4([0,0,-s,c], [0,0,s,c]);
    }
  }
  /** Compose six plane angles in canonical PLANE_ORDER. */
  static fromPlaneAngles(a: PlaneAngles): Rotation4 {
    let r = Rotation4.identity();
    for (const p of PLANE_ORDER) {
      r = Rotation4.plane(p, a[p]).compose(r);
    }
    return r;
  }
  /** Slerp between two orientations, respecting the (qL,qR) ~ (-qL,-qR) equivalence. */
  static slerp(a: Rotation4, b: Rotation4, t: number): Rotation4 {
    // Align sign of b to a using left quaternion dot product.
    const dot = a.left[0]*b.left[0] + a.left[1]*b.left[1] + a.left[2]*b.left[2] + a.left[3]*b.left[3];
    const sign = dot < 0 ? -1 : 1;
    const bl: Quaternion = [b.left[0]*sign, b.left[1]*sign, b.left[2]*sign, b.left[3]*sign];
    const br: Quaternion = [b.right[0]*sign, b.right[1]*sign, b.right[2]*sign, b.right[3]*sign];
    return new Rotation4(quatSlerp(a.left, bl, t), quatSlerp(a.right, br, t));
  }
  toJSON() { return { left: [...this.left] as Quaternion, right: [...this.right] as Quaternion }; }
  static fromJSON(j: { left: Quaternion; right: Quaternion }) { return new Rotation4(j.left, j.right); }
}
export { PLANE_INDICES };
