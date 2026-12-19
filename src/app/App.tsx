import { useEffect, useRef, useState } from 'react';
import Viewport from '../editor/Viewport';
import Inspector from '../editor/Inspector';
import Outliner from '../editor/Outliner';
import PrimitiveLibrary from '../editor/PrimitiveLibrary';
import SliceNavigator from '../editor/SliceNavigator';
import { useEditor } from './EditorState';
import { getExamples } from '../examples/scenes';
import { downloadText } from '../io/SceneSerializer';
import { extractSliceMesh, exportSTL, downloadBuffer } from '../io/MeshExtractor';

export default function App() {
  const s = useEditor();
  const file = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'scene' | 'create'>('scene');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.matches('input, textarea, select')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? useEditor.getState().redo() : useEditor.getState().undo(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') useEditor.getState().deleteSelected();
      else if (e.key === ' ' ) { e.preventDefault(); const st = useEditor.getState(); st.setWPlaying(!st.wPlaying); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, []);
  const exportMesh = () => {
    setBusy(true);
    setTimeout(() => { try { const st = useEditor.getState(); const geometry = extractSliceMesh(st.roots, st.slice, 48, 3); downloadBuffer('hyperform-slice.stl', exportSTL(geometry), 'model/stl'); geometry.dispose(); } catch (e) { s.setStatus(`Export failed: ${String(e)}`); } finally { setBusy(false); } }, 10);
  };
  return <div className="app">
    <header><div className="brand"><span>✳</span> HYPERFORM <small>4D STUDIO</small></div>
      <button onClick={s.newScene}>New</button><button onClick={() => file.current?.click()}>Open</button>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) f.text().then(s.loadSceneJSON); e.currentTarget.value = ''; }} />
      <button onClick={() => downloadText('hyperform-scene.json', s.saveSceneJSON())}>Save JSON</button>
      <button onClick={exportMesh} disabled={busy}>{busy ? 'Extracting…' : 'Export STL'}</button>
      <button onClick={s.undo} title="Undo">↶</button><button onClick={s.redo} title="Redo">↷</button>
      <select aria-label="Example scene" value="" onChange={e => s.loadExample(e.target.value)}><option value="">Examples…</option>{getExamples().map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
      <div className="spacer"/><span className="header-note">A workspace for four-dimensional forms</span>
    </header>
    <main><aside className="left"><div className="tabs"><button className={tab === 'scene' ? 'active' : ''} onClick={() => setTab('scene')}>Hierarchy</button><button className={tab === 'create' ? 'active' : ''} onClick={() => setTab('create')}>+ Create</button></div><div className="panel-content">{tab === 'scene' ? <Outliner /> : <PrimitiveLibrary />}</div></aside>
      <section className="center"><div className="view-toolbar"><span className="dot"/> <strong>Slice viewport</strong><span className="subtle"> / {s.sceneName}</span><div className="spacer"/>
        <select aria-label="Viewport layout" value={s.renderSettings.viewMode} onChange={e => s.setRenderSettings({ viewMode: e.target.value as 'single'|'quad'|'contact' })}><option value="single">Single slice</option><option value="quad">Orthogonal slices</option><option value="contact">Contact sheet</option></select>
        <select aria-label="Debug visualization" value={s.renderSettings.debugMode} onChange={e => s.setRenderSettings({ debugMode: Number(e.target.value) })}><option value={0}>Shaded</option><option value={1}>Normals</option><option value={2}>Steps</option><option value={3}>Field</option></select>
        <label title="See-through procedural surface wires; not extracted triangle edges"><input type="checkbox" checked={s.renderSettings.wireframe} onChange={e => s.setRenderSettings({ wireframe: e.target.checked })}/> Wireframe</label>
        <label><input type="checkbox" checked={s.renderSettings.ghostEnabled} onChange={e => s.setRenderSettings({ ghostEnabled: e.target.checked })}/> Ghosts</label>
      </div><div className="viewport"><Viewport /><div className="viewport-label">XYZ / W {s.slice.offset.toFixed(2)}</div></div></section>
      <aside className="right"><div className="panel-title">Inspector <span>OBJECT PROPERTIES</span></div><div className="panel-content"><Inspector /></div></aside>
    </main>
    <SliceNavigator />
    <footer><span><i/> {s.statusMessage}</span><span>Orbit: drag · Zoom: scroll · Shift + scroll: slice</span><span>Hyperform / WebGL2</span></footer>
  </div>;
}
