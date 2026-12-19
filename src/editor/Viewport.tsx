import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { useEditor } from '../app/EditorState';
import { SDF4Renderer } from '../renderer/SDF4Renderer';
import { compileScene, evaluateSceneCPU } from '../sdf/compiler/SceneCompiler';
import { Slice4 } from '../math4/Slice4';
import { Vector4 } from '../math4/Vector4';
import { findNode } from '../scene/SceneNode';
import { NavigationGate } from './NavigationGate';

export default function Viewport() {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sdfRef = useRef<SDF4Renderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const dummyRef = useRef<THREE.Object3D | null>(null);
  const wHandleRef = useRef<THREE.Mesh | null>(null);
  const slicePlaneRef = useRef<THREE.Mesh | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(performance.now());

  useEffect(() => {
    const mount = mountRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;
    sdfRef.current = new SDF4Renderer(renderer);

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    const camera = new THREE.PerspectiveCamera(45, mount.clientWidth / mount.clientHeight, 0.01, 200);
    camera.position.set(4, 3, 6);
    cameraRef.current = camera;
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    const grid = new THREE.GridHelper(10, 20, 0x445566, 0x223344);
    grid.name = 'grid';
    scene.add(grid);
    const axes = new THREE.AxesHelper(2);
    axes.name = 'axes';
    scene.add(axes);

    const dummy = new THREE.Object3D();
    dummyRef.current = dummy;
    scene.add(dummy);
    const tc = new TransformControls(camera, renderer.domElement);
    tc.attach(dummy);
    tc.setMode('translate');
    scene.add(tc.getHelper());
    transformRef.current = tc;

    // Violet W handle.
    const wHandle = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xaa44ff, depthTest: false, transparent: true, opacity: 0.9 }));
    wHandle.renderOrder = 999;
    wHandle.name = 'wHandle';
    scene.add(wHandle);
    wHandleRef.current = wHandle;

    // Slice plane indicator.
    const slicePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 4),
      new THREE.MeshBasicMaterial({ color: 0x66aaff, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
    slicePlane.name = 'slicePlane';
    scene.add(slicePlane);
    slicePlaneRef.current = slicePlane;

    const onResize = () => {
      const w = mount.clientWidth, h = mount.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);

    // Decide who owns a primary-button gesture before OrbitControls sees it.
    // TransformControls performs its own hit test on pointerdown, so explicitly
    // refresh its hover state here (also works for a first touch without hover).
    const navigation = new NavigationGate(controls);
    let downX = 0, downY = 0;
    let downPointer: number | null = null;
    let cancelWDrag: (() => void) | null = null;
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || downPointer !== null) return;
      downPointer = e.pointerId;
      downX = e.clientX; downY = e.clientY;
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      const st = useEditor.getState();
      camera.updateMatrixWorld();
      scene.updateMatrixWorld(true);
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);

      // W handle gets its own drag; do not start either Three.js controller.
      if (wHandle.visible && raycaster.intersectObject(wHandle).length > 0) {
        navigation.begin(e.pointerId, e.button, 'wHandle');
        e.stopImmediatePropagation();
        const startY = e.clientY, startOffset = st.slice.offset;
        const onMove = (ev: PointerEvent) => {
          if (ev.pointerId !== e.pointerId) return;
          const next = st.slice.clone();
          next.offset = startOffset + (startY - ev.clientY) * 0.01;
          useEditor.getState().setSlice(next);
        };
        const finish = (ev: PointerEvent) => {
          if (ev.pointerId !== e.pointerId) return;
          cancelWDrag?.();
          if (ev.type !== 'pointercancel') useEditor.getState().pushHistory();
        };
        cancelWDrag = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', finish);
          window.removeEventListener('pointercancel', finish);
          navigation.end(e.pointerId);
          downPointer = null;
          cancelWDrag = null;
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
        return;
      }

      if (st.selectedId && tc.enabled) {
        // Three's typings incorrectly require a DOM PointerEvent here; the
        // implementation expects normalized coordinates and button.
        tc.pointerHover({ x: ndc.x, y: ndc.y, button: e.button } as unknown as PointerEvent);
        if (tc.axis !== null) {
          navigation.begin(e.pointerId, e.button, 'gizmo');
          return;
        }
      }

      // A surface click is for selecting, not orbiting. Test in slice space.
      const slice = st.slice;
      const ro3 = raycaster.ray.origin, rd3 = raycaster.ray.direction;
      const ro4 = slice.embed(ro3.x, ro3.y, ro3.z);
      const rd4 = slice.basisX.scale(rd3.x).addScaled(slice.basisY, rd3.y).addScaled(slice.basisZ, rd3.z);
      let t = 0.01;
      for (let i = 0; i < 200 && t <= 60; i++) {
        const d = evaluateSceneCPU(st.roots, ro4.addScaled(rd4, t));
        if (Math.abs(d) < 0.005) { navigation.begin(e.pointerId, e.button, 'object'); break; }
        t += Math.max(Math.abs(d) * 0.9, 0.005);
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== downPointer) return;
      const target = navigation.target(e.pointerId);
      navigation.end(e.pointerId);
      downPointer = null;
      // Releasing a gizmo must never select or deselect what is behind it.
      if (target === 'gizmo' || target === 'wHandle') return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      const st = useEditor.getState();
      const slice = st.slice;
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);
      // CPU raymarch pick.
      const ro3 = raycaster.ray.origin, rd3 = raycaster.ray.direction;
      const ro4 = slice.embed(ro3.x, ro3.y, ro3.z);
      const rd4 = slice.basisX.clone().scale(rd3.x).addScaled(slice.basisY, rd3.y).addScaled(slice.basisZ, rd3.z);
      let t = 0.01, hitId: string | null = null;
      for (let i = 0; i < 200; i++) {
        const p = ro4.add(rd4.clone().scale(t));
        const d = evaluateSceneCPU(st.roots, p);
        if (Math.abs(d) < 0.005) { hitId = 'hit'; break; }
        t += Math.max(Math.abs(d) * 0.9, 0.005);
        if (t > 60) break;
      }
      if (hitId) {
        // Find nearest primitive by distance at hit point.
        const p = ro4.add(rd4.clone().scale(t));
        let best = Infinity; let bestId: string | null = null;
        const walk = (nodes: any[]) => {
          for (const n of nodes) {
            if (!n.enabled) continue;
            if (n.type === 'primitive') {
              const dd = Math.abs(evaluateSceneCPU([n], p));
              if (dd < best) { best = dd; bestId = n.id; }
            } else if (n.type === 'boolean') walk(n.children);
            else if (n.type === 'modifier') walk([n.child]);
          }
        };
        walk(st.roots);
        useEditor.getState().select(bestId);
      } else {
        useEditor.getState().select(null);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown, true);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    const onPointerCancel = (e: PointerEvent) => {
      if (e.pointerId !== downPointer) return;
      if (navigation.target(e.pointerId) === 'gizmo') {
        tc.pointerUp(null);
        tc.disconnect();
        tc.connect();
      }
      navigation.end(e.pointerId);
      downPointer = null;
    };
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);
    // A gesture may end outside the canvas when no controller captured it.
    const onWindowPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== downPointer || navigation.target(e.pointerId) === 'wHandle') return;
      navigation.end(e.pointerId);
      downPointer = null;
    };
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);

    // TransformControls -> 4D lift.
    tc.addEventListener('objectChange', () => {
      const st = useEditor.getState();
      if (!st.selectedId) return;
      const node = findNode(st.roots, st.selectedId);
      if (!node || node.locked) return;
      const pos = dummy.position;
      const slice2 = st.slice;
      const lifted = slice2.basisX.clone().scale(pos.x).addScaled(slice2.basisY, pos.y).addScaled(slice2.basisZ, pos.z);
      // Preserve W component from current transform.
      const w = node.transform.position.w;
      st.updateNode(st.selectedId, (n) => {
        n.transform.position = new Vector4(lifted.x, lifted.y, lifted.z, w);
      });
    });
    tc.addEventListener('mouseUp', () => useEditor.getState().pushHistory());

    const loop = () => {
      rafRef.current = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = (now - lastTimeRef.current) / 1000;
      lastTimeRef.current = now;
      const st = useEditor.getState();
      // W traversal animation.
      if (st.wPlaying) {
        const ns = st.slice.clone();
        ns.offset += st.wPlaySpeed * dt;
        if (ns.offset > 3) ns.offset = -3;
        st.setSlice(ns);
      }
      controls.update();
      // Sync camera doc.
      const camDoc = { position: [camera.position.x, camera.position.y, camera.position.z] as [number,number,number], target: [controls.target.x, controls.target.y, controls.target.z] as [number,number,number], fov: camera.fov, orthographic: false };
      // Update dummy + handles from selection.
      const sel = st.selectedId ? findNode(st.roots, st.selectedId) : null;
      tc.enabled = !!sel && !sel.locked;
      tc.getHelper().visible = tc.enabled;
      if (sel) {
        const proj = st.slice.project(sel.transform.position);
        dummy.position.set(proj.x, proj.y, proj.z);
        wHandle.position.set(proj.x, proj.y + 0.35, proj.z);
        wHandle.visible = true;
        tc.setMode(st.mode === 'transform' ? 'translate' : tc.getMode());
      } else {
        wHandle.visible = false;
      }
      // Slice plane orientation.
      if (slicePlaneRef.current) {
        const s = st.slice;
        slicePlane.position.set(0, 0, 0);
        // Orient plane to slice basis: plane local XY -> basisX/basisY, normal -> basisZ.
        const m = new THREE.Matrix4();
        const bx = new THREE.Vector3(s.basisX.x, s.basisX.y, s.basisX.z);
        const by = new THREE.Vector3(s.basisY.x, s.basisY.y, s.basisY.z);
        const bz = new THREE.Vector3(s.basisZ.x, s.basisZ.y, s.basisZ.z);
        m.makeBasis(bx, by, bz);
        slicePlane.quaternion.setFromRotationMatrix(m);
        slicePlane.visible = st.mode === 'slice';
      }
      grid.visible = st.renderSettings.showGrid;
      axes.visible = st.renderSettings.showAxes;

      const compiled = compileScene(st.roots, st.materials);
      const lightPos = new THREE.Vector3(4, 6, 3);
      const viewMode = st.renderSettings.viewMode;
      const w = mount.clientWidth, h = mount.clientHeight;
      if (viewMode === 'single') {
        sdfRef.current!.render(compiled, camera, st.slice, st.renderSettings, lightPos);
      } else if (viewMode === 'quad') {
        const presets = ['XYZ', 'XYW', 'XZW', 'YZW'] as const;
        const vw = w/2, vh = h/2;
        presets.forEach((p, i) => {
          const vx = (i % 2) * vw, vy = h - (Math.floor(i/2)+1) * vh;
          const s2 = Slice4.fromPreset(p, st.slice.offset);
          // Preserve origin.
          s2.origin = st.slice.origin.clone();
          sdfRef.current!.render(compiled, camera, s2, st.renderSettings, lightPos, { x: vx, y: vy, w: vw, h: vh });
        });
      } else {
        // Contact sheet 3x3.
        const vw = w/3, vh = h/3;
        for (let i = 0; i < 9; i++) {
          const vx = (i % 3) * vw, vy = h - (Math.floor(i/3)+1) * vh;
          const s2 = st.slice.clone();
          s2.offset = -1 + i * 0.25;
          sdfRef.current!.render(compiled, camera, s2, st.renderSettings, lightPos, { x: vx, y: vy, w: vw, h: vh });
        }
      }
      // Overlays (grid/axes/gizmo) render on top with depth test.
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = true;
      void camDoc;
    };
    loop();

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', onResize);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown, true);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      cancelWDrag?.();
      navigation.dispose();
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      tc.dispose();
      sdfRef.current?.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} style={{ width: '100%', height: '100%', position: 'relative', background: '#11141c' }} />;
}
