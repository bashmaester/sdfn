import { SDFNode, Material4 } from '../scene/SceneNode';
import { Transform4 } from '../math4/Transform4';
import { Slice4 } from '../math4/Slice4';
import { Scene4Document, defaultRenderSettings, defaultCamera } from '../scene/Scene4';

export const SCENE_VERSION = '1.0';

function serializeNode(n: SDFNode): any {
  const base = {
    id: n.id, name: n.name, enabled: n.enabled, visible: n.visible, locked: n.locked,
    transform: n.transform.toJSON(), materialId: n.materialId,
  };
  if (n.type === 'primitive') return { ...base, type: 'primitive', primitive: n.primitive, parameters: n.parameters };
  if (n.type === 'boolean') return { ...base, type: 'boolean', operation: n.operation, smoothing: n.smoothing, children: n.children.map(serializeNode) };
  return { ...base, type: 'modifier', modifier: n.modifier, parameters: n.parameters, child: serializeNode(n.child) };
}
function deserializeNode(j: any): SDFNode {
  const transform = Transform4.fromJSON(j.transform ?? Transform4.identity().toJSON());
  const base = { id: j.id, name: j.name ?? 'Node', enabled: j.enabled ?? true, visible: j.visible ?? true, locked: j.locked ?? false, transform, materialId: j.materialId };
  if (j.type === 'primitive') return { ...base, type: 'primitive', primitive: j.primitive, parameters: j.parameters ?? {} } as SDFNode;
  if (j.type === 'boolean') return { ...base, type: 'boolean', operation: j.operation ?? 'union', smoothing: j.smoothing ?? 0, children: (j.children ?? []).map(deserializeNode) } as SDFNode;
  return { ...base, type: 'modifier', modifier: j.modifier ?? 'twist', parameters: j.parameters ?? {}, child: deserializeNode(j.child) } as SDFNode;
}

export function serializeScene(doc: Scene4Document): string {
  return JSON.stringify({
    version: SCENE_VERSION, id: doc.id, name: doc.name,
    roots: doc.roots.map(serializeNode), materials: doc.materials,
    slice: doc.slice, camera: doc.camera, lights: doc.lights,
    renderSettings: doc.renderSettings, bookmarks: doc.bookmarks,
    animation: doc.animation, physics: doc.physics,
  }, null, 2);
}
export function deserializeScene(json: string): Scene4Document {
  const j = JSON.parse(json);
  return {
    version: j.version ?? SCENE_VERSION, id: j.id ?? 'scene', name: j.name ?? 'Untitled',
    roots: (j.roots ?? []).map(deserializeNode),
    materials: (j.materials ?? []) as Material4[],
    slice: j.slice ?? Slice4.xyz().toJSON(),
    camera: j.camera ?? defaultCamera(),
    lights: j.lights ?? [{ position: [4,6,3], color: [1,1,1], intensity: 1.2 }],
    renderSettings: { ...defaultRenderSettings(), ...(j.renderSettings ?? {}) },
    bookmarks: j.bookmarks ?? [],
    animation: j.animation, physics: j.physics,
  };
}
export function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
