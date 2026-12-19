import { describe, expect, it } from 'vitest';
import { useEditor } from '../../src/app/EditorState';
import { deserializeScene } from '../../src/io/SceneSerializer';
import { defaultRenderSettings } from '../../src/scene/Scene4';

describe('wireframe preview setting', () => {
  it('defaults to the shaded view for new and older scenes', () => {
    expect(defaultRenderSettings().wireframe).toBe(false);
    expect(deserializeScene('{"renderSettings":{}}').renderSettings.wireframe).toBe(false);
  });

  it('persists through scene save and load', () => {
    const editor = useEditor.getState();
    editor.newScene();
    useEditor.getState().setRenderSettings({ wireframe: true });
    const json = useEditor.getState().saveSceneJSON();
    useEditor.getState().setRenderSettings({ wireframe: false });
    useEditor.getState().loadSceneJSON(json);
    expect(useEditor.getState().renderSettings.wireframe).toBe(true);
  });
});
