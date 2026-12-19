import * as THREE from 'three';
import { Slice4 } from '../math4/Slice4';
import { CompiledScene, MAX_NODES, MAX_MATERIALS } from '../sdf/compiler/SceneCompiler';
import { RenderSettings } from '../scene/Scene4';
import sdf4glsl from './shaders/sdf4.glsl?raw';
import raymarchFrag from './shaders/raymarch.frag?raw';

const VERT = `layout(location=0) in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class SDF4Renderer {
  private renderer: THREE.WebGLRenderer;
  private material: THREE.RawShaderMaterial | null = null;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private mesh: THREE.Mesh;
  private compiled: CompiledScene | null = null;
  private compiledKey = '';
  private dataTextures: Record<string, THREE.DataTexture> = {};

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1,-1,0, 3,-1,0, -1,3,0]), 3));
    this.mesh = new THREE.Mesh(geo);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  private makeDataTexture(data: Float32Array | Int32Array, w: number, h: number, type: THREE.DataTexture['type']): THREE.DataTexture {
    const tex = new THREE.DataTexture(data as any, w, h, THREE.RGBAFormat, type);
    tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }

  private buildMaterial(compiled: CompiledScene) {
    const frag = raymarchFrag
      .replace('// __SCENE_FIELD__', compiled.glslField)
      .replace('// __SCENE_MATERIAL__', compiled.glslMaterial);
    const fullFrag = 'precision highp float;\n' + sdf4glsl + '\n' + frag.replace('#version 300 es', '');
    const uniforms: Record<string, THREE.IUniform> = {
      uResolution: { value: new THREE.Vector2(1, 1) },
      uViewportOrigin: { value: new THREE.Vector2() },
      uInverseProjection: { value: new THREE.Matrix4() },
      uCameraWorld: { value: new THREE.Matrix4() },
      uProjectionMatrix: { value: new THREE.Matrix4() },
      uViewMatrix: { value: new THREE.Matrix4() },
      uCameraPos: { value: new THREE.Vector3() },
      uFovTan: { value: 0.5 },
      uOrtho: { value: 0 },
      uSliceAnchor: { value: new THREE.Vector4() },
      uSliceFrame: { value: new THREE.Matrix4() },
      uBoundsMin: { value: new THREE.Vector4() },
      uBoundsMax: { value: new THREE.Vector4() },
      uMaxSteps: { value: 160 }, uShadowSteps: { value: 40 }, uAoSamples: { value: 5 },
      uStepSafety: { value: 0.9 }, uEpsilon: { value: 0.001 }, uDebugMode: { value: 0 },
      uGhostEnabled: { value: 0 }, uGhostDelta: { value: 0.4 },
      uWireframe: { value: 0 },
      uLightPos: { value: new THREE.Vector3(4, 6, 3) },
      uLightColor: { value: new THREE.Vector3(1, 1, 1) },
      uLightIntensity: { value: 1.2 },
      uBackground: { value: new THREE.Vector3(0.07, 0.08, 0.11) },
      uTime: { value: 0 },
      uNodePos: { value: Array.from({ length: MAX_NODES }, () => new THREE.Vector4()) },
      uNodeRotInv: { value: Array.from({ length: MAX_NODES }, () => new THREE.Matrix4()) },
      uNodePivot: { value: Array.from({ length: MAX_NODES }, () => new THREE.Vector4()) },
      uNodeMinScale: { value: new Float32Array(MAX_NODES).fill(1) },
      uPrimA: { value: Array.from({ length: MAX_NODES }, () => new THREE.Vector4()) },
      uPrimB: { value: Array.from({ length: MAX_NODES }, () => new THREE.Vector4()) },
      uPrimC: { value: Array.from({ length: MAX_NODES }, () => new THREE.Vector4()) },
      uMatColor: { value: Array.from({ length: MAX_MATERIALS }, () => new THREE.Vector3()) },
      uMatRough: { value: new Float32Array(MAX_MATERIALS).fill(0.5) },
      uMatMetal: { value: new Float32Array(MAX_MATERIALS) },
      uMatEmission: { value: Array.from({ length: MAX_MATERIALS }, () => new THREE.Vector3()) },
      uMatEmissionStrength: { value: new Float32Array(MAX_MATERIALS) },
      uMatTexKind: { value: new Float32Array(MAX_MATERIALS) },
      uMatTexFreq: { value: new Float32Array(MAX_MATERIALS).fill(2) },
    };
    this.material = new THREE.RawShaderMaterial({ vertexShader: VERT, fragmentShader: fullFrag, glslVersion: THREE.GLSL3, uniforms, depthTest: true, depthWrite: true });
    this.mesh.material = this.material;
    this.updateUniformArrays(compiled);
  }

  private updateUniformArrays(compiled: CompiledScene) {
    if (!this.material) return;
    const u = this.material.uniforms;
    const setVec4Array = (name: string, data: Float32Array) => {
      const arr = u[name].value as THREE.Vector4[];
      for (let i = 0; i < MAX_NODES; i++) arr[i].set(data[i*4], data[i*4+1], data[i*4+2], data[i*4+3]);
    };
    setVec4Array('uNodePos', compiled.nodePos);
    setVec4Array('uNodePivot', compiled.nodePivot);
    setVec4Array('uPrimA', compiled.primA);
    setVec4Array('uPrimB', compiled.primB);
    setVec4Array('uPrimC', compiled.primC);
    const mats = u['uNodeRotInv'].value as THREE.Matrix4[];
    for (let i = 0; i < MAX_NODES; i++) mats[i].fromArray(compiled.nodeRotInv, i*16);
    (u['uNodeMinScale'].value as Float32Array).set(compiled.nodeMinScale);
    const mc = u['uMatColor'].value as THREE.Vector3[];
    for (let i = 0; i < MAX_MATERIALS; i++) mc[i].set(compiled.matColor[i*3], compiled.matColor[i*3+1], compiled.matColor[i*3+2]);
    (u['uMatRough'].value as Float32Array).set(compiled.matRough);
    (u['uMatMetal'].value as Float32Array).set(compiled.matMetal);
    const me = u['uMatEmission'].value as THREE.Vector3[];
    for (let i = 0; i < MAX_MATERIALS; i++) me[i].set(compiled.matEmission[i*3], compiled.matEmission[i*3+1], compiled.matEmission[i*3+2]);
    (u['uMatEmissionStrength'].value as Float32Array).set(compiled.matEmissionStrength);
    (u['uMatTexKind'].value as Float32Array).set(compiled.matTexKind);
    (u['uMatTexFreq'].value as Float32Array).set(compiled.matTexFreq);
    u['uBoundsMin'].value.set(compiled.bounds.min.x, compiled.bounds.min.y, compiled.bounds.min.z, compiled.bounds.min.w);
    u['uBoundsMax'].value.set(compiled.bounds.max.x, compiled.bounds.max.y, compiled.bounds.max.z, compiled.bounds.max.w);
  }

  render(compiled: CompiledScene, camera: THREE.Camera, slice: Slice4, settings: RenderSettings, lightPos: THREE.Vector3, viewport?: { x: number; y: number; w: number; h: number }) {
    const key = compiled.glslField + compiled.glslMaterial;
    if (!this.material || this.compiledKey !== key) {
      this.material?.dispose();
      this.buildMaterial(compiled);
      this.compiledKey = key;
      this.compiled = compiled;
    } else {
      this.updateUniformArrays(compiled);
    }
    const u = this.material!.uniforms;
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const vp = viewport ?? { x: 0, y: 0, w: size.x, h: size.y };
    const pixelRatio = this.renderer.getPixelRatio();
    u['uResolution'].value.set(vp.w * pixelRatio, vp.h * pixelRatio);
    u['uViewportOrigin'].value.set(vp.x * pixelRatio, vp.y * pixelRatio);
    const persp = camera as THREE.PerspectiveCamera;
    const ortho = camera as THREE.OrthographicCamera;
    if ((camera as any).isPerspectiveCamera) {
      u['uInverseProjection'].value.copy(persp.projectionMatrixInverse);
      u['uOrtho'].value = 0;
    } else {
      u['uInverseProjection'].value.copy(ortho.projectionMatrixInverse);
      u['uOrtho'].value = 1;
    }
    camera.updateMatrixWorld();
    u['uCameraWorld'].value.copy(camera.matrixWorld);
    u['uProjectionMatrix'].value.copy(camera.projectionMatrix);
    u['uViewMatrix'].value.copy(camera.matrixWorldInverse);
    u['uCameraPos'].value.copy(camera.position);
    u['uSliceAnchor'].value.set(slice.anchor().x, slice.anchor().y, slice.anchor().z, slice.anchor().w);
    u['uSliceFrame'].value.fromArray(slice.frameMatrix().elements);
    u['uMaxSteps'].value = settings.maxSteps;
    u['uShadowSteps'].value = settings.shadowSteps;
    u['uAoSamples'].value = settings.aoSamples;
    u['uStepSafety'].value = settings.stepSafety;
    u['uEpsilon'].value = settings.epsilon;
    u['uDebugMode'].value = settings.debugMode;
    u['uGhostEnabled'].value = settings.ghostEnabled ? 1 : 0;
    u['uWireframe'].value = settings.wireframe ? 1 : 0;
    u['uGhostDelta'].value = settings.ghostDelta;
    u['uLightPos'].value.copy(lightPos);
    u['uBackground'].value.set(settings.background[0], settings.background[1], settings.background[2]);
    u['uTime'].value = performance.now() / 1000;

    const prevViewport = new THREE.Vector4();
    const prevScissor = new THREE.Vector4();
    this.renderer.getViewport(prevViewport);
    this.renderer.getScissor(prevScissor);
    const prevScissorTest = this.renderer.getScissorTest();
    this.renderer.setViewport(vp.x, vp.y, vp.w, vp.h);
    this.renderer.setScissor(vp.x, vp.y, vp.w, vp.h);
    this.renderer.setScissorTest(true);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setViewport(prevViewport.x, prevViewport.y, prevViewport.z, prevViewport.w);
    this.renderer.setScissor(prevScissor.x, prevScissor.y, prevScissor.z, prevScissor.w);
    this.renderer.setScissorTest(prevScissorTest);
  }

  dispose() {
    this.material?.dispose();
    this.mesh.geometry.dispose();
  }
}
