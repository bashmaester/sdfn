import { Vector4 } from '../math4/Vector4';
import { Bounds4 } from '../math4/Bounds4';

export enum FieldType {
  EXACT_DISTANCE = 'EXACT_DISTANCE',
  CONSERVATIVE_DISTANCE = 'CONSERVATIVE_DISTANCE',
  LIPSCHITZ_IMPLICIT = 'LIPSCHITZ_IMPLICIT',
  APPROXIMATE_DISTANCE = 'APPROXIMATE_DISTANCE',
  GENERAL_IMPLICIT = 'GENERAL_IMPLICIT',
}

export interface Field4 {
  evaluate(point: Vector4): number;
  gradient?(point: Vector4): Vector4;
  bounds(): Bounds4;
  fieldType(): FieldType;
}

export function numericGradient4(f: (p: Vector4) => number, p: Vector4, eps = 1e-4): Vector4 {
  const gx = f(p.add(new Vector4(eps,0,0,0))) - f(p.sub(new Vector4(eps,0,0,0)));
  const gy = f(p.add(new Vector4(0,eps,0,0))) - f(p.sub(new Vector4(0,eps,0,0)));
  const gz = f(p.add(new Vector4(0,0,eps,0))) - f(p.sub(new Vector4(0,0,eps,0)));
  const gw = f(p.add(new Vector4(0,0,0,eps))) - f(p.sub(new Vector4(0,0,0,eps)));
  return new Vector4(gx/(2*eps), gy/(2*eps), gz/(2*eps), gw/(2*eps));
}
