import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CELL_WALL, type LbmThermalSolver, VEL_PHYS_SCALE } from '../solver/lbmThermalSolver';
import type {
  ColormapName,
  EnclosureConfig,
  FieldMode,
  PanelComponent,
  ProbeReading,
} from '../types/simulation';
import { COLORMAP_LUTS } from '../utils/colormaps';
import { ProbeTooltip } from './ProbeTooltip';

import type { CameraPreset } from './TopRibbon';

interface Viewport3DProps {
  solverRef: React.MutableRefObject<LbmThermalSolver | null>;
  enclosure: EnclosureConfig;
  components: PanelComponent[];
  selectedId: string | 'enclosure' | null;
  colormap: ColormapName;
  fieldMode: FieldMode;
  minRange: number;
  maxRange: number;
  showVectors: boolean;
  showStreamlines: boolean;
  showGrid: boolean;
  isRunning: boolean;
  sliceZMm: number;
  resetViewSignal: number;
  cameraPresetRequest: { preset: CameraPreset; seq: number };
  onSelect: (id: string | 'enclosure' | null) => void;
}

// Module-scope reusable math helpers (zero GC in render loop)
const _raycaster = new THREE.Raycaster();
const _mouse = new THREE.Vector2();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

const MM_TO_SCENE = 0.01; // 100 mm = 1.0 Three.js unit

