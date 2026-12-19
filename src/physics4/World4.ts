import { Vector4 } from '../math4/Vector4';
import { RigidBody4, integrateBody } from './BivectorPhysics';
import { collidePair, solveContact, spherePlane, Contact } from './Collision4';

export interface WorldSettings {
  gravity: Vector4;
  fixedDt: number;
  iterations: number;
  groundEnabled: boolean;
  groundNormal: Vector4;
  groundOffset: number;
}

export class World4 {
  bodies: RigidBody4[] = [];
  settings: WorldSettings;
  time = 0;
  accumulator = 0;
  constructor(settings?: Partial<WorldSettings>) {
    this.settings = {
      gravity: settings?.gravity ?? new Vector4(0, -9.81, 0, 0),
      fixedDt: settings?.fixedDt ?? 1/60,
      iterations: settings?.iterations ?? 4,
      groundEnabled: settings?.groundEnabled ?? true,
      groundNormal: settings?.groundNormal ?? new Vector4(0, 1, 0, 0),
      groundOffset: settings?.groundOffset ?? -1.5,
    };
  }
  addBody(b: RigidBody4) { this.bodies.push(b); }
  removeBody(id: string) { this.bodies = this.bodies.filter(b => b.id !== id); }
  step(dt: number) {
    this.accumulator += dt;
    const h = this.settings.fixedDt;
    let guard = 0;
    while (this.accumulator >= h && guard++ < 8) {
      this.fixedStep(h);
      this.accumulator -= h;
    }
  }
  fixedStep(h: number) {
    for (const b of this.bodies) integrateBody(b, h, this.settings.gravity);
    const contacts: Contact[] = [];
    for (let i = 0; i < this.bodies.length; i++) for (let j = i+1; j < this.bodies.length; j++) {
      const c = collidePair(this.bodies[i], this.bodies[j]);
      if (c) contacts.push(c);
    }
    if (this.settings.groundEnabled) {
      const ground = this.bodies.find(b => b.id === '__ground__');
      for (const b of this.bodies) {
        if (b.id === '__ground__') continue;
        if (b.shape === 'sphere4') {
          const c = spherePlane(b, this.settings.groundNormal, this.settings.groundOffset, ground ?? b);
          if (c) contacts.push(c);
        }
      }
    }
    for (let it = 0; it < this.settings.iterations; it++) for (const c of contacts) solveContact(c, h);
    this.time += h;
  }
  totalMomentum(): Vector4 {
    let m = new Vector4();
    for (const b of this.bodies) if (b.bodyType === 'dynamic') m = m.add(b.linearVelocity.scale(b.mass));
    return m;
  }
  totalEnergy(): number {
    let e = 0;
    for (const b of this.bodies) {
      if (b.bodyType !== 'dynamic') continue;
      e += 0.5 * b.mass * b.linearVelocity.lengthSq();
      e += 0.5 * b.angularVelocity.dot(b.angularMomentum);
      e += b.mass * 9.81 * b.position.y;
    }
    return e;
  }
}
