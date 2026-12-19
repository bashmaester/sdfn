import { useEditor } from '../app/EditorState';
import { Slice4 } from '../math4/Slice4';
import { compileScene } from '../sdf/compiler/SceneCompiler';
import { sphereOccupancy } from '../math4/Bounds4';
import { collectPrimitives } from '../scene/SceneNode';
import { primitiveBounds } from '../sdf/primitives/Primitives';

export default function SliceNavigator() {
  const { slice, setSlice, roots, materials, selectedId, wPlaying, setWPlaying, pushHistory } = useEditor();
  void compileScene;
  void materials;
  const prims = collectPrimitives(roots);
  // Compute per-primitive occupancy.
  const intervals = prims.map(p => {
    const lb = primitiveBounds(p.primitive, p.parameters);
    // Transform bounds center/radius to world.
    const center = lb.min.add(lb.max).scale(0.5);
    const worldCenter = p.transform.localToWorld(center);
    const radius = lb.max.sub(center).length() * Math.max(...p.transform.scale.toArray().map(Math.abs));
    const [lo, hi] = sphereOccupancy({ center: worldCenter, radius }, slice.origin, slice.normal);
    return { name: p.name, lo, hi, id: p.id };
  });
  const sel = selectedId ? prims.find(p => p.id === selectedId) : null;
  const selInterval = sel ? intervals.find(i => i.id === sel.id) : null;
  const RANGE = 3;
  const pct = (v: number) => ((v + RANGE) / (RANGE * 2)) * 100;

  const setOffset = (v: number) => { const s = slice.clone(); s.offset = Math.max(-RANGE, Math.min(RANGE, v)); setSlice(s); };
  const applyPreset = (preset: 'XYZ'|'XYW'|'XZW'|'YZW') => {
    const s = Slice4.fromPreset(preset, slice.offset);
    s.origin = slice.origin.clone();
    setSlice(s); pushHistory();
  };
  const rotateSlice = (plane: 'XY'|'XZ'|'XW'|'YZ'|'YW'|'ZW', deg: number) => {
    const s = slice.clone();
    s.rotateFrame({ XY: plane==='XY'?deg*Math.PI/180:0, XZ: plane==='XZ'?deg*Math.PI/180:0, XW: plane==='XW'?deg*Math.PI/180:0, YZ: plane==='YZ'?deg*Math.PI/180:0, YW: plane==='YW'?deg*Math.PI/180:0, ZW: plane==='ZW'?deg*Math.PI/180:0 });
    setSlice(s);
  };

  return (
    <div style={{ padding: '6px 12px', background: '#141824', borderTop: '1px solid #262c3a' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#c8b8ff' }}>Fourth Dimension</span>
        <span style={{ fontSize: 11, color: '#9aa4b2' }}>W = {slice.offset.toFixed(3)}</span>
        <input type="number" step={0.05} value={Number(slice.offset.toFixed(3))} onChange={e => setOffset(parseFloat(e.target.value) || 0)}
          style={{ width: 80, background: '#1a1f2b', color: '#e6e9ef', border: '1px solid #333a4d', borderRadius: 4, padding: '2px 6px', fontSize: 12 }} />
        <button onClick={() => setWPlaying(!wPlaying)} style={btn}>{wPlaying ? '⏸ Pause W' : '▶ Traverse W'}</button>
        <button onClick={() => setOffset(slice.offset - 0.25)} style={btn}>◀</button>
        <button onClick={() => setOffset(slice.offset + 0.25)} style={btn}>▶</button>
        <button onClick={() => { const s = slice.clone(); s.offset = 0; setSlice(s); }} style={btn}>Reset</button>
        <span style={{ fontSize: 11, color: '#7c8aa0' }}>Presets:</span>
        {(['XYZ','XYW','XZW','YZW'] as const).map(p => <button key={p} onClick={() => applyPreset(p)} style={btn}>{p}</button>)}
        <span style={{ fontSize: 11, color: '#7c8aa0' }}>Rotate slice:</span>
        {(['XY','XZ','XW','YZ','YW','ZW'] as const).map(p => (
          <span key={p} style={{ display: 'inline-flex', gap: 2 }}>
            <button onClick={() => rotateSlice(p, -15)} style={btn} title={`${p} -15°`}>{p}-</button>
            <button onClick={() => rotateSlice(p, 15)} style={btn} title={`${p} +15°`}>{p}+</button>
          </span>
        ))}
        {selInterval && <span style={{ fontSize: 11, color: '#c8b8ff' }}>Selected “{selInterval.name}” occupies W [{selInterval.lo.toFixed(2)}, {selInterval.hi.toFixed(2)}]</span>}
      </div>
      <div style={{ position: 'relative', height: 44, marginTop: 4, background: '#0d1017', borderRadius: 4, border: '1px solid #262c3a' }}>
        {intervals.map(iv => (
          <div key={iv.id} title={`${iv.name}: [${iv.lo.toFixed(2)}, ${iv.hi.toFixed(2)}]`}
            style={{ position: 'absolute', top: 6, height: 8, left: `${pct(Math.max(iv.lo, -RANGE))}%`, width: `${Math.max(0, pct(Math.min(iv.hi, RANGE)) - pct(Math.max(iv.lo, -RANGE)))}%`,
              background: iv.id === selectedId ? '#aa44ff' : '#3a4a6b', borderRadius: 2 }} />
        ))}
        <div style={{ position: 'absolute', top: 18, bottom: 6, left: `${pct(slice.offset)}%`, width: 2, background: '#c8b8ff' }} />
        <input type="range" min={-RANGE} max={RANGE} step={0.01} value={slice.offset} onChange={e => setOffset(parseFloat(e.target.value))}
          style={{ position: 'absolute', top: 26, left: 0, width: '100%', opacity: 0.9 }} />
        <div style={{ position: 'absolute', bottom: 0, left: 4, fontSize: 10, color: '#7c8aa0' }}>-{RANGE}</div>
        <div style={{ position: 'absolute', bottom: 0, right: 4, fontSize: 10, color: '#7c8aa0' }}>+{RANGE}</div>
        <div style={{ position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)', fontSize: 10, color: '#7c8aa0' }}>Object occupancy along slice normal</div>
      </div>
    </div>
  );
}
const btn: React.CSSProperties = { background: '#232a3b', color: '#e6e9ef', border: '1px solid #333a4d', borderRadius: 4, padding: '3px 8px', fontSize: 11, cursor: 'pointer' };
