import { create } from 'zustand';
import { SDFNode, Material4, defaultMaterial, makeId, findNode, findParent, walkNodes, createPrimitiveNode } from '../scene/SceneNode';
import { Slice4 } from '../math4/Slice4';
import { Vector4 } from '../math4/Vector4';
import { RenderSettings, defaultRenderSettings, defaultCamera, CameraDocument } from '../scene/Scene4';
import { getExamples } from '../examples/scenes';
import { serializeScene, deserializeScene } from '../io/SceneSerializer';
import { PrimitiveKind, defaultParams } from '../sdf/primitives/Primitives';
import { BooleanOp } from '../sdf/operations/Boolean';
import { ModifierKind, defaultModifierParams } from '../sdf/modifiers/Modifiers';
import { Transform4 } from '../math4/Transform4';

export type EditorMode = 'select' | 'transform' | 'slice' | 'navigate';
export type ViewMode = 'single' | 'quad' | 'contact';

interface EditorState {
  sceneName: string;
  roots: SDFNode[];
  materials: Material4[];
  slice: Slice4;
  camera: CameraDocument;
  renderSettings: RenderSettings;
  selectedId: string | null;
  mode: EditorMode;
  history: string[];
  historyIndex: number;
  wPlaying: boolean;
  wPlaySpeed: number;
  animTime: number;
  animPlaying: boolean;
  physicsEnabled: boolean;
  physicsPaused: boolean;
  statusMessage: string;
  // actions
  setRoots: (roots: SDFNode[]) => void;
  setSlice: (slice: Slice4) => void;
  setCamera: (camera: CameraDocument) => void;
  setRenderSettings: (s: Partial<RenderSettings>) => void;
  select: (id: string | null) => void;
  setMode: (m: EditorMode) => void;
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  addPrimitive: (kind: PrimitiveKind) => void;
  addBoolean: (op: BooleanOp) => void;
  addModifier: (kind: ModifierKind) => void;
  deleteSelected: () => void;
  duplicateSelected: () => void;
  updateNode: (id: string, updater: (n: SDFNode) => void) => void;
  addMaterial: () => Material4;
  updateMaterial: (id: string, updater: (m: Material4) => void) => void;
  loadExample: (id: string) => void;
  loadSceneJSON: (json: string) => void;
  saveSceneJSON: () => string;
  setWPlaying: (v: boolean) => void;
  setAnimPlaying: (v: boolean) => void;
  setAnimTime: (t: number) => void;
  setPhysicsEnabled: (v: boolean) => void;
  setPhysicsPaused: (v: boolean) => void;
  setStatus: (s: string) => void;
  newScene: () => void;
}

function snapshot(roots: SDFNode[], materials: Material4[], slice: Slice4, name: string): string {
  return serializeScene({
    version: '1.0', id: 'scene', name, roots, materials,
    slice: slice.toJSON(), camera: defaultCamera(), lights: [{ position: [4,6,3], color: [1,1,1], intensity: 1.2 }],
    renderSettings: defaultRenderSettings(), bookmarks: [],
  });
}

