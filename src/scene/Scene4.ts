import { SDFNode, Material4 } from './SceneNode';
import { Slice4 } from '../math4/Slice4';

export interface CameraDocument {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  orthographic: boolean;
}
export interface LightDocument { position: [number, number, number]; color: [number, number, number]; intensity: number; }
export interface RenderSettings {
  maxSteps: number; shadowSteps: number; aoSamples: number;
  renderScale: number; stepSafety: number; epsilon: number;
  debugMode: number; ghostEnabled: boolean; ghostDelta: number;
  wireframe: boolean;
  showGrid: boolean; showAxes: boolean; background: [number, number, number];
  viewMode: 'single' | 'quad' | 'contact';
}
export interface SliceBookmark { id: string; name: string; slice: ReturnType<Slice4['toJSON']>; }
export interface Scene4Document {
  version: string;
  id: string;
  name: string;
  roots: SDFNode[];
  materials: Material4[];
  slice: ReturnType<Slice4['toJSON']>;
  camera: CameraDocument;
  lights: LightDocument[];
  renderSettings: RenderSettings;
  bookmarks: SliceBookmark[];
  animation?: unknown;
  physics?: unknown;
}
export function defaultRenderSettings(): RenderSettings {
  return { maxSteps: 160, shadowSteps: 40, aoSamples: 5, renderScale: 1, stepSafety: 0.9, epsilon: 0.001, debugMode: 0, ghostEnabled: false, ghostDelta: 0.4, wireframe: false, showGrid: true, showAxes: true, background: [0.07, 0.08, 0.11], viewMode: 'single' };
}
export function defaultCamera(): CameraDocument {
  return { position: [4, 3, 6], target: [0, 0, 0], fov: 45, orthographic: false };
}
