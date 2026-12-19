import { useEditor } from '../app/EditorState';
import { findNode, SDFNode } from '../scene/SceneNode';
import { Vector4 } from '../math4/Vector4';
import { Rotation4 } from '../math4/Rotation4';

function Num({ label, value, onChange, step = 0.1, min, max }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, margin: '2px 0' }}>
      <span style={{ width: 44, color: '#9aa4b2' }}>{label}</span>
      <input type="number" value={Number(value.toFixed(4))} step={step} min={min} max={max}
        onChange={e => onChange(parseFloat(e.target.value) || 0)}
        style={{ width: 90, background: '#1a1f2b', color: '#e6e9ef', border: '1px solid #333a4d', borderRadius: 4, padding: '3px 6px' }} />
    </label>
  );
}
function Slider({ label, value, onChange, min, max, step = 0.05, unit = '' }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, margin: '2px 0' }}>
      <span style={{ width: 90, color: '#9aa4b2' }}>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(parseFloat(e.target.value))} style={{ flex: 1 }} />
      <span style={{ width: 52, textAlign: 'right', color: '#e6e9ef' }}>{value.toFixed(2)}{unit}</span>
    </label>
  );
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ borderTop: '1px solid #262c3a', padding: '8px 10px' }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.6, color: '#7c8aa0', textTransform: 'uppercase', marginBottom: 6 }}>{title}</div>
      {children}
    </div>
  );
}

