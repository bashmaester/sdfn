import { Rotation4 } from '../math4/Rotation4';
import { Vector4 } from '../math4/Vector4';
import { Bivector4 } from '../math4/Bivector4';

export type Interpolation = 'step' | 'linear' | 'cubic' | 'spherical';
export interface Keyframe<T> { time: number; value: T; interpolation: Interpolation; }
export type TrackValue = number | [number,number,number,number] | { left: [number,number,number,number]; right: [number,number,number,number] };
export interface Track { id: string; nodeId: string; property: string; keys: Keyframe<TrackValue>[]; }
export interface AnimationDocument { duration: number; tracks: Track[]; loop: boolean; }

export function sampleNumber(keys: Keyframe<number>[], t: number): number {
  if (keys.length === 0) return 0;
  if (t <= keys[0].time) return keys[0].value;
  if (t >= keys[keys.length-1].time) return keys[keys.length-1].value;
  for (let i = 0; i < keys.length-1; i++) {
    const a = keys[i], b = keys[i+1];
    if (t >= a.time && t <= b.time) {
      if (a.interpolation === 'step') return a.value;
      const u = (t - a.time) / Math.max(b.time - a.time, 1e-9);
      const s = a.interpolation === 'cubic' ? u*u*(3-2*u) : u;
      return a.value + (b.value - a.value) * s;
    }
  }
  return keys[keys.length-1].value;
}
export function sampleVec4(keys: Keyframe<[number,number,number,number]>[], t: number): Vector4 {
  const comps = [0,1,2,3].map(i => sampleNumber(keys.map(k => ({ time: k.time, value: k.value[i], interpolation: k.interpolation })), t));
  return new Vector4(comps[0], comps[1], comps[2], comps[3]);
}
export function sampleRotation(keys: Keyframe<{ left: [number,number,number,number]; right: [number,number,number,number] }>[], t: number): Rotation4 {
  if (keys.length === 0) return Rotation4.identity();
  if (t <= keys[0].time) return new Rotation4(keys[0].value.left, keys[0].value.right);
  if (t >= keys[keys.length-1].time) { const l = keys[keys.length-1]; return new Rotation4(l.value.left, l.value.right); }
  for (let i = 0; i < keys.length-1; i++) {
    const a = keys[i], b = keys[i+1];
    if (t >= a.time && t <= b.time) {
      const u = (t - a.time) / Math.max(b.time - a.time, 1e-9);
      if (a.interpolation === 'step') return new Rotation4(a.value.left, a.value.right);
      return Rotation4.slerp(new Rotation4(a.value.left, a.value.right), new Rotation4(b.value.left, b.value.right), u);
    }
  }
  const l = keys[keys.length-1]; return new Rotation4(l.value.left, l.value.right);
}
export interface AngularVelocity4 { xy: number; xz: number; xw: number; yz: number; yw: number; zw: number; }
export function angularVelocityToBivector(av: AngularVelocity4): Bivector4 {
  return new Bivector4(av.xy, av.xz, av.xw, av.yz, av.yw, av.zw);
}
