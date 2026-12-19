import { describe, it, expect } from 'vitest';
import { Vector4 } from '../../src/math4/Vector4';
import { createPrimitiveNode, defaultMaterial } from '../../src/scene/SceneNode';
import { evaluatePrimitive } from '../../src/sdf/primitives/Primitives';
import { compileScene, evaluateSceneCPU } from '../../src/sdf/compiler/SceneCompiler';
import { useEditor } from '../../src/app/EditorState';

describe('4D fields', () => {
  it.each([0,0.25,0.5,0.75,1])('sphere cross section at W=%s', w => {
    expect(evaluatePrimitive('sphere4', new Vector4(Math.sqrt(1-w*w), 0, 0, w), { radius: 1 })).toBeCloseTo(0, 6);
  });
  it('box is absent outside its W interval', () => {
    expect(evaluatePrimitive('box4', new Vector4(0,0,0,1.01), { halfSize: [1,1,1,1] })).toBeGreaterThan(0);
  });
  it('compiles materials for multiple roots and evaluates transformed primitives', () => {
    const a = createPrimitiveNode('sphere4'), b = createPrimitiveNode('sphere4');
    const mats = [defaultMaterial('a'), defaultMaterial('b')]; a.materialId = 'a'; b.materialId = 'b';
    b.transform.position = new Vector4(4,0,0,0);
    const scene = compileScene([a,b], mats);
    expect(scene.glslMaterial).toContain('mid = 1');
    expect(evaluateSceneCPU([a,b], new Vector4(4,0,0,0))).toBeCloseTo(-1);
  });
  it('retains editable transform types and supports undo and duplication', () => {
    useEditor.getState().newScene();
    const id = useEditor.getState().selectedId!;
    useEditor.getState().updateNode(id, n => { n.transform.position = new Vector4(2,0,0,0); });
    expect(useEditor.getState().roots[0].transform.position.x).toBe(2);
    useEditor.getState().undo();
    expect(useEditor.getState().roots[0].transform.position.x).toBe(0);
    useEditor.getState().select(id);
    useEditor.getState().duplicateSelected();
    expect(useEditor.getState().roots).toHaveLength(2);
    expect(useEditor.getState().roots[1].transform.position.x).toBeCloseTo(0.5);
  });
});
