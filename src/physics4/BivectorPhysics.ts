import { Vector4 } from '../math4/Vector4';
import { Bivector4, wedgeOperator } from '../math4/Bivector4';
import { Rotation4 } from '../math4/Rotation4';
import { Matrix4D } from '../math4/Matrix4D';

export type BodyType = 'static' | 'dynamic' | 'kinematic';
export type ShapeKind = 'sphere4' | 'box4' | 'plane4';

export interface RigidBody4 {
  id: string;
  name: string;
  shape: ShapeKind;
  radius: number;          // sphere radius / box half-size (uniform)
  halfSize: [number, number, number, number];
  position: Vector4;
  orientation: Rotation4;
  linearVelocity: Vector4;
  angularVelocity: Bivector4;
  angularMomentum: Bivector4;
  mass: number;
  inverseMass: number;
  inertiaBody: number[][]; // 6x6 body-frame inertia
  inverseInertiaBody: number[][]; // 6x6
  force: Vector4;
  torque: Bivector4;
  restitution: number;
  staticFriction: number;
  kineticFriction: number;
  bodyType: BodyType;
  nodeId?: string; // linked scene node
}

export function inertiaSphere(mass: number, r: number): number[][] {
  const I = Array.from({ length: 6 }, () => new Array(6).fill(0));
  const v = mass * r * r / 3;
  for (let i = 0; i < 6; i++) I[i][i] = v;
  return I;
}
export function inertiaBox(mass: number, half: [number,number,number,number]): number[][] {
  // Full side lengths l = 2*half. I_ij = m/12 * (l_i^2 + l_j^2).
  const l = half.map(v => 2*v);
  const pairs: [number, number][] = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
  const I = Array.from({ length: 6 }, () => new Array(6).fill(0));
  pairs.forEach(([i,j], k) => { I[k][k] = mass/12 * (l[i]*l[i] + l[j]*l[j]); });
  return I;
}
export function invert6(M: number[][]): number[][] {
  // Gauss-Jordan with partial pivoting.
  const n = 6;
  const A = M.map((r, i) => [...r, ...Array.from({length: n}, (_, j) => i===j?1:0)]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col+1; r < n; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    [A[col], A[piv]] = [A[piv], A[col]];
    const d = A[col][col] || 1e-12;
    for (let j = 0; j < 2*n; j++) A[col][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = A[r][col];
      for (let j = 0; j < 2*n; j++) A[r][j] -= f * A[col][j];
    }
  }
  return A.map(r => r.slice(n));
}
export function mat6Vec(M: number[][], v: Bivector4): Bivector4 {
  const a = v.toArray();
  const out = a.map((_, i) => M[i].reduce((s, x, j) => s + x * a[j], 0));
  return Bivector4.fromArray(out as [number,number,number,number,number,number]);
}
/** Induced 6D action of a 4D rotation on bivectors: (R2)_{(ij),(kl)} = R_ik R_jl - R_il R_jk. */
export function rotationToBivectorAction(R: Matrix4D): number[][] {
  const pairs: [number, number][] = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
  const M = Array.from({ length: 6 }, () => new Array(6).fill(0));
  for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) {
    const [i,j] = pairs[a], [k,l] = pairs[b];
    M[a][b] = R.get(k,i)*R.get(l,j) - R.get(l,i)*R.get(k,j);
  }
  return M;
}
export function transpose6(M: number[][]): number[][] {
  return M[0].map((_, i) => M.map(r => r[i]));
}
export function multiply6(A: number[][], B: number[][]): number[][] {
  return A.map(r => B[0].map((_, j) => r.reduce((s, x, k) => s + x * B[k][j], 0)));
}
export function worldInertia(body: RigidBody4): number[][] {
  const R2 = rotationToBivectorAction(body.orientation.toMatrix());
  return multiply6(multiply6(R2, body.inertiaBody), transpose6(R2));
}
export function worldInverseInertia(body: RigidBody4): number[][] {
  return invert6(worldInertia(body));
}

export function createSphereBody(id: string, name: string, pos: Vector4, radius: number, mass = 1): RigidBody4 {
  const inertia = inertiaSphere(mass, radius);
  return {
    id, name, shape: 'sphere4', radius, halfSize: [radius,radius,radius,radius],
    position: pos.clone(), orientation: Rotation4.identity(),
    linearVelocity: new Vector4(), angularVelocity: Bivector4.zero(), angularMomentum: Bivector4.zero(),
    mass, inverseMass: mass > 0 ? 1/mass : 0,
    inertiaBody: inertia, inverseInertiaBody: invert6(inertia),
    force: new Vector4(), torque: Bivector4.zero(),
    restitution: 0.4, staticFriction: 0.5, kineticFriction: 0.3, bodyType: 'dynamic',
  };
}
export function createBoxBody(id: string, name: string, pos: Vector4, half: [number,number,number,number], mass = 1): RigidBody4 {
  const inertia = inertiaBox(mass, half);
  return {
    id, name, shape: 'box4', radius: Math.max(...half), halfSize: half,
    position: pos.clone(), orientation: Rotation4.identity(),
    linearVelocity: new Vector4(), angularVelocity: Bivector4.zero(), angularMomentum: Bivector4.zero(),
    mass, inverseMass: mass > 0 ? 1/mass : 0,
    inertiaBody: inertia, inverseInertiaBody: invert6(inertia),
    force: new Vector4(), torque: Bivector4.zero(),
    restitution: 0.3, staticFriction: 0.6, kineticFriction: 0.4, bodyType: 'dynamic',
  };
}

