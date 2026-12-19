import { Vector4 } from '../math4/Vector4';
import { wedgeOperator } from '../math4/Bivector4';
import { RigidBody4, effectiveInverseMass, applyImpulse } from './BivectorPhysics';

export interface Contact {
  point: Vector4;
  normal: Vector4; // unit, pointing from A to B
  penetration: number;
  a: RigidBody4;
  b: RigidBody4;
}

function closestPointOnBox(local: Vector4, half: [number,number,number,number]): Vector4 {
  return new Vector4(
    Math.max(-half[0], Math.min(half[0], local.x)),
    Math.max(-half[1], Math.min(half[1], local.y)),
    Math.max(-half[2], Math.min(half[2], local.z)),
    Math.max(-half[3], Math.min(half[3], local.w)));
}

export function sphereSphere(a: RigidBody4, b: RigidBody4): Contact | null {
  const delta = b.position.sub(a.position);
  const dist = delta.length();
  const minDist = a.radius + b.radius;
  if (dist >= minDist || dist < 1e-9) return null;
  const normal = delta.scale(1/dist);
  return { point: a.position.add(normal.scale(a.radius - (minDist-dist)/2)), normal, penetration: minDist - dist, a, b };
}
export function spherePlane(s: RigidBody4, planeNormal: Vector4, planeOffset: number, planeBody: RigidBody4): Contact | null {
  const n = planeNormal.normalize();
  const d = s.position.dot(n) - planeOffset;
  if (d >= s.radius) return null;
  return { point: s.position.sub(n.scale(s.radius)), normal: n, penetration: s.radius - d, a: planeBody, b: s };
}
export function sphereBox(s: RigidBody4, box: RigidBody4): Contact | null {
  const inv = box.orientation.inverse();
  const local = inv.apply(s.position.sub(box.position));
  const clamped = closestPointOnBox(local, box.halfSize);
  const diff = local.sub(clamped);
  const dist = diff.length();
  if (dist >= s.radius) return null;
  let normalLocal: Vector4;
  if (dist > 1e-9) normalLocal = diff.scale(1/dist);
  else {
    // Center inside box: push along smallest penetration axis.
    const pens = box.halfSize.map((h, i) => h - Math.abs(local.component(i)));
    let axis = 0; for (let i = 1; i < 4; i++) if (pens[i] < pens[axis]) axis = i;
    normalLocal = new Vector4(0,0,0,0).withComponent(axis, Math.sign(local.component(axis)) || 1);
  }
  const normal = box.orientation.apply(normalLocal);
  const worldClosest = box.position.add(box.orientation.apply(clamped));
  return { point: worldClosest, normal, penetration: s.radius - dist, a: box, b: s };
}

/** 4D box SAT: 4+4 face normals + edge×face (Hodge dual) candidates (56 before degeneracy culling). */
export function boxBoxSAT(a: RigidBody4, b: RigidBody4): Contact | null {
  const Ra = a.orientation.toMatrix(), Rb = b.orientation.toMatrix();
  const axesA = [0,1,2,3].map(i => Ra.column(i));
  const axesB = [0,1,2,3].map(i => Rb.column(i));
  const candidates: Vector4[] = [...axesA, ...axesB];
  // Edge (4 each) × face bivector (6 each) via Hodge dual of trivector.
  const hodgeDual = (u: Vector4, v: Vector4, w: Vector4): Vector4 => {
    // *(u∧v∧w): components are 3x3 minors with Levi-Civita signs.
    const c = (i: number, j: number, k: number) => {
      const U = [u.x,u.y,u.z,u.w], V = [v.x,v.y,v.z,v.w], W = [w.x,w.y,w.z,w.w];
      return U[i]*(V[j]*W[k]-V[k]*W[j]) - U[j]*(V[i]*W[k]-V[k]*W[i]) + U[k]*(V[i]*W[j]-V[j]*W[i]);
    };
    // Complement indices: for output component m, use the 3 indices != m.
    const out = [0,0,0,0];
    for (let m = 0; m < 4; m++) {
      const idx = [0,1,2,3].filter(x => x !== m);
      const sign = [1,-1,1,-1][m]; // orientation sign
      out[m] = sign * c(idx[0], idx[1], idx[2]);
    }
    return new Vector4(out[0], out[1], out[2], out[3]);
  };
  const faceBivectors = (axes: Vector4[]): [Vector4, Vector4][] => {
    const pairs: [number,number][] = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
    return pairs.map(([i,j]) => [axes[i], axes[j]]);
  };
  for (const ea of axesA) for (const [f1,f2] of faceBivectors(axesB)) {
    const n = hodgeDual(ea, f1, f2);
    if (n.length() > 1e-6) candidates.push(n.normalize());
  }
  for (const eb of axesB) for (const [f1,f2] of faceBivectors(axesA)) {
    const n = hodgeDual(eb, f1, f2);
    if (n.length() > 1e-6) candidates.push(n.normalize());
  }
  const delta = b.position.sub(a.position);
  let minOverlap = Infinity; let bestAxis: Vector4 | null = null;
  const projRadius = (axes: Vector4[], half: [number,number,number,number], n: Vector4) =>
    Math.abs(n.dot(axes[0]))*half[0] + Math.abs(n.dot(axes[1]))*half[1] + Math.abs(n.dot(axes[2]))*half[2] + Math.abs(n.dot(axes[3]))*half[3];
  for (const n of candidates) {
    const dist = Math.abs(delta.dot(n));
    const overlap = projRadius(axesA, a.halfSize, n) + projRadius(axesB, b.halfSize, n) - dist;
    if (overlap < 0) return null; // separating axis found
    if (overlap < minOverlap) { minOverlap = overlap; bestAxis = n; }
  }
  if (!bestAxis) return null;
  const normal = delta.dot(bestAxis) >= 0 ? bestAxis : bestAxis.negate();
  const point = a.position.add(b.position).scale(0.5);
  return { point, normal, penetration: minOverlap, a, b };
}

