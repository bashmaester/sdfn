import { Vector4 } from './Vector4';

export interface Bounds4 { min: Vector4; max: Vector4; }
export interface BoundingSphere4 { center: Vector4; radius: number; }

export function boundsFromCenterRadius(center: Vector4, radius: number): Bounds4 {
  return { min: center.sub(new Vector4(radius,radius,radius,radius)), max: center.add(new Vector4(radius,radius,radius,radius)) };
}
export function boundsUnion(a: Bounds4, b: Bounds4): Bounds4 {
  return {
    min: new Vector4(Math.min(a.min.x,b.min.x), Math.min(a.min.y,b.min.y), Math.min(a.min.z,b.min.z), Math.min(a.min.w,b.min.w)),
    max: new Vector4(Math.max(a.max.x,b.max.x), Math.max(a.max.y,b.max.y), Math.max(a.max.z,b.max.z), Math.max(a.max.w,b.max.w)),
  };
}
export function boundsExpand(b: Bounds4, amount: number): Bounds4 {
  const e = new Vector4(amount,amount,amount,amount);
  return { min: b.min.sub(e), max: b.max.add(e) };
}
export function boundsCenter(b: Bounds4): Vector4 { return b.min.add(b.max).scale(0.5); }
export function boundsSphere(b: Bounds4): BoundingSphere4 {
  const c = boundsCenter(b);
  return { center: c, radius: b.max.sub(c).length() };
}
/** Projected radius of an AABB along a unit normal (for slice occupancy). */
export function projectedRadius(halfExtents: Vector4, normal: Vector4): number {
  return Math.abs(normal.x)*halfExtents.x + Math.abs(normal.y)*halfExtents.y + Math.abs(normal.z)*halfExtents.z + Math.abs(normal.w)*halfExtents.w;
}
/** Occupancy interval of a bounding sphere along a slice normal. */
export function sphereOccupancy(s: BoundingSphere4, sliceOrigin: Vector4, normal: Vector4): [number, number] {
  const h = s.center.sub(sliceOrigin).dot(normal);
  return [h - s.radius, h + s.radius];
}
export function sphereIntersectsSlice(s: BoundingSphere4, sliceOrigin: Vector4, normal: Vector4): boolean {
  const [lo, hi] = sphereOccupancy(s, sliceOrigin, normal);
  return hi >= 0 && lo <= 0;
}