/** Semi-implicit Euler step with world-space angular momentum integration. */
export function integrateBody(body: RigidBody4, dt: number, gravity: Vector4) {
  if (body.bodyType === 'static') return;
  if (body.bodyType === 'dynamic') {
    body.force = body.force.add(gravity.scale(body.mass));
    body.linearVelocity = body.linearVelocity.add(body.force.scale(body.inverseMass * dt));
    body.position = body.position.add(body.linearVelocity.scale(dt));
    body.angularMomentum = body.angularMomentum.add(body.torque.scale(dt));
    const invI = worldInverseInertia(body);
    body.angularVelocity = mat6Vec(invI, body.angularMomentum);
  }
  // Orientation update: R <- exp(Ω dt) * R (world-space angular velocity).
  const dR = body.angularVelocity.exp(dt);
  const newMat = dR.multiply(body.orientation.toMatrix());
  // Convert back to quaternion pair via plane-angle-free path: use matrix->pair
  // by extracting via Rotation4 composition is not available; instead store
  // orientation as matrix-backed pair using a helper that builds pair from matrix
  // through axis-angle decomposition per plane is complex. For the integrator we
  // keep orientation as Rotation4 by composing with the incremental rotation
  // represented as a pair built from the bivector's dominant planes.
  // Practical approach: build incremental pair from exp matrix by converting
  // the skew matrix to plane angles when single-plane, else use small-angle
  // quaternion-pair approximation.
  const inc = bivectorToRotationPair(body.angularVelocity, dt);
  body.orientation = inc.compose(body.orientation);
  void newMat;
  body.force = new Vector4(); body.torque = Bivector4.zero();
}

/** Small-angle Spin(4) pair for a bivector increment (exact for single-plane, first-order otherwise). */
export function bivectorToRotationPair(omega: Bivector4, dt: number): Rotation4 {
  // Compose six single-plane increments (exact when planes commute, accurate for small dt).
  const planes: [keyof import('../math4/Matrix4D').PlaneAngles, number][] = [
    ['XY', omega.xy*dt], ['XZ', omega.xz*dt], ['XW', omega.xw*dt],
    ['YZ', omega.yz*dt], ['YW', omega.yw*dt], ['ZW', omega.zw*dt],
  ];
  let r = Rotation4.identity();
  for (const [p, a] of planes) r = Rotation4.plane(p, a).compose(r);
  return r;
}

/** Effective inverse mass at contact point: K = 1/m I + [r]*^T I^-1 [r]*. */
export function effectiveInverseMass(body: RigidBody4, r: Vector4): number[][] {
  const W = wedgeOperator(r); // 6x4
  const invI = worldInverseInertia(body);
  // [r]*^T (4x6) * invI (6x6) * [r]* (6x4) -> 4x4
  const tmp = multiply6(transpose6(W as any) as any, invI as any) as unknown as number[][];
  // tmp is 4x6; multiply by W (6x4)
  const K = Array.from({ length: 4 }, (_, i) => Array.from({ length: 4 }, (_, j) => {
    let s = 0; for (let k = 0; k < 6; k++) s += (tmp as any)[i][k] * W[k][j];
    return s + (i===j ? body.inverseMass : 0);
  }));
  return K;
}
export function applyImpulse(body: RigidBody4, impulse: Vector4, r: Vector4) {
  if (body.bodyType !== 'dynamic') return;
  body.linearVelocity = body.linearVelocity.add(impulse.scale(body.inverseMass));
  const W = wedgeOperator(r);
  const j = [impulse.x, impulse.y, impulse.z, impulse.w];
  const biv = [0,0,0,0,0,0].map((_, i) => W[i].reduce((s, x, k) => s + x * j[k], 0));
  const invI = worldInverseInertia(body);
  const dOmega = mat6Vec(invI, Bivector4.fromArray(biv as [number,number,number,number,number,number]));
  body.angularVelocity = body.angularVelocity.add(dOmega);
  body.angularMomentum = mat6Vec(worldInertia(body), body.angularVelocity);
}