export function collidePair(a: RigidBody4, b: RigidBody4): Contact | null {
  if (a.shape === 'sphere4' && b.shape === 'sphere4') return sphereSphere(a, b);
  if (a.shape === 'sphere4' && b.shape === 'box4') return sphereBox(a, b);
  if (a.shape === 'box4' && b.shape === 'sphere4') {
    const c = sphereBox(b, a);
    if (!c) return null;
    return { ...c, normal: c.normal.negate(), a, b };
  }
  if (a.shape === 'box4' && b.shape === 'box4') return boxBoxSAT(a, b);
  return null;
}

/** Sequential-impulse solver with friction (single pass per contact, warm-start ready). */
export function solveContact(c: Contact, dt: number) {
  const rA = c.point.sub(c.a.position), rB = c.point.sub(c.b.position);
  const KA = effectiveInverseMass(c.a, rA), KB = effectiveInverseMass(c.b, rB);
  const K = KA.map((row, i) => row.map((v, j) => v + KB[i][j]));
  // Relative velocity at contact.
  const velAt = (body: RigidBody4, r: Vector4) => {
    const W = wedgeOperator(r);
    const w = body.angularVelocity.toArray();
    const rot = [0,0,0,0];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) rot[j] += W[i][j] * w[i];
    return body.linearVelocity.add(new Vector4(rot[0],rot[1],rot[2],rot[3]));
  };
  const rel = velAt(c.b, rB).sub(velAt(c.a, rA));
  const un = rel.dot(c.normal);
  if (un > 0) return; // separating
  const e = Math.min(c.a.restitution, c.b.restitution);
  // Normal impulse: jn = -(1+e) un / (n^T K n)
  const Kn = [0,0,0,0].map((_, i) => K[i].reduce((s, x, j) => s + x * c.normal.component(j), 0));
  const denom = Kn.reduce((s, x, i) => s + x * c.normal.component(i), 0) || 1e-9;
  const jn = -(1 + e) * un / denom;
  const impulse = c.normal.scale(jn);
  applyImpulse(c.a, impulse.negate(), rA);
  applyImpulse(c.b, impulse, rB);
  // Friction: tangent impulse clamped by Coulomb cone (static/kinetic blend).
  const rel2 = velAt(c.b, rB).sub(velAt(c.a, rA));
  const tangent = rel2.sub(c.normal.scale(rel2.dot(c.normal)));
  const tl = tangent.length();
  if (tl > 1e-9) {
    const tDir = tangent.scale(1/tl);
    const Kt = [0,0,0,0].map((_, i) => K[i].reduce((s, x, j) => s + x * tDir.component(j), 0));
    const denomT = Kt.reduce((s, x, i) => s + x * tDir.component(i), 0) || 1e-9;
    const jt = -rel2.dot(tDir) / denomT;
    const mu = tl < 0.1 ? Math.min(c.a.staticFriction, c.b.staticFriction) : Math.min(c.a.kineticFriction, c.b.kineticFriction);
    const clamped = Math.max(-mu * Math.abs(jn), Math.min(mu * Math.abs(jn), jt));
    const fImpulse = tDir.scale(clamped);
    applyImpulse(c.a, fImpulse.negate(), rA);
    applyImpulse(c.b, fImpulse, rB);
  }
  // Positional correction (Baumgarte).
  const slop = 0.001, percent = 0.4;
  const corr = Math.max(c.penetration - slop, 0) * percent / Math.max(c.a.inverseMass + c.b.inverseMass, 1e-9);
  if (c.a.bodyType === 'dynamic') c.a.position = c.a.position.sub(c.normal.scale(corr * c.a.inverseMass));
  if (c.b.bodyType === 'dynamic') c.b.position = c.b.position.add(c.normal.scale(corr * c.b.inverseMass));
  void dt;
}