export const useEditor = create<EditorState>((set, get) => {
  const ex = getExamples()[1]; // Rotating tesseract default
  const initRoots = ex.roots;
  const initMats = ex.materials;
  const initSlice = ex.slice;
  return {
    sceneName: ex.name,
    roots: initRoots,
    materials: initMats,
    slice: initSlice,
    camera: defaultCamera(),
    renderSettings: defaultRenderSettings(),
    selectedId: initRoots[0]?.id ?? null,
    mode: 'select',
    history: [snapshot(initRoots, initMats, initSlice, ex.name)],
    historyIndex: 0,
    wPlaying: false, wPlaySpeed: 0.5,
    animTime: 0, animPlaying: false,
    physicsEnabled: false, physicsPaused: false,
    statusMessage: 'Ready',
    setRoots: (roots) => set({ roots }),
    setSlice: (slice) => set({ slice: slice.clone() }),
    setCamera: (camera) => set({ camera }),
    setRenderSettings: (s) => set({ renderSettings: { ...get().renderSettings, ...s } }),
    select: (id) => set({ selectedId: id }),
    setMode: (m) => set({ mode: m }),
    pushHistory: () => {
      const { roots, materials, slice, sceneName, history, historyIndex } = get();
      const snap = snapshot(roots, materials, slice, sceneName);
      const next = [...history.slice(0, historyIndex + 1), snap].slice(-50);
      set({ history: next, historyIndex: next.length - 1 });
    },
    undo: () => {
      const { history, historyIndex } = get();
      if (historyIndex <= 0) return;
      const doc = deserializeScene(history[historyIndex - 1]);
      set({ roots: doc.roots, materials: doc.materials, slice: Slice4.fromJSON(doc.slice), historyIndex: historyIndex - 1, selectedId: null });
    },
    redo: () => {
      const { history, historyIndex } = get();
      if (historyIndex >= history.length - 1) return;
      const doc = deserializeScene(history[historyIndex + 1]);
      set({ roots: doc.roots, materials: doc.materials, slice: Slice4.fromJSON(doc.slice), historyIndex: historyIndex + 1, selectedId: null });
    },
    addPrimitive: (kind) => {
      const node = createPrimitiveNode(kind);
      node.materialId = get().materials[0]?.id;
      set({ roots: [...get().roots, node], selectedId: node.id });
      get().pushHistory();
      set({ statusMessage: `Added ${kind}` });
    },
    addBoolean: (op) => {
      const sel = get().selectedId ? findNode(get().roots, get().selectedId!) : null;
      const a = sel ?? createPrimitiveNode('sphere4');
      if (!sel) a.materialId = get().materials[0]?.id;
      const b = createPrimitiveNode('box4');
      b.materialId = get().materials[0]?.id;
      b.transform.position = new Vector4(1.2, 0, 0, 0);
      const node: SDFNode = { id: makeId('bool'), name: op, type: 'boolean', operation: op, smoothing: 0.1, children: [a, b], enabled: true, visible: true, locked: false, transform: Transform4.identity() } as SDFNode;
      // If selection was a root, replace it; otherwise append.
      const roots = get().roots;
      const idx = roots.findIndex(r => r.id === a.id);
      const next = idx >= 0 ? roots.map((r, i) => i === idx ? node : r) : [...roots, node];
      set({ roots: next, selectedId: node.id });
      get().pushHistory();
    },
    addModifier: (kind) => {
      const sel = get().selectedId ? findNode(get().roots, get().selectedId!) : null;
      if (!sel) { set({ statusMessage: 'Select a node to wrap with a modifier' }); return; }
      const node: SDFNode = { id: makeId('mod'), name: kind, type: 'modifier', modifier: kind, parameters: defaultModifierParams(kind), child: sel, enabled: true, visible: true, locked: false, transform: Transform4.identity() } as SDFNode;
      const roots = get().roots;
      const replace = (list: SDFNode[]): SDFNode[] => list.map(n => {
        if (n.id === sel.id) return node;
        if (n.type === 'boolean') return { ...n, children: replace(n.children) } as SDFNode;
        if (n.type === 'modifier') return { ...n, child: replace([n.child])[0] } as SDFNode;
        return n;
      });
      set({ roots: replace(roots), selectedId: node.id });
      get().pushHistory();
    },
    deleteSelected: () => {
      const id = get().selectedId;
      if (!id) return;
      const remove = (list: SDFNode[]): SDFNode[] => list.filter(n => n.id !== id).map(n => {
        if (n.type === 'boolean') return { ...n, children: remove(n.children) } as SDFNode;
        if (n.type === 'modifier') return n;
        return n;
      });
      // Also handle modifier child deletion.
      const removeDeep = (list: SDFNode[]): SDFNode[] => {
        const out: SDFNode[] = [];
        for (const n of list) {
          if (n.id === id) continue;
          if (n.type === 'boolean') out.push({ ...n, children: removeDeep(n.children) } as SDFNode);
          else if (n.type === 'modifier') {
            if (n.child.id === id) continue;
            out.push({ ...n, child: removeDeep([n.child])[0] ?? n.child } as SDFNode);
          } else out.push(n);
        }
        return out;
      };
      void remove;
      set({ roots: removeDeep(get().roots), selectedId: null });
      get().pushHistory();
    },
    duplicateSelected: () => {
      const id = get().selectedId;
      if (!id) return;
      const node = findNode(get().roots, id);
      if (!node) return;
      const clone = serializeScene({
        version: '1.0', id: 'x', name: 'x', roots: [node], materials: [], slice: Slice4.xyz().toJSON(),
        camera: defaultCamera(), lights: [], renderSettings: defaultRenderSettings(), bookmarks: [],
      });
      const dup = deserializeScene(clone).roots[0];
      const reid = (n: SDFNode) => { n.id = makeId('dup'); if (n.type === 'boolean') n.children.forEach(reid); if (n.type === 'modifier') reid(n.child); };
      reid(dup);
      dup.transform.position = dup.transform.position.add(new Vector4(0.5, 0, 0, 0));
      set({ roots: [...get().roots, dup], selectedId: dup.id });
      get().pushHistory();
    },
    updateNode: (id, updater) => {
      const mutate = (list: SDFNode[]): SDFNode[] => list.map(n => {
        if (n.id === id) { const c = { ...n, transform: n.transform.clone(), ...(n.type === 'primitive' || n.type === 'modifier' ? { parameters: { ...n.parameters } } : {}) } as SDFNode; updater(c); return c; }
        if (n.type === 'boolean') return { ...n, children: mutate(n.children) } as SDFNode;
        if (n.type === 'modifier') return { ...n, child: mutate([n.child])[0] } as SDFNode;
        return n;
      });
      set({ roots: mutate(get().roots) });
      get().pushHistory();
    },
    addMaterial: () => {
      const m = defaultMaterial(makeId('mat'), `Material ${get().materials.length + 1}`);
      m.color = [Math.random()*0.7+0.2, Math.random()*0.7+0.2, Math.random()*0.7+0.2];
      set({ materials: [...get().materials, m] });
      return m;
    },
    updateMaterial: (id, updater) => {
      set({ materials: get().materials.map(m => { if (m.id !== id) return m; const c = { ...m }; updater(c); return c; }) });
      get().pushHistory();
    },
    loadExample: (id) => {
      const ex2 = getExamples().find(e => e.id === id);
      if (!ex2) return;
      set({ roots: ex2.roots, materials: ex2.materials, slice: ex2.slice, sceneName: ex2.name, selectedId: ex2.roots[0]?.id ?? null });
      get().pushHistory();
      set({ statusMessage: `Loaded example: ${ex2.name}` });
    },
    loadSceneJSON: (json) => {
      try {
        const doc = deserializeScene(json);
        set({ roots: doc.roots, materials: doc.materials, slice: Slice4.fromJSON(doc.slice), sceneName: doc.name, renderSettings: doc.renderSettings, selectedId: doc.roots[0]?.id ?? null });
        get().pushHistory();
        set({ statusMessage: `Loaded scene: ${doc.name}` });
      } catch (e) { set({ statusMessage: `Load failed: ${(e as Error).message}` }); }
    },
    saveSceneJSON: () => serializeScene({
      version: '1.0', id: 'scene', name: get().sceneName, roots: get().roots, materials: get().materials,
      slice: get().slice.toJSON(), camera: get().camera, lights: [{ position: [4,6,3], color: [1,1,1], intensity: 1.2 }],
      renderSettings: get().renderSettings, bookmarks: [],
    }),
    setWPlaying: (v) => set({ wPlaying: v }),
    setAnimPlaying: (v) => set({ animPlaying: v }),
    setAnimTime: (t) => set({ animTime: t }),
    setPhysicsEnabled: (v) => set({ physicsEnabled: v }),
    setPhysicsPaused: (v) => set({ physicsPaused: v }),
    setStatus: (s) => set({ statusMessage: s }),
    newScene: () => {
      const m = defaultMaterial('mat-1', 'Material');
      const node = createPrimitiveNode('sphere4');
      node.materialId = m.id;
      set({ roots: [node], materials: [m], slice: Slice4.xyz(0), sceneName: 'Untitled', selectedId: node.id });
      get().pushHistory();
    },
  };
});