export default function Inspector() {
  const { roots, materials, selectedId, updateNode, updateMaterial, addMaterial, pushHistory, slice, setSlice } = useEditor();
  const node = selectedId ? findNode(roots, selectedId) : null;

  if (!node) {
    return (
      <div style={{ padding: 12, fontSize: 13, color: '#9aa4b2' }}>
        <div style={{ fontWeight: 700, color: '#e6e9ef', marginBottom: 8 }}>Inspector</div>
        <p>Select an object in the viewport or hierarchy.</p>
        <Section title="Slice">
          <Num label="Offset" value={slice.offset} onChange={v => { const s = slice.clone(); s.offset = v; setSlice(s); }} />
          <div style={{ fontSize: 11, color: '#7c8aa0' }}>Normal: ({slice.normal.x.toFixed(2)}, {slice.normal.y.toFixed(2)}, {slice.normal.z.toFixed(2)}, {slice.normal.w.toFixed(2)})</div>
        </Section>
        <Section title="Materials">
          {materials.map(m => (
            <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '4px 0' }}>
              <span style={{ width: 14, height: 14, background: `rgb(${m.color.map(v => Math.round(v*255)).join(',')})`, borderRadius: 3, border: '1px solid #444' }} />
              <span style={{ fontSize: 12 }}>{m.name}</span>
            </div>
          ))}
          <button onClick={() => addMaterial()} style={btn}>+ Material</button>
        </Section>
      </div>
    );
  }

  const t = node.transform;
  const setPos = (i: number, v: number) => updateNode(node.id, n => { const a = n.transform.position.toArray(); a[i] = v; n.transform.position = Vector4.fromArray(a as [number,number,number,number]); });
  const setScale = (i: number, v: number) => updateNode(node.id, n => { const a = n.transform.scale.toArray(); a[i] = v; n.transform.scale = Vector4.fromArray(a as [number,number,number,number]); });
  const rotatePlane = (plane: 'XY'|'XZ'|'XW'|'YZ'|'YW'|'ZW', deg: number) => {
    updateNode(node.id, n => { n.transform.rotation = Rotation4.plane(plane, deg * Math.PI/180).compose(n.transform.rotation); });
  };

  return (
    <div style={{ overflowY: 'auto', height: '100%' }}>
      <div style={{ padding: '10px 10px 4px' }}>
        <input value={node.name} onChange={e => updateNode(node.id, n => { n.name = e.target.value; })}
          style={{ width: '100%', background: '#1a1f2b', color: '#e6e9ef', border: '1px solid #333a4d', borderRadius: 4, padding: '5px 8px', fontWeight: 700 }} />
        <div style={{ display: 'flex', gap: 6, marginTop: 6, fontSize: 11 }}>
          <label><input type="checkbox" checked={node.enabled} onChange={e => updateNode(node.id, n => { n.enabled = e.target.checked; })} /> Enabled</label>
          <label><input type="checkbox" checked={node.visible} onChange={e => updateNode(node.id, n => { n.visible = e.target.checked; })} /> Visible</label>
          <label><input type="checkbox" checked={node.locked} onChange={e => updateNode(node.id, n => { n.locked = e.target.checked; })} /> Locked</label>
        </div>
      </div>

      <Section title="Transform (XYZW)">
        <Num label="X" value={t.position.x} onChange={v => setPos(0, v)} />
        <Num label="Y" value={t.position.y} onChange={v => setPos(1, v)} />
        <Num label="Z" value={t.position.z} onChange={v => setPos(2, v)} />
        <Num label="W" value={t.position.w} onChange={v => setPos(3, v)} />
        <div style={{ fontSize: 11, color: '#7c8aa0', marginTop: 4 }}>Scale</div>
        <Num label="SX" value={t.scale.x} onChange={v => setScale(0, v)} />
        <Num label="SY" value={t.scale.y} onChange={v => setScale(1, v)} />
        <Num label="SZ" value={t.scale.z} onChange={v => setScale(2, v)} />
        <Num label="SW" value={t.scale.w} onChange={v => setScale(3, v)} />
      </Section>

      <Section title="4D Rotation (incremental)">
        {(['XY','XZ','XW','YZ','YW','ZW'] as const).map(p => (
          <div key={p} style={{ display: 'flex', gap: 4, margin: '2px 0' }}>
            <span style={{ width: 30, fontSize: 12, color: '#9aa4b2' }}>{p}</span>
            <button onClick={() => rotatePlane(p, -15)} style={btnSmall}>-15°</button>
            <button onClick={() => rotatePlane(p, 15)} style={btnSmall}>+15°</button>
            <button onClick={() => rotatePlane(p, 90)} style={btnSmall}>90°</button>
          </div>
        ))}
        <div style={{ fontSize: 11, color: '#7c8aa0' }}>Double rotation: apply XY then ZW (or XZ/YW, XW/YZ) — they commute.</div>
      </Section>

      {node.type === 'primitive' && <PrimitiveParams node={node} />}
      {node.type === 'boolean' && (
        <Section title="Boolean">
          <div style={{ fontSize: 12, marginBottom: 4 }}>Op: {node.operation} · Children: {node.children.length}</div>
          <Slider label="Smoothing" value={node.smoothing} onChange={v => updateNode(node.id, n => { if (n.type === 'boolean') n.smoothing = v; })} min={0} max={0.5} />
        </Section>
      )}
      {node.type === 'modifier' && (
        <Section title={`Modifier: ${node.modifier}`}>
          {node.modifier === 'twist' && <Slider label="Amount" value={node.parameters.amount ?? 1} onChange={v => updateNode(node.id, n => { if (n.type === 'modifier') n.parameters.amount = v; })} min={-3} max={3} />}
          {node.modifier === 'bend' && <Slider label="Amount" value={node.parameters.amount ?? 0.5} onChange={v => updateNode(node.id, n => { if (n.type === 'modifier') n.parameters.amount = v; })} min={-2} max={2} />}
          {node.modifier === 'offset' && <Slider label="Amount" value={node.parameters.amount ?? 0.1} onChange={v => updateNode(node.id, n => { if (n.type === 'modifier') n.parameters.amount = v; })} min={-0.5} max={0.5} />}
          {node.modifier === 'shell' && <Slider label="Thickness" value={node.parameters.thickness ?? 0.1} onChange={v => updateNode(node.id, n => { if (n.type === 'modifier') n.parameters.thickness = v; })} min={0.01} max={0.5} />}
          {node.modifier === 'displace' && <>
            <Slider label="Amplitude" value={node.parameters.amplitude ?? 0.05} onChange={v => updateNode(node.id, n => { if (n.type === 'modifier') n.parameters.amplitude = v; })} min={0} max={0.3} />
            <Slider label="Frequency" value={node.parameters.frequency ?? 2} onChange={v => updateNode(node.id, n => { if (n.type === 'modifier') n.parameters.frequency = v; })} min={0.5} max={6} />
          </>}
          {node.modifier === 'repeat' && <div style={{ fontSize: 12 }}>Period: {(node.parameters.period ?? [2,2,2,2]).join(', ')}</div>}
          {node.modifier === 'mirror' && <div style={{ fontSize: 12 }}>Mirror plane: {node.parameters.plane ?? 'W'}</div>}
        </Section>
      )}

      <Section title="Material">
        <select value={node.materialId ?? ''} onChange={e => updateNode(node.id, n => { n.materialId = e.target.value || undefined; })}
          style={{ width: '100%', background: '#1a1f2b', color: '#e6e9ef', border: '1px solid #333a4d', borderRadius: 4, padding: 4 }}>
          <option value="">(none)</option>
          {materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        {node.materialId && <MaterialEditor materialId={node.materialId} />}
      </Section>

      <div style={{ padding: 8 }}>
        <button onClick={pushHistory} style={btn}>Commit (history)</button>
      </div>
    </div>
  );
}

