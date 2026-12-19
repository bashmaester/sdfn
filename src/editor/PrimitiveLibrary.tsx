import { useEditor } from '../app/EditorState';
import { PrimitiveKind } from '../sdf/primitives/Primitives';
import { BooleanOp } from '../sdf/operations/Boolean';
import { ModifierKind } from '../sdf/modifiers/Modifiers';

const PRIMS: { kind: PrimitiveKind; label: string; icon: string }[] = [
  { kind: 'sphere4', label: 'Hypersphere', icon: '○' },
  { kind: 'box4', label: 'Hyperbox', icon: '□' },
  { kind: 'roundedBox4', label: 'Rounded Box', icon: '▢' },
  { kind: 'capsule4', label: 'Hypercapsule', icon: '⬭' },
  { kind: 'duocylinder', label: 'Duocylinder', icon: '◎' },
  { kind: 'spherinder', label: 'Spherinder', icon: '⬮' },
  { kind: 'circleTube4', label: 'Circle Tube', icon: '◯' },
  { kind: 'cliffordTorusTube', label: 'Clifford Torus', icon: '◇' },
  { kind: 'cell16', label: '16-Cell', icon: '✦' },
  { kind: 'ellipsoid4', label: 'Ellipsoid', icon: '⬯' },
  { kind: 'plane4', label: 'Hyperplane', icon: '▭' },
];
const BOOLS: BooleanOp[] = ['union', 'difference', 'intersection', 'smoothUnion', 'smoothDifference', 'smoothIntersection', 'xor'];
const MODS: ModifierKind[] = ['twist', 'bend', 'repeat', 'mirror', 'shell', 'offset', 'displace'];

export default function PrimitiveLibrary() {
  const { addPrimitive, addBoolean, addModifier } = useEditor();
  return (
    <div style={{ padding: 8, overflowY: 'auto', height: '100%' }}>
      <div style={head}>Primitives</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
        {PRIMS.map(p => (
          <button key={p.kind} onClick={() => addPrimitive(p.kind)} style={btn} title={p.kind}>
            <span style={{ marginRight: 4 }}>{p.icon}</span>{p.label}
          </button>
        ))}
      </div>
      <div style={head}>Boolean (wraps selection)</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {BOOLS.map(b => <button key={b} onClick={() => addBoolean(b)} style={btn}>{b}</button>)}
      </div>
      <div style={head}>Modifiers (wraps selection)</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {MODS.map(m => <button key={m} onClick={() => addModifier(m)} style={btn}>{m}</button>)}
      </div>
    </div>
  );
}
const head: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: '#7c8aa0', textTransform: 'uppercase', letterSpacing: 0.6, margin: '10px 0 4px' };
const btn: React.CSSProperties = { background: '#232a3b', color: '#e6e9ef', border: '1px solid #333a4d', borderRadius: 4, padding: '5px 6px', fontSize: 11, cursor: 'pointer', textAlign: 'left' };
