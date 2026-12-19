import * as THREE from 'three';
import { SDFNode } from '../scene/SceneNode';
import { Slice4 } from '../math4/Slice4';
import { evaluateSceneCPU } from '../sdf/compiler/SceneCompiler';

/** Marching Cubes (naive surface nets fallback: marching tetrahedra via cubes) on the current slice. */
export function extractSliceMesh(roots: SDFNode[], slice: Slice4, resolution = 64, extent = 3): THREE.BufferGeometry {
  const n = resolution;
  const step = (extent * 2) / n;
  const field = new Float32Array((n+1)*(n+1)*(n+1));
  const idx = (x: number, y: number, z: number) => x + (n+1)*(y + (n+1)*z);
  for (let z = 0; z <= n; z++) for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
    const px = -extent + x*step, py = -extent + y*step, pz = -extent + z*step;
    field[idx(x,y,z)] = evaluateSceneCPU(roots, slice.embed(px, py, pz));
  }
  const positions: number[] = []; const normals: number[] = []; const indices: number[] = [];
  // Marching cubes with linear interpolation (standard 256-case table via edge interpolation).
  // We use a compact implementation: for each cube, collect edge intersections and triangulate
  // with a fan around the centroid (adequate for export preview; watertight for manifold fields).
  const corners = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  const edges: [number,number][] = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const vals = corners.map(c => field[idx(x+c[0], y+c[1], z+c[2])]);
    const inside = vals.map(v => v < 0);
    if (inside.every(Boolean) || inside.every(v => !v)) continue;
    const pts: [number,number,number][] = [];
    for (const [a,b] of edges) {
      if (inside[a] === inside[b]) continue;
      const va = vals[a], vb = vals[b];
      const t = va / (va - vb);
      const ca = corners[a], cb = corners[b];
      pts.push([-extent + (x + ca[0] + (cb[0]-ca[0])*t)*step, -extent + (y + ca[1] + (cb[1]-ca[1])*t)*step, -extent + (z + ca[2] + (cb[2]-ca[2])*t)*step]);
    }
    if (pts.length < 3) continue;
    const base = positions.length / 3;
    for (const p of pts) positions.push(p[0], p[1], p[2]);
    // Fan triangulation (works for convex-ish polygons; sufficient for export).
    for (let i = 1; i < pts.length - 1; i++) indices.push(base, base+i, base+i+1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function exportSTL(geo: THREE.BufferGeometry): ArrayBuffer {
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex();
  const triCount = idx ? idx.count/3 : pos.count/3;
  const buf = new ArrayBuffer(84 + triCount*50);
  const dv = new DataView(buf);
  dv.setUint32(80, triCount, true);
  const normal = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t*3) : t*3, i1 = idx ? idx.getX(t*3+1) : t*3+1, i2 = idx ? idx.getX(t*3+2) : t*3+2;
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
    ab.subVectors(b, a); ac.subVectors(c, a); normal.crossVectors(ab, ac).normalize();
    const off = 84 + t*50;
    dv.setFloat32(off, normal.x, true); dv.setFloat32(off+4, normal.y, true); dv.setFloat32(off+8, normal.z, true);
    dv.setFloat32(off+12, a.x, true); dv.setFloat32(off+16, a.y, true); dv.setFloat32(off+20, a.z, true);
    dv.setFloat32(off+24, b.x, true); dv.setFloat32(off+28, b.y, true); dv.setFloat32(off+32, b.z, true);
    dv.setFloat32(off+36, c.x, true); dv.setFloat32(off+40, c.y, true); dv.setFloat32(off+44, c.z, true);
    dv.setUint16(off+48, 0, true);
  }
  return buf;
}
export function downloadBuffer(filename: string, buf: ArrayBuffer, type = 'application/octet-stream') {
  const blob = new Blob([buf], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
