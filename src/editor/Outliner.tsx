import { useState } from 'react';
import { useEditor } from '../app/EditorState';
import { SDFNode } from '../scene/SceneNode';

function Tree({ nodes, depth }: { nodes: SDFNode[]; depth: number }) {
  const { selectedId, select, updateNode, deleteSelected, duplicateSelected } = useEditor();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  return (
    <div>
      {nodes.map(n => (
        <div key={n.id}>
          <div onClick={() => select(n.id)}
            style={{ padding: '3px 6px', paddingLeft: 6 + depth * 14, cursor: 'pointer', fontSize: 12,
              background: selectedId === n.id ? '#2a3247' : 'transparent', color: n.enabled ? '#e6e9ef' : '#666',
              display: 'flex', alignItems: 'center', gap: 4 }}>
            {(n.type === 'boolean' || n.type === 'modifier') && (
              <span onClick={e => { e.stopPropagation(); setOpen(o => ({ ...o, [n.id]: !o[n.id] })); }} style={{ width: 14 }}>{open[n.id] === false ? '▸' : '▾'}</span>
            )}
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {n.type === 'primitive' ? `◆ ${n.name}` : n.type === 'boolean' ? `⊕ ${n.name} (${n.operation})` : `ƒ ${n.name} (${n.modifier})`}
            </span>
            <span onClick={e => { e.stopPropagation(); updateNode(n.id, x => { x.enabled = !x.enabled; }); }} title="Enable/disable" style={{ opacity: 0.7 }}>{n.enabled ? '●' : '○'}</span>
            <span onClick={e => { e.stopPropagation(); updateNode(n.id, x => { x.visible = !x.visible; }); }} title="Visible" style={{ opacity: 0.7 }}>{n.visible ? '👁' : '—'}</span>
          </div>
          {n.type === 'boolean' && open[n.id] !== false && <Tree nodes={n.children} depth={depth+1} />}
          {n.type === 'modifier' && open[n.id] !== false && <Tree nodes={[n.child]} depth={depth+1} />}
        </div>
      ))}
      <div style={{ display: 'flex', gap: 4, padding: '4px 6px', paddingLeft: 6 + depth * 14 }}>
        <button onClick={duplicateSelected} style={mini}>Duplicate</button>
        <button onClick={deleteSelected} style={mini}>Delete</button>
      </div>
    </div>
  );
}
const mini: React.CSSProperties = { background: '#232a3b', color: '#c8d0dc', border: '1px solid #333a4d', borderRadius: 3, padding: '2px 6px', fontSize: 11, cursor: 'pointer' };

export default function Outliner() {
  const { roots, sceneName } = useEditor();
  return (
    <div style={{ overflowY: 'auto', height: '100%' }}>
      <div style={{ padding: '8px 10px', fontSize: 12, fontWeight: 700, color: '#e6e9ef' }}>Scene: {sceneName}</div>
      <Tree nodes={roots} depth={0} />
    </div>
  );
}