function PrimitiveParams({ node }: { node: Extract<SDFNode, { type: 'primitive' }> }) {
  const { updateNode } = useEditor();
  const p = node.parameters;
  const set = (patch: Partial<typeof p>) => updateNode(node.id, n => { if (n.type === 'primitive') Object.assign(n.parameters, patch); });
  return (
    <Section title={`Primitive: ${node.primitive}`}>
      {node.primitive === 'sphere4' && <Slider label="Radius" value={p.radius ?? 1} onChange={v => set({ radius: v })} min={0.1} max={3} />}
      {node.primitive === 'box4' && <HalfSize value={p.halfSize ?? [1,1,1,1]} onChange={v => set({ halfSize: v })} />}
      {node.primitive === 'roundedBox4' && <>
        <HalfSize value={p.halfSize ?? [1,1,1,1]} onChange={v => set({ halfSize: v })} />
        <Slider label="Round radius" value={p.roundRadius ?? 0.15} onChange={v => set({ roundRadius: v })} min={0} max={0.9} />
      </>}
      {node.primitive === 'capsule4' && <Slider label="Radius" value={p.radius ?? 0.4} onChange={v => set({ radius: v })} min={0.05} max={1.5} />}
      {node.primitive === 'spherinder' && <>
        <Slider label="Radius" value={p.spherinderRadius ?? 1} onChange={v => set({ spherinderRadius: v })} min={0.1} max={3} />
        <Slider label="Half height" value={p.halfHeight ?? 1} onChange={v => set({ halfHeight: v })} min={0.1} max={3} />
      </>}
      {node.primitive === 'duocylinder' && <>
        <Slider label="Radius XY" value={p.radiusXY ?? 1} onChange={v => set({ radiusXY: v })} min={0.1} max={3} />
        <Slider label="Radius ZW" value={p.radiusZW ?? 1} onChange={v => set({ radiusZW: v })} min={0.1} max={3} />
      </>}
      {node.primitive === 'circleTube4' && <>
        <Slider label="Major R" value={p.majorRadius ?? 1.2} onChange={v => set({ majorRadius: v })} min={0.2} max={3} />
        <Slider label="Minor R" value={p.minorRadius ?? 0.4} onChange={v => set({ minorRadius: v })} min={0.05} max={1.5} />
      </>}
      {node.primitive === 'cliffordTorusTube' && <>
        <Slider label="Thickness" value={p.thickness ?? 0.4} onChange={v => set({ thickness: v })} min={0.05} max={1.5} />
      </>}
      {node.primitive === 'cell16' && <Slider label="Radius" value={p.radius ?? 1.5} onChange={v => set({ radius: v })} min={0.2} max={4} />}
      {node.primitive === 'ellipsoid4' && <div style={{ fontSize: 12 }}>Radii: {(p.radii4 ?? [1.4,1,1,1]).join(', ')}</div>}
      {node.primitive === 'plane4' && <Slider label="Offset" value={p.offset ?? 0} onChange={v => set({ offset: v })} min={-3} max={3} />}
    </Section>
  );
}
function HalfSize({ value, onChange }: { value: [number,number,number,number]; onChange: (v: [number,number,number,number]) => void }) {
  return (
    <div>
      {(['X','Y','Z','W'] as const).map((l, i) => (
        <Slider key={l} label={`Half ${l}`} value={value[i]} onChange={v => { const a = [...value] as [number,number,number,number]; a[i] = v; onChange(a); }} min={0.1} max={3} />
      ))}
    </div>
  );
}
function MaterialEditor({ materialId }: { materialId: string }) {
  const { materials, updateMaterial } = useEditor();
  const m = materials.find(x => x.id === materialId);
  if (!m) return null;
  const setColor = (i: number, v: number) => updateMaterial(materialId, mm => { const a = [...mm.color] as [number,number,number]; a[i] = v; mm.color = a; });
  return (
    <div style={{ marginTop: 6 }}>
      {(['R','G','B'] as const).map((l, i) => <Slider key={l} label={l} value={m.color[i]} onChange={v => setColor(i, v)} min={0} max={1} />)}
      <Slider label="Roughness" value={m.roughness} onChange={v => updateMaterial(materialId, mm => { mm.roughness = v; })} min={0} max={1} />
      <Slider label="Metallic" value={m.metallic} onChange={v => updateMaterial(materialId, mm => { mm.metallic = v; })} min={0} max={1} />
      <Slider label="Emission" value={m.emissionStrength} onChange={v => updateMaterial(materialId, mm => { mm.emissionStrength = v; })} min={0} max={2} />
      <label style={{ fontSize: 12, display: 'flex', gap: 6, alignItems: 'center' }}>
        Texture
        <select value={m.texture?.kind ?? 'none'} onChange={e => updateMaterial(materialId, mm => { mm.texture = { kind: e.target.value as any, frequency: mm.texture?.frequency ?? 2 }; })}
          style={{ background: '#1a1f2b', color: '#e6e9ef', border: '1px solid #333a4d', borderRadius: 4 }}>
          <option value="none">None</option><option value="checker">Checker 4D</option><option value="grid">Hypergrid</option><option value="bands">W bands</option>
        </select>
      </label>
    </div>
  );
}
const btn: React.CSSProperties = { background: '#2a3247', color: '#e6e9ef', border: '1px solid #3a435c', borderRadius: 4, padding: '4px 10px', cursor: 'pointer', fontSize: 12 };
const btnSmall: React.CSSProperties = { ...btn, padding: '2px 6px', fontSize: 11 };
