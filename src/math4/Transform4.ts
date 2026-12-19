import { Vector4 } from './Vector4';
import { Matrix4D, PlaneAngles } from './Matrix4D';
import { Rotation4 } from './Rotation4';

export interface Transform4Data {
  position: [number, number, number, number];
  rotation: { left: [number, number, number, number]; right: [number, number, number, number] };
  scale: [number, number, number, number];
  pivot: [number, number, number, number];
}

/**
 * 4D affine transform: p_world = position + pivot + R*S*(p_local - pivot).
 * Linear part is a 4x4 matrix; translation is a separate 4-vector.
 */
export class Transform4 {
  position: Vector4;
  rotation: Rotation4;
  scale: Vector4;
  pivot: Vector4;
  constructor(position?: Vector4, rotation?: Rotation4, scale?: Vector4, pivot?: Vector4) {
    this.position = position ?? new Vector4(0,0,0,0);
    this.rotation = rotation ?? Rotation4.identity();
    this.scale = scale ?? new Vector4(1,1,1,1);
    this.pivot = pivot ?? new Vector4(0,0,0,0);
  }
  static identity() { return new Transform4(); }
  clone() { return new Transform4(this.position.clone(), this.rotation.clone(), this.scale.clone(), this.pivot.clone()); }
  /** Linear part R*S. */
  linearMatrix(): Matrix4D {
    return this.rotation.toMatrix().multiply(Matrix4D.scale(this.scale));
  }
  /** Inverse linear part (S^-1 * R^T), for SDF domain mapping. */
  inverseLinearMatrix(): Matrix4D {
    const invScale = new Vector4(
      1 / (this.scale.x || 1e-9), 1 / (this.scale.y || 1e-9),
      1 / (this.scale.z || 1e-9), 1 / (this.scale.w || 1e-9));
    return Matrix4D.scale(invScale).multiply(this.rotation.toMatrix().transpose());
  }
  /** Conservative distance scale factor (smallest |scale|). */
  minScaleFactor() {
    return Math.min(Math.abs(this.scale.x), Math.abs(this.scale.y), Math.abs(this.scale.z), Math.abs(this.scale.w)) || 1e-9;
  }
  /** World -> local (SDF evaluation direction). */
  worldToLocal(p: Vector4): Vector4 {
    const d = p.sub(this.position).sub(this.pivot);
    const q = this.inverseLinearMatrix().multiplyVector(d);
    return q.add(this.pivot);
  }
  /** Local -> world. */
  localToWorld(p: Vector4): Vector4 {
    const d = p.sub(this.pivot);
    const q = this.linearMatrix().multiplyVector(d);
    return q.add(this.pivot).add(this.position);
  }
  setPlaneAngle(plane: keyof PlaneAngles, angle: number) {
    // Rebuild rotation from current plane-angle decomposition is not stored;
    // instead compose an incremental rotation on top of current orientation.
    this.rotation = Rotation4.plane(plane, angle).compose(this.rotation);
  }
  toJSON(): Transform4Data {
    return {
      position: this.position.toArray(),
      rotation: { left: [...this.rotation.left] as [number,number,number,number], right: [...this.rotation.right] as [number,number,number,number] },
      scale: this.scale.toArray(),
      pivot: this.pivot.toArray(),
    };
  }
  static fromJSON(j: Transform4Data): Transform4 {
    return new Transform4(
      Vector4.fromArray(j.position),
      new Rotation4(j.rotation.left, j.rotation.right),
      Vector4.fromArray(j.scale),
      Vector4.fromArray(j.pivot ?? [0,0,0,0]),
    );
  }
}
