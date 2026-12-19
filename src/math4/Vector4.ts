/** Four-dimensional Euclidean vector. Coordinates: x, y, z, w (w is spatial). */
export class Vector4 {
  x: number; y: number; z: number; w: number;
  constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; }
  static zero() { return new Vector4(0, 0, 0, 0); }
  static fromArray(a: [number, number, number, number]) { return new Vector4(a[0], a[1], a[2], a[3]); }
  clone() { return new Vector4(this.x, this.y, this.z, this.w); }
  toArray(): [number, number, number, number] { return [this.x, this.y, this.z, this.w]; }
  set(x: number, y: number, z: number, w: number) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  copy(v: Vector4) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w; return this; }
  add(v: Vector4) { return new Vector4(this.x + v.x, this.y + v.y, this.z + v.z, this.w + v.w); }
  sub(v: Vector4) { return new Vector4(this.x - v.x, this.y - v.y, this.z - v.z, this.w - v.w); }
  addScaled(v: Vector4, s: number) { return new Vector4(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s, this.w + v.w * s); }
  scale(s: number) { return new Vector4(this.x * s, this.y * s, this.z * s, this.w * s); }
  negate() { return new Vector4(-this.x, -this.y, -this.z, -this.w); }
  dot(v: Vector4) { return this.x * v.x + this.y * v.y + this.z * v.z + this.w * v.w; }
  length() { return Math.sqrt(this.dot(this)); }
  lengthSq() { return this.dot(this); }
  normalize() { const l = this.length() || 1; return new Vector4(this.x / l, this.y / l, this.z / l, this.w / l); }
  lerp(v: Vector4, t: number) { return new Vector4(this.x + (v.x - this.x) * t, this.y + (v.y - this.y) * t, this.z + (v.z - this.z) * t, this.w + (v.w - this.w) * t); }
  component(i: number) { return [this.x, this.y, this.z, this.w][i]; }
  withComponent(i: number, v: number) { const a = this.toArray(); a[i] = v; return Vector4.fromArray(a as [number,number,number,number]); }
  isFinite() { return Number.isFinite(this.x) && Number.isFinite(this.y) && Number.isFinite(this.z) && Number.isFinite(this.w); }
}
export type Vec4Array = [number, number, number, number];