export function Viewport3D({
  solverRef,
  enclosure,
  components,
  selectedId,
  colormap,
  fieldMode,
  minRange,
  maxRange,
  showVectors,
  showStreamlines,
  showGrid,
  isRunning,
  sliceZMm,
  resetViewSignal,
  cameraPresetRequest,
  onSelect,
}: Viewport3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [probe, setProbe] = useState<ProbeReading | null>(null);
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 });

  // Mutable refs so the persistent WebGL loop reads latest props without tearing down
  const propsRef = useRef({
    enclosure,
    components,
    selectedId,
    colormap,
    fieldMode,
    minRange,
    maxRange,
    showVectors,
    showStreamlines,
    showGrid,
    isRunning,
    sliceZMm,
    onSelect,
  });
  propsRef.current = {
    enclosure,
    components,
    selectedId,
    colormap,
    fieldMode,
    minRange,
    maxRange,
    showVectors,
    showStreamlines,
    showGrid,
    isRunning,
    sliceZMm,
    onSelect,
  };

  const cameraGoalRef = useRef<{ active: boolean; preset: CameraPreset }>({
    active: false,
    preset: 'iso',
  });
  const rebuildModelRef = useRef<(() => void) | null>(null);

  const triggerCameraPreset = (preset: CameraPreset) => {
    cameraGoalRef.current = { active: true, preset };
  };

  useEffect(() => {
    triggerCameraPreset('iso');
  }, [resetViewSignal]);

  useEffect(() => {
    if (cameraPresetRequest.seq > 0) {
      triggerCameraPreset(cameraPresetRequest.preset);
    }
  }, [cameraPresetRequest]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(200, mount.clientWidth);
    const height = Math.max(200, mount.clientHeight);
    setSize({ width, height });

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x14161b);
    scene.fog = new THREE.FogExp2(0x14161b, 0.02);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(8.5, 6.2, 11.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x8bb8e8, 0x12161f, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.85);
    keyLight.position.set(8, 14, 10);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 35;
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x00e5ff, 0.65);
    rimLight.position.set(-9, 6, -8);
    scene.add(rimLight);

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4;
    controls.maxDistance = 28;
    controls.target.set(0, (propsRef.current.enclosure.heightMm * MM_TO_SCENE) / 2, 0);
    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
    });

    // Engineering Floor Grid
    const gridHelper = new THREE.GridHelper(26, 26, 0x232a3b, 0x161c28);
    gridHelper.position.y = -0.01;
    scene.add(gridHelper);

    // Groups
    const cabinetGroup = new THREE.Group();
    const componentsGroup = new THREE.Group();
    scene.add(cabinetGroup);
    scene.add(componentsGroup);

    // Live Thermal Slice Plane Mesh + DataTexture
    let sliceTex: THREE.DataTexture | null = null;
    let sliceTexW = 0;
    let sliceTexH = 0;
    let sliceBuffer = new Uint8Array(4);

    const sliceGeo = new THREE.PlaneGeometry(1, 1);
    const sliceMat = new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    const sliceMesh = new THREE.Mesh(sliceGeo, sliceMat);
    sliceMesh.renderOrder = 3;
    scene.add(sliceMesh);

    // 3D Streamline Tracer Points
    const particleCount = 240;
    const pPositions = new Float32Array(particleCount * 3);
    const pLocalCoords: { xMm: number; yMm: number; zOffset: number; age: number; maxAge: number }[] = [];
    for (let i = 0; i < particleCount; i++) {
      pLocalCoords.push({
        xMm: 25 + Math.random() * Math.max(40, propsRef.current.enclosure.widthMm - 50),
        yMm: 25 + Math.random() * Math.max(40, propsRef.current.enclosure.heightMm - 50),
        zOffset: (Math.random() - 0.5) * 0.45,
        age: Math.floor(Math.random() * 100),
        maxAge: 80 + Math.floor(Math.random() * 80),
      });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x00e5ff,
      size: 0.08,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    const particlePoints = new THREE.Points(pGeo, pMat);
    particlePoints.renderOrder = 4;
    scene.add(particlePoints);

    // 3D Velocity Vector Arrows (pre-allocated LineSegments on cut-plane: shaft + 2 arrowhead wings = 3 segments = 6 vertices per grid sample)
    const maxVectorArrows = 24 * 28;
    const vecPositions = new Float32Array(maxVectorArrows * 6 * 3);
    const vecGeo = new THREE.BufferGeometry();
    vecGeo.setAttribute('position', new THREE.BufferAttribute(vecPositions, 3));
    vecGeo.setDrawRange(0, 0);
    const vecMat = new THREE.LineBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const vectorLines = new THREE.LineSegments(vecGeo, vecMat);
    vectorLines.renderOrder = 4;
    scene.add(vectorLines);

    // Materials library
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x263042,
      metalness: 0.78,
      roughness: 0.34,
    });
    const backplateMat = new THREE.MeshStandardMaterial({
      color: 0x1b2230,
      metalness: 0.6,
      roughness: 0.45,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.88,
      roughness: 0.25,
    });
    const glassDoorMat = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      metalness: 0.1,
      roughness: 0.15,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.85,
      roughness: 0.24,
    });
    const vfdBodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.45,
      roughness: 0.48,
    });
    const psuBodyMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.65,
      roughness: 0.35,
    });
    const plcBodyMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.25,
      roughness: 0.55,
    });
    const fanShroudMat = new THREE.MeshStandardMaterial({
      color: 0x171c26,
      metalness: 0.3,
      roughness: 0.6,
    });
    const cyanAccentMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x005f73,
      metalness: 0.3,
      roughness: 0.35,
    });
    const orangeAccentMat = new THREE.MeshStandardMaterial({
      color: 0xff6b00,
      emissive: 0x662900,
      metalness: 0.3,
      roughness: 0.4,
    });
    const louverMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.6,
      roughness: 0.3,
      transparent: true,
      opacity: 0.55,
    });

    const fanRotors: THREE.Group[] = [];
    const clickableMeshes: THREE.Object3D[] = [];

    const clearGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const child = grp.children[0];
        grp.remove(child);
        child.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            (obj as THREE.Mesh).geometry.dispose();
          }
        });
      }
    };

    const rebuildSceneGeometry = () => {
      const { enclosure: enc, components: comps, selectedId: sel } = propsRef.current;
      clearGroup(cabinetGroup);
      clearGroup(componentsGroup);
      fanRotors.length = 0;
      clickableMeshes.length = 0;

      const W = enc.widthMm * MM_TO_SCENE;
      const H = enc.heightMm * MM_TO_SCENE;
      const D = enc.depthMm * MM_TO_SCENE;
      const wallT = 0.14;

      // Cabinet Backplate (rear wall at z = -D/2)
      const back = new THREE.Mesh(new THREE.BoxGeometry(W, H, wallT), backplateMat);
      back.position.set(0, H / 2, -D / 2);
      back.receiveShadow = true;
      back.userData.compId = 'enclosure';
      cabinetGroup.add(back);

      // Left & Right Walls
      const sideGeo = new THREE.BoxGeometry(wallT, H, D);
      const leftWall = new THREE.Mesh(sideGeo, steelMat);
      leftWall.position.set(-W / 2 + wallT / 2, H / 2, 0);
      leftWall.castShadow = true;
      leftWall.userData.compId = 'enclosure';
      cabinetGroup.add(leftWall);

      const rightWall = new THREE.Mesh(sideGeo.clone(), steelMat);
      rightWall.position.set(W / 2 - wallT / 2, H / 2, 0);
      rightWall.castShadow = true;
      rightWall.userData.compId = 'enclosure';
      cabinetGroup.add(rightWall);

      // Top & Bottom Walls
      const tbGeo = new THREE.BoxGeometry(W, wallT, D);
      const bottomWall = new THREE.Mesh(tbGeo, steelMat);
      bottomWall.position.set(0, wallT / 2, 0);
      bottomWall.receiveShadow = true;
      bottomWall.userData.compId = 'enclosure';
      cabinetGroup.add(bottomWall);

      const topWall = new THREE.Mesh(tbGeo.clone(), steelMat);
      topWall.position.set(0, H - wallT / 2, 0);
      topWall.castShadow = true;
      topWall.userData.compId = 'enclosure';
      cabinetGroup.add(topWall);

      // Enclosure selection wireframe highlight
      if (sel === 'enclosure') {
        const encBox = new THREE.Box3(
          new THREE.Vector3(-W / 2, 0, -D / 2),
          new THREE.Vector3(W / 2, H, D / 2)
        );
        cabinetGroup.add(new THREE.Box3Helper(encBox, 0x00e5ff));
      }

      // Front Inspection Glass Door (subtle translucent plane, not clickable so interior components pick first)
      const door = new THREE.Mesh(new THREE.PlaneGeometry(W - wallT * 2, H - wallT * 2), glassDoorMat);
      door.position.set(0, H / 2, D / 2);
      door.renderOrder = 5;
      cabinetGroup.add(door);

      // Horizontal DIN-Rails
      for (const frac of [0.32, 0.68]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, 0.28, 0.08), railMat);
        rail.position.set(0, H * frac, -D / 2 + wallT / 2 + 0.05);
        rail.userData.compId = 'enclosure';
        cabinetGroup.add(rail);
      }

      clickableMeshes.push(back, leftWall, rightWall, bottomWall, topWall);

      // Build Multi-Part 3D Components
      for (const comp of comps) {
        if (!comp.visible) continue;
        const cw = comp.widthMm * MM_TO_SCENE;
        const ch = comp.heightMm * MM_TO_SCENE;
        const cd = Math.min(D - 0.35, comp.depthMm * MM_TO_SCENE);
        const cx = (comp.xMm + comp.widthMm / 2 - enc.widthMm / 2) * MM_TO_SCENE;
        const cy = (comp.yMm + comp.heightMm / 2) * MM_TO_SCENE;
        const cz = -D / 2 + wallT + cd / 2;

        const compGroup = new THREE.Group();
        compGroup.position.set(cx, cy, cz);
        compGroup.userData.compId = comp.id;

        if (comp.type === 'vfd_inverter') {
          const base = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd * 0.68), vfdBodyMat);
          base.position.z = cd * 0.12;
          base.castShadow = true;
          base.userData.compId = comp.id;
          compGroup.add(base);

          // Aluminum extruded heatsink fins at rear
          const finCount = 7;
          for (let f = 0; f < finCount; f++) {
            const fx = -cw * 0.42 + (f / (finCount - 1)) * (cw * 0.84);
            const fin = new THREE.Mesh(
              new THREE.BoxGeometry(cw * 0.06, ch * 0.94, cd * 0.34),
              aluminumMat
            );
            fin.position.set(fx, 0, -cd * 0.32);
            fin.userData.compId = comp.id;
            compGroup.add(fin);
          }

          // Keypad / LED display bar
          const disp = new THREE.Mesh(
            new THREE.BoxGeometry(cw * 0.55, ch * 0.14, 0.05),
            orangeAccentMat
          );
          disp.position.set(0, ch * 0.25, cd * 0.47);
          compGroup.add(disp);
        } else if (comp.type === 'psu_60w') {
          const body = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), psuBodyMat);
          body.castShadow = true;
          body.userData.compId = comp.id;
          compGroup.add(body);

          const term = new THREE.Mesh(
            new THREE.BoxGeometry(cw * 0.85, ch * 0.12, 0.08),
            aluminumMat
          );
          term.position.set(0, -ch * 0.38, cd * 0.48);
          compGroup.add(term);

          const led = new THREE.Mesh(
            new THREE.BoxGeometry(cw * 0.2, 0.08, 0.04),
            cyanAccentMat
          );
          led.position.set(-cw * 0.22, ch * 0.28, cd * 0.51);
          compGroup.add(led);
        } else if (comp.type === 'plc_controller') {
          const modules = 3;
          const modW = cw / modules;
          for (let m = 0; m < modules; m++) {
            const modMesh = new THREE.Mesh(
              new THREE.BoxGeometry(modW * 0.94, ch, cd),
              plcBodyMat
            );
            modMesh.position.x = -cw / 2 + modW * (m + 0.5);
            modMesh.castShadow = true;
            modMesh.userData.compId = comp.id;
            compGroup.add(modMesh);
          }
          const strip = new THREE.Mesh(
            new THREE.BoxGeometry(cw * 0.92, ch * 0.08, 0.05),
            cyanAccentMat
          );
          strip.position.set(0, ch * 0.35, cd * 0.51);
          compGroup.add(strip);
        } else if (comp.type === 'heatsink') {
          const plate = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd * 0.25), aluminumMat);
          plate.position.z = -cd * 0.35;
          plate.userData.compId = comp.id;
          compGroup.add(plate);

          const finCount = 7;
          for (let f = 0; f < finCount; f++) {
            const fx = -cw * 0.44 + (f / (finCount - 1)) * (cw * 0.88);
            const fin = new THREE.Mesh(
              new THREE.BoxGeometry(cw * 0.055, ch * 0.96, cd * 0.72),
              aluminumMat
            );
            fin.position.set(fx, 0, cd * 0.12);
            fin.castShadow = true;
            fin.userData.compId = comp.id;
            compGroup.add(fin);
          }
        } else if (comp.type === 'axial_fan') {
          compGroup.position.z = 0;
          const shroud = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), fanShroudMat);
          shroud.userData.compId = comp.id;
          compGroup.add(shroud);

          const rotor = new THREE.Group();
          const hub = new THREE.Mesh(
            new THREE.CylinderGeometry(cw * 0.14, cw * 0.14, ch * 0.65, 16),
            cyanAccentMat
          );
          rotor.add(hub);

          for (let b = 0; b < 5; b++) {
            const blade = new THREE.Mesh(
              new THREE.BoxGeometry(cw * 0.34, ch * 0.18, cw * 0.08),
              aluminumMat
            );
            const ang = (b / 5) * Math.PI * 2;
            blade.position.set(Math.cos(ang) * cw * 0.24, 0, Math.sin(ang) * cw * 0.24);
            blade.rotation.y = -ang;
            blade.rotation.x = 0.45;
            rotor.add(blade);
          }
          fanRotors.push(rotor);
          compGroup.add(rotor);
        } else if (comp.type === 'inlet_louver') {
          compGroup.position.z = 0;
          const frame = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), louverMat);
          frame.userData.compId = comp.id;
          compGroup.add(frame);
        }

        // Cyan selection wireframe box
        if (sel === comp.id) {
          const box = new THREE.Box3().setFromObject(compGroup);
          const helper = new THREE.Box3Helper(box, 0x00e5ff);
          componentsGroup.add(helper);
        }

        clickableMeshes.push(compGroup);
        componentsGroup.add(compGroup);
      }

      // Scale Thermal Slice Plane 1:1 to full enclosure W × H so LBM grid cells and probe UVs align exactly
      sliceMesh.scale.set(W, H, 1);
      sliceMesh.position.set(0, H / 2, (propsRef.current.sliceZMm - enc.depthMm / 2) * MM_TO_SCENE);
    };

    rebuildModelRef.current = rebuildSceneGeometry;
    rebuildSceneGeometry();

    // Update DataTexture from LBM solver
    const updateThermalTexture = () => {
      const solver = solverRef.current;
      if (!solver) return;
      const { nx, ny, tempC, ux, uy, cellType } = solver;
      const { colormap: cmap, fieldMode: fMode, minRange: minV, maxRange: maxV } = propsRef.current;

      if (!sliceTex || sliceTexW !== nx || sliceTexH !== ny) {
        sliceTex?.dispose();
        sliceTexW = nx;
        sliceTexH = ny;
        sliceBuffer = new Uint8Array(nx * ny * 4);
        sliceTex = new THREE.DataTexture(sliceBuffer, nx, ny, THREE.RGBAFormat);
        sliceTex.colorSpace = THREE.SRGBColorSpace;
        sliceTex.magFilter = THREE.LinearFilter;
        sliceTex.minFilter = THREE.LinearFilter;
        sliceMat.map = sliceTex;
        sliceMat.needsUpdate = true;
      }

      const lut = COLORMAP_LUTS[cmap];
      const span = Math.max(0.01, maxV - minV);

      for (let iy = 0; iy < ny; iy++) {
        for (let ix = 0; ix < nx; ix++) {
          const sIdx = iy * nx + ix;
          const pIdx = sIdx * 4;
          if (cellType[sIdx] === CELL_WALL) {
            sliceBuffer[pIdx] = 20;
            sliceBuffer[pIdx + 1] = 25;
            sliceBuffer[pIdx + 2] = 36;
            sliceBuffer[pIdx + 3] = 40;
            continue;
          }
          const val = fMode === 'temperature' ? tempC[sIdx] : Math.hypot(ux[sIdx], uy[sIdx]) * VEL_PHYS_SCALE;
          const norm = Math.max(0, Math.min(1, (val - minV) / span));
          const lutIdx = Math.round(norm * 255) * 3;
          sliceBuffer[pIdx] = lut[lutIdx];
          sliceBuffer[pIdx + 1] = lut[lutIdx + 1];
          sliceBuffer[pIdx + 2] = lut[lutIdx + 2];
          sliceBuffer[pIdx + 3] = 220;
        }
      }
      sliceTex.needsUpdate = true;
    };

    // ResizeObserver
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, Math.floor(entry.contentRect.width));
        const h = Math.max(200, Math.floor(entry.contentRect.height));
        setSize({ width: w, height: h });
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(mount);

    // Raycast Thermal Probe & Click selection
    let lastProbeTime = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastProbeTime < 30) return;
      lastProbeTime = now;

      const rect = renderer.domElement.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      setCursorPos({ x: sx, y: sy });

      _mouse.x = (sx / rect.width) * 2 - 1;
      _mouse.y = -(sy / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_mouse, camera);

      const hits = _raycaster.intersectObject(sliceMesh, false);
      const solver = solverRef.current;
      const { enclosure: enc, sliceZMm: zMm } = propsRef.current;
      if (hits.length > 0 && solver && hits[0].uv) {
        const xMm = hits[0].uv.x * enc.widthMm;
        const yMm = hits[0].uv.y * enc.heightMm;
        setProbe(solver.sampleProbe(xMm, yMm, zMm));
      } else {
        setProbe(null);
      }
    };

    let downX = 0;
    let downY = 0;
    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;

      const rect = renderer.domElement.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_mouse, camera);

      // Prioritize interior component meshes before cabinet walls
      const hits = _raycaster.intersectObjects(clickableMeshes, true);
      if (hits.length > 0) {
        let compHit: string | null = null;
        let encHit = false;
        for (const h of hits) {
          let obj: THREE.Object3D | null = h.object;
          while (obj && !obj.userData.compId) {
            obj = obj.parent;
          }
          const id = obj?.userData.compId as string | undefined;
          if (id && id !== 'enclosure') {
            compHit = id;
            break;
          } else if (id === 'enclosure') {
            encHit = true;
          }
        }
        if (compHit) {
          propsRef.current.onSelect(compHit);
        } else if (encHit) {
          propsRef.current.onSelect('enclosure');
        }
      } else {
        propsRef.current.onSelect(null);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Animation loop (Software WebGL paced via afterDraw)
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(0.05, clock.getDelta());
      const {
        enclosure: enc,
        showVectors: showVecs,
        showStreamlines: showPts,
        showGrid: sGrid,
        isRunning: running,
        sliceZMm: zMm,
      } = propsRef.current;

      gridHelper.visible = sGrid;
      particlePoints.visible = showPts;
      vectorLines.visible = showVecs;

      // Update thermal slice plane Z position smoothly
      const targetZ = (zMm - enc.depthMm / 2) * MM_TO_SCENE;
      sliceMesh.position.z = THREE.MathUtils.damp(sliceMesh.position.z, targetZ, 12, delta);

      updateThermalTexture();

      // Rotate axial fan rotors
      if (running) {
        for (const rotor of fanRotors) {
          rotor.rotation.y += delta * 14;
        }
      }

      // Advect 3D streamline particles & update 3D velocity vector arrows
      const solver = solverRef.current;
      if (showVecs && solver) {
        const { nx, ny, ux, uy, cellType } = solver;
        const W = enc.widthMm;
        const H = enc.heightMm;
        const stepX = Math.max(4, Math.ceil(nx / 16));
        const stepY = Math.max(4, Math.ceil(ny / 20));
        const zVec = sliceMesh.position.z + 0.015;
        let vCount = 0;

        for (let iy = 3; iy < ny - 3 && vCount < maxVectorArrows; iy += stepY) {
          for (let ix = 3; ix < nx - 3 && vCount < maxVectorArrows; ix += stepX) {
            const idx = iy * nx + ix;
            if (cellType[idx] === CELL_WALL) continue;
            const vx = ux[idx] * VEL_PHYS_SCALE;
            const vy = uy[idx] * VEL_PHYS_SCALE;
            const spd = Math.hypot(vx, vy);
            if (spd < 0.04) continue;

            const sx = (((ix + 0.5) / nx) * W - W / 2) * MM_TO_SCENE;
            const sy = (((iy + 0.5) / ny) * H) * MM_TO_SCENE;
            const len = Math.min(0.42, 0.09 + spd * 0.14);
            const dx = (vx / spd) * len;
            const dy = (vy / spd) * len;
            const ex = sx + dx;
            const ey = sy + dy;
            const ang = Math.atan2(dy, dx);
            const headLen = len * 0.32;

            const base = vCount * 18;
            // Shaft
            vecPositions[base] = sx;
            vecPositions[base + 1] = sy;
            vecPositions[base + 2] = zVec;
            vecPositions[base + 3] = ex;
            vecPositions[base + 4] = ey;
            vecPositions[base + 5] = zVec;
            // Arrowhead wing 1
            vecPositions[base + 6] = ex;
            vecPositions[base + 7] = ey;
            vecPositions[base + 8] = zVec;
            vecPositions[base + 9] = ex - headLen * Math.cos(ang - 0.55);
            vecPositions[base + 10] = ey - headLen * Math.sin(ang - 0.55);
            vecPositions[base + 11] = zVec;
            // Arrowhead wing 2
            vecPositions[base + 12] = ex;
            vecPositions[base + 13] = ey;
            vecPositions[base + 14] = zVec;
            vecPositions[base + 15] = ex - headLen * Math.cos(ang + 0.55);
            vecPositions[base + 16] = ey - headLen * Math.sin(ang + 0.55);
            vecPositions[base + 17] = zVec;

            vCount++;
          }
        }
        vecGeo.setDrawRange(0, vCount * 6);
        (vecGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      }

      if (showPts && solver) {
        const W = enc.widthMm;
        const H = enc.heightMm;
        const posAttr = pGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < particleCount; i++) {
          const p = pLocalCoords[i];
          if (running) {
            const sp = solver.sampleProbe(p.xMm, p.yMm, zMm);
            p.xMm += sp.uxMs * 110 * delta;
            p.yMm += sp.uyMs * 110 * delta;
            p.age++;
            if (p.age > p.maxAge || p.xMm < 15 || p.xMm > W - 15 || p.yMm < 15 || p.yMm > H - 15) {
              p.xMm = 20 + Math.random() * Math.max(40, W - 40);
              p.yMm = 20 + Math.random() * Math.max(40, H - 40);
              p.age = 0;
            }
          }
          posAttr.setXYZ(
            i,
            (p.xMm - W / 2) * MM_TO_SCENE,
            p.yMm * MM_TO_SCENE,
            targetZ + p.zOffset
          );
        }
        posAttr.needsUpdate = true;
      }

      // Smooth damped camera preset transitions
      if (cameraGoalRef.current.active) {
        const H = enc.heightMm * MM_TO_SCENE;
        const W = enc.widthMm * MM_TO_SCENE;
        const centerY = H / 2;
        const dist = Math.max(W, H) * 1.45;
        _targetLookAt.set(0, centerY, 0);

        switch (cameraGoalRef.current.preset) {
          case 'iso':
            _targetCamPos.set(dist * 0.68, centerY + dist * 0.25, dist * 0.85);
            break;
          case 'front':
            _targetCamPos.set(0, centerY, dist);
            break;
          case 'side':
            _targetCamPos.set(dist, centerY, 0);
            break;
          case 'top':
            _targetCamPos.set(0, centerY + dist, 0.01);
            break;
        }

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 7, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 7, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 7, delta);
        controls.target.lerp(_targetLookAt, 1 - Math.exp(-7 * delta));

        if (camera.position.distanceTo(_targetCamPos) < 0.05) {
          cameraGoalRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();

      clearGroup(cabinetGroup);
      clearGroup(componentsGroup);
      sliceGeo.dispose();
      sliceMat.dispose();
      sliceTex?.dispose();
      pGeo.dispose();
      pMat.dispose();
      vecGeo.dispose();
      vecMat.dispose();
      envTex.dispose();

      [
        steelMat,
        backplateMat,
        railMat,
        glassDoorMat,
        aluminumMat,
        vfdBodyMat,
        psuBodyMat,
        plcBodyMat,
        fanShroudMat,
        cyanAccentMat,
        orangeAccentMat,
        louverMat,
      ].forEach((m) => m.dispose());

      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [solverRef]);

  // Trigger 3D geometry rebuild when enclosure or components change
  useEffect(() => {
    rebuildModelRef.current?.();
  }, [enclosure, components, selectedId]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#14161B]">
      {/* Isolated WebGL mount container */}
      <div
        ref={mountRef}
        onPointerLeave={() => setProbe(null)}
        className="w-full h-full cursor-crosshair"
      />

      <ProbeTooltip
        probe={probe}
        screenX={cursorPos.x}
        screenY={cursorPos.y}
        containerWidth={size.width}
        containerHeight={size.height}
      />
    </div>
  );
}
