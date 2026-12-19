import { describe, expect, it } from 'vitest';
import { Vector4 } from '../../src/math4/Vector4';
import { Rotation4 } from '../../src/math4/Rotation4';
import { Matrix4D, PLANE_INDICES } from '../../src/math4/Matrix4D';
import { Slice4 } from '../../src/math4/Slice4';
import { Transform4 } from '../../src/math4/Transform4';

describe('4D rotations and slices', () => {
  it.each(Object.entries(PLANE_INDICES))('%s quaternion and matrix agree', (plane, pair) => {
    const p = new Vector4(0.7, -1.1, 0.4, 2.3);
    const r = Rotation4.plane(plane as keyof typeof PLANE_INDICES, 0.73);
    const m = Matrix4D.planeRotation(pair[0], pair[1], 0.73);
    expect(r.apply(p).sub(m.multiplyVector(p)).length()).toBeLessThan(1e-6);
    expect(r.inverse().apply(r.apply(p)).sub(p).length()).toBeLessThan(1e-6);
    expect(r.toMatrix().determinant()).toBeCloseTo(1, 5);
  });
  it('complementary rotations commute', () => {
    const p = new Vector4(1,2,3,4);
    const a = Rotation4.plane('XY', 0.4), b = Rotation4.plane('ZW', 0.7);
    expect(a.apply(b.apply(p)).sub(b.apply(a.apply(p))).length()).toBeLessThan(1e-8);
  });
  it('embeds and projects through rotated slice frames', () => {
    const s = Slice4.xyz(0.8); s.rotateFrame({XY:0.2,XZ:0.1,XW:0.8,YZ:0,YW:0.3,ZW:0});
    expect(s.basisX.dot(s.normal)).toBeCloseTo(0, 6);
    const q = s.project(s.embed(1,2,3));
    expect(q.x).toBeCloseTo(1); expect(q.y).toBeCloseTo(2); expect(q.z).toBeCloseTo(3); expect(q.signedOffset).toBeCloseTo(0.8);
  });
  it('roundtrips a 4D affine transform', () => {
    const t = new Transform4(new Vector4(2,3,-1,4), Rotation4.plane('XW', 0.6), new Vector4(2,3,1,4), new Vector4(1,0,0,1));
    const p = new Vector4(0.5, 0.7, -1, 0.2);
    expect(t.worldToLocal(t.localToWorld(p)).sub(p).length()).toBeLessThan(1e-6);
  });
});
