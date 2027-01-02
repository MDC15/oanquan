import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  BoardThemeId,
  GameState,
  MoveDirection,
  MoveStep,
  PlayerId,
} from '../types';
import { BOARD_THEMES, type BoardThemeConfig } from './themes';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  BOARD_TOP_Y,
  PIT_FLOOR_Y,
  buildCourtyardAndBoard,
  createDanPebbleGeometry,
  createQuanStoneGroup,
  getPebbleSlotOffset,
  getPitBadgeAnchor,
  getPitCenter,
  getScoreTrayCenter,
  type BoardAssembly,
} from './boardBuilder';

export type CameraPreset = 'classic' | 'top';

export interface EngineCallbacks {
  onPitTap: (pitIndex: number) => void;
  onPitSwipe: (pitIndex: number, screenDir: 'left' | 'right') => void;
  onPitHover: (pitIndex: number | null) => void;
  onAnimationEvent: (step: MoveStep, worldScreen: { x: number; y: number } | null) => void;
  onAnimationComplete: () => void;
  onPitBadgeRefsUpdate?: (positions: Array<{ x: number; y: number; visible: boolean }>) => void;
}

interface FlyingStone {
  mesh: THREE.Object3D;
  start: THREE.Vector3;
  end: THREE.Vector3;
  arcHeight: number;
  elapsed: number;
  duration: number;
  spinAxis: THREE.Vector3;
  spinSpeed: number;
  isQuan: boolean;
  onLand?: () => void;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  elapsed: number;
  duration: number;
  maxScale: number;
}

interface BurstParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface AmbientPetal {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  phase: number;
  rot: THREE.Euler;
  rotSpeed: THREE.Vector3;
  scale: number;
}

const MAX_BURST_PARTICLES = 180;
const AMBIENT_PETAL_COUNT = 28;

// Pre-allocated scratch math helpers (zero GC in render loop)
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _v3c = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _ndc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class OAnQuanEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private board: BoardAssembly;
  private textures: ProceduralTextureSet;
  private theme: BoardThemeConfig;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  // Stone meshes grouped by pit & trays
  private danGeo: THREE.BufferGeometry;
  private danMaterials: THREE.MeshStandardMaterial[] = [];
  private pitDanMeshes: THREE.Mesh[][] = Array.from({ length: 12 }, () => []);
  private handMeshes: THREE.Mesh[] = [];
  private pitQuanMeshes: Array<THREE.Group | null> = Array.from({ length: 12 }, () => null);
  private pitQuanMaterials: Array<{
    body: THREE.MeshPhysicalMaterial;
    crown: THREE.MeshStandardMaterial;
    base: THREE.MeshStandardMaterial;
  } | null> = Array.from({ length: 12 }, () => null);
  private trayMeshes: [THREE.Mesh[], THREE.Mesh[]] = [[], []];

  // Dynamic previews & highlights
  private previewArcGroup: THREE.Group;
  private previewArcMat: THREE.MeshBasicMaterial;
  private previewArrowMat: THREE.MeshBasicMaterial;
  private validPitSet = new Set<number>();
  private captureHighlightSet = new Set<number>();
  private selectedPit: number | null = null;
  private hoveredPit: number | null = null;
  private opponentHoverPit: number | null = null;
  private hintMove: { pitIndex: number; dir: MoveDirection } | null = null;

  // Animation queue & effects
  private stepQueue: MoveStep[] = [];
  private activeTimer = 0;
  private animPlaying = false;
  private flyingStones: FlyingStone[] = [];
  private hitstopTimer = 0;
  private trauma = 0;

  // Zero-GC pooled particle VFX
  private burstInstanced: THREE.InstancedMesh;
  private burstPool: BurstParticle[] = [];
  private burstCursor = 0;

  private shockwaves: ShockwaveRing[] = [];
  private petalInstanced: THREE.InstancedMesh;
  private petals: AmbientPetal[] = [];

  // Camera state
  private screenMode: 'title' | 'playing' | 'paused' | 'gameover' = 'title';
  private cameraPreset: CameraPreset = 'classic';
  private viewerSeat: PlayerId = 0;
  private titleAngle = 0.25;
  private desiredCamPos = new THREE.Vector3(0, 10.5, 11.2);
  private desiredLookAt = new THREE.Vector3(0, 0.45, 0);
  private currentLookAt = new THREE.Vector3(0, 0.45, 0);

  // Input / raycasting
  private raycaster = new THREE.Raycaster();
  private lastHoverRaycast = 0;
  private pointerDownPos: { x: number; y: number; pit: number | null } | null = null;
  private resizeObserver: ResizeObserver;
  private frameId = 0;
  private lastTime = 0;
  private badgeUpdateAccum = 0;
  private disposed = false;

  // Saved visual counts for badge rendering
  private visualDan: number[] = Array(12).fill(0);
  private visualQuan: boolean[] = Array(12).fill(false);

  // Pending authoritative state after animation completes
  private pendingFinalState: GameState | null = null;

  constructor(
    container: HTMLElement,
    initialTheme: BoardThemeId,
    initialState: GameState,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.theme = BOARD_THEMES[initialTheme];
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.theme.exposure;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'oanquan-canvas');
    container.appendChild(this.renderer.domElement);

    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.theme.skyColor);
    this.scene.fog = new THREE.FogExp2(this.theme.fogColor, this.theme.fogDensity);

    // Mandatory RoomEnvironment studio reflections on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.2, 120);
    this.renderer.setSize(w, h, false);

    // 3-point warm/cool studio lighting rig (1 shadow caster with tight frustum)
    this.hemiLight = new THREE.HemisphereLight(
      this.theme.hemiSkyColor,
      this.theme.hemiGroundColor,
      this.theme.hemiIntensity,
    );
    this.hemiLight.position.set(0, 20, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(
      this.theme.keyLightColor,
      this.theme.keyLightIntensity,
    );
    this.keyLight.position.set(8.5, 14.5, 7.5);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 36;
    this.keyLight.shadow.camera.left = -10.5;
    this.keyLight.shadow.camera.right = 10.5;
    this.keyLight.shadow.camera.top = 8.5;
    this.keyLight.shadow.camera.bottom = -8.5;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(
      this.theme.rimLightColor,
      this.theme.rimLightIntensity,
    );
    this.rimLight.position.set(-10, 7, -9);
    this.scene.add(this.rimLight);

    // Procedural textures & composite board assembly
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(this.theme, maxAniso);
    this.board = buildCourtyardAndBoard(this.theme, this.textures);
    this.scene.add(this.board.root);

    // Shared pebble geometry & themed materials
    this.danGeo = createDanPebbleGeometry();
    this.rebuildDanMaterials();

    // Preview trajectory group
    this.previewArcGroup = new THREE.Group();
    this.previewArcMat = new THREE.MeshBasicMaterial({
      color: 0xffdc70,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.previewArrowMat = new THREE.MeshBasicMaterial({
      color: 0xffea99,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.scene.add(this.previewArcGroup);

    // Pooled VFX burst InstancedMesh (zero GC)
    const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.burstInstanced = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_BURST_PARTICLES);
    this.burstInstanced.frustumCulled = false;
    this.scene.add(this.burstInstanced);
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      this.burstPool.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        scale: 0,
        life: 0,
        maxLife: 1,
        color: new THREE.Color(this.theme.sparkColor),
      });
      _mat4.makeScale(0, 0, 0);
      this.burstInstanced.setMatrixAt(i, _mat4);
      this.burstInstanced.setColorAt(i, new THREE.Color(this.theme.sparkColor));
    }

    // Pooled shockwave rings
    const ringGeo = new THREE.RingGeometry(0.45, 0.58, 32);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe07d,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        elapsed: 0,
        duration: 0.55,
        maxScale: 2.2,
      });
    }

    // Ambient drifting blossom petals / golden motes
    const petalGeo = new THREE.ShapeGeometry(this.createPetalShape());
    this.petalInstanced = new THREE.InstancedMesh(
      petalGeo,
      this.board.petalMat,
      AMBIENT_PETAL_COUNT,
    );
    this.petalInstanced.frustumCulled = false;
    this.scene.add(this.petalInstanced);
    for (let i = 0; i < AMBIENT_PETAL_COUNT; i++) {
      this.petals.push({
        pos: new THREE.Vector3(
          (Math.random() - 0.5) * 18,
          1.4 + Math.random() * 5.8,
          (Math.random() - 0.5) * 12,
        ),
        vel: new THREE.Vector3(
          0.35 + Math.random() * 0.35,
          -0.25 - Math.random() * 0.25,
          (Math.random() - 0.5) * 0.25,
        ),
        phase: Math.random() * Math.PI * 2,
        rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 1.2,
          (Math.random() - 0.5) * 1.6,
        ),
        scale: 0.7 + Math.random() * 0.55,
      });
    }

    // Raycaster strictly checks layer 1 (invisible pit proxies)
    this.raycaster.layers.set(1);

    // Bind pointer events
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    dom.addEventListener('webglcontextlost', this.handleContextLost, false);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Populate all stones & Quan seals BEFORE first frame draws!
    this.syncState(initialState);

    // Set initial camera framing immediately
    this.updateCameraTargets(true);

    // Pre-warm shaders on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Start loop (paced with afterDraw on software WebGL)
    this.lastTime = performance.now();
    this.tick();
  }

  private createPetalShape(): THREE.Shape {
    const s = new THREE.Shape();
    s.moveTo(0, -0.14);
    s.quadraticCurveTo(0.14, -0.02, 0, 0.16);
    s.quadraticCurveTo(-0.14, -0.02, 0, -0.14);
    return s;
  }

  private rebuildDanMaterials(): void {
    for (const m of this.danMaterials) m.dispose();
    this.danMaterials = this.theme.pebblePalette.map(
      (hex, i) =>
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.28 + (i % 3) * 0.14,
          metalness: i === 2 ? 0.18 : 0.04,
        }),
    );
  }

  private createDanMesh(seedIdx: number): THREE.Mesh {
    const mat = this.danMaterials[seedIdx % this.danMaterials.length];
    const m = new THREE.Mesh(this.danGeo, mat);
    const sc = 0.92 + ((seedIdx * 37) % 19) / 100;
    m.scale.set(sc, sc * 0.96, sc);
    m.rotation.y = ((seedIdx * 97) % 314) / 50;
    m.castShadow = !this.isSoftwareGl;
    m.receiveShadow = true;
    return m;
  }

  /** Sync 3D stones immediately to an authoritative GameState snapshot */
  syncState(state: GameState): void {
    this.pendingFinalState = null;
    this.clearFlyingStones();
    this.stepQueue = [];
    this.animPlaying = false;
    this.captureHighlightSet.clear();

    // Clear existing stones (including any mid-move hand meshes)
    for (const m of this.handMeshes) this.scene.remove(m);
    this.handMeshes = [];
    for (let i = 0; i < 12; i++) {
      for (const m of this.pitDanMeshes[i]) this.scene.remove(m);
      this.pitDanMeshes[i] = [];
      const q = this.pitQuanMeshes[i];
      if (q) {
        this.scene.remove(q);
        this.pitQuanMeshes[i] = null;
        this.pitQuanMaterials[i] = null;
      }
    }
    for (const p of [0, 1] as Array<0 | 1>) {
      for (const m of this.trayMeshes[p]) this.scene.remove(m);
      this.trayMeshes[p] = [];
    }

    // Spawn dân pebbles per pit
    for (let i = 0; i < 12; i++) {
      const pit = state.pits[i];
      this.visualDan[i] = pit.dan;
      this.visualQuan[i] = pit.hasQuan;

      const center = getPitCenter(i);
      for (let s = 0; s < pit.dan; s++) {
        const mesh = this.createDanMesh(i * 17 + s);
        const off = getPebbleSlotOffset(i, s);
        mesh.position.set(center.x + off.x, BOARD_TOP_Y + 0.03 + off.y, center.z + off.z);
        this.scene.add(mesh);
        this.pitDanMeshes[i].push(mesh);
      }

      if (pit.hasQuan) {
        const q = createQuanStoneGroup(this.theme);
        q.group.position.set(center.x, BOARD_TOP_Y + 0.035, center.z);
        q.group.scale.setScalar(0.95);
        this.scene.add(q.group);
        this.pitQuanMeshes[i] = q.group;
        this.pitQuanMaterials[i] = q.materials;
      }
    }

    // Populate side score trays visually (capped visually so piles look tidy)
    for (const p of [0, 1] as Array<0 | 1>) {
      const visualCount = Math.min(28, state.scores[p]);
      const trayPos = getScoreTrayCenter(p);
      for (let s = 0; s < visualCount; s++) {
        const m = this.createDanMesh(p * 101 + s);
        const layer = Math.floor(s / 10);
        const idx = s % 10;
        const a = idx * 0.65 + layer * 0.4;
        const r = idx === 0 ? 0 : 0.34 + (idx % 3) * 0.14 - layer * 0.06;
        m.position.set(
          trayPos.x + Math.cos(a) * r,
          trayPos.y + layer * 0.16 - 0.06,
          trayPos.z + Math.sin(a) * r,
        );
        this.scene.add(m);
        this.trayMeshes[p].push(m);
      }
    }

    this.updateHighlightRings();
  }

  /** Play back an authoritative MoveStep[] transcript with juicy 3D animations! */
  playMoveSequence(steps: MoveStep[], finalState: GameState): void {
    this.clearPreviewArc();
    this.hintMove = null;
    this.pendingFinalState = finalState;
    this.stepQueue = [...steps];
    this.animPlaying = true;
    this.activeTimer = 0.04;
  }

  isAnimating(): boolean {
    return this.animPlaying || this.flyingStones.length > 0;
  }

  setScreenMode(mode: 'title' | 'playing' | 'paused' | 'gameover', instant = false): void {
    this.screenMode = mode;
    this.updateCameraTargets(instant);
    if (instant) {
      this.renderer.render(this.scene, this.camera);
    }
    if (mode === 'playing') {
      this.refreshBadgePositions();
    } else {
      this.clearPreviewArc();
    }
  }

  /** Immediately project and push pit badge anchor coordinates */
  refreshBadgePositions(): void {
    if (!this.callbacks.onPitBadgeRefsUpdate) return;
    this.camera.updateMatrixWorld();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const coords = Array.from({ length: 12 }, (_, idx) => {
      const anchor = getPitBadgeAnchor(idx);
      _v3b.copy(anchor).project(this.camera);
      const rawX = ((_v3b.x + 1) / 2) * w;
      const rawY = ((-_v3b.y + 1) / 2) * h;
      return {
        x: Math.max(28, Math.min(w - 28, rawX)),
        y: Math.max(24, Math.min(h - 24, rawY)),
        visible: _v3b.z >= -1 && _v3b.z <= 1,
      };
    });
    this.callbacks.onPitBadgeRefsUpdate(coords);
    this.badgeUpdateAccum = 0;
  }

  setCameraPreset(preset: CameraPreset): void {
    this.cameraPreset = preset;
    this.updateCameraTargets(false);
  }

  setViewerSeat(seat: PlayerId): void {
    this.viewerSeat = seat;
    this.updateCameraTargets(false);
  }

  setTheme(themeId: BoardThemeId): void {
    this.theme = BOARD_THEMES[themeId];
    this.renderer.toneMappingExposure = this.theme.exposure;
    this.scene.background = new THREE.Color(this.theme.skyColor);
    this.scene.fog = new THREE.FogExp2(this.theme.fogColor, this.theme.fogDensity);

    this.keyLight.color.setHex(this.theme.keyLightColor);
    this.keyLight.intensity = this.theme.keyLightIntensity;
    this.hemiLight.color.setHex(this.theme.hemiSkyColor);
    this.hemiLight.groundColor.setHex(this.theme.hemiGroundColor);
    this.hemiLight.intensity = this.theme.hemiIntensity;
    this.rimLight.color.setHex(this.theme.rimLightColor);
    this.rimLight.intensity = this.theme.rimLightIntensity;

    const prevTex = this.textures;
    this.textures = createProceduralTextures(
      this.theme,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.board.updateTextures(this.textures, this.theme);
    prevTex.dispose();

    // Update stone palettes live without disrupting animations
    this.rebuildDanMaterials();
    for (let i = 0; i < 12; i++) {
      this.pitDanMeshes[i].forEach((m, s) => {
        m.material = this.danMaterials[(i * 17 + s) % this.danMaterials.length];
      });
      const qm = this.pitQuanMaterials[i];
      if (qm) {
        qm.body.color.setHex(this.theme.quanBodyColor);
        qm.crown.color.setHex(this.theme.quanCrownColor);
        qm.base.color.setHex(this.theme.quanBaseColor);
      }
    }
    for (const p of [0, 1] as Array<0 | 1>) {
      this.trayMeshes[p].forEach((m, s) => {
        m.material = this.danMaterials[(p * 101 + s) % this.danMaterials.length];
      });
    }
  }

  setInteractionState(opts: {
    validPits: number[];
    selectedPit: number | null;
    hintMove?: { pitIndex: number; dir: MoveDirection } | null;
  }): void {
    this.validPitSet = new Set(opts.validPits);
    this.selectedPit = opts.selectedPit;
    this.hintMove = opts.hintMove ?? null;
    this.updateHighlightRings();
  }

  setOpponentHover(pitIndex: number | null): void {
    this.opponentHoverPit = pitIndex;
    const mat = this.board.opponentRing.material as THREE.MeshBasicMaterial;
    if (pitIndex === null) {
      mat.opacity = 0;
      return;
    }
    const c = getPitCenter(pitIndex);
    this.board.opponentRing.position.set(c.x, BOARD_TOP_Y + 0.085, c.z);
    mat.opacity = 0.78;
  }

  setPreviewArc(
    pathPits: number[] | null,
    isCapture = false,
    capturePits: number[] = [],
  ): void {
    this.clearPreviewArc();
    if (!pathPits || pathPits.length < 2) return;

    capturePits.forEach((p) => this.captureHighlightSet.add(p));
    this.updateHighlightRings();

    this.previewArcMat.color.setHex(isCapture ? 0xff7b4d : 0xffdc70);
    this.previewArrowMat.color.setHex(isCapture ? 0xffaa6e : 0xfff0a8);

    const maxSegs = Math.min(pathPits.length - 1, 7);
    for (let i = 0; i < maxSegs; i++) {
      const a = getPitCenter(pathPits[i]);
      const b = getPitCenter(pathPits[i + 1]);
      const mid = new THREE.Vector3(
        (a.x + b.x) * 0.5,
        BOARD_TOP_Y + 0.85 + Math.min(0.45, i * 0.06),
        (a.z + b.z) * 0.5,
      );
      const start = new THREE.Vector3(a.x, BOARD_TOP_Y + 0.25, a.z);
      const end = new THREE.Vector3(b.x, BOARD_TOP_Y + 0.25, b.z);
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const tubeGeo = new THREE.TubeGeometry(curve, 14, i === 0 ? 0.068 : 0.044, 8, false);
      const tube = new THREE.Mesh(tubeGeo, this.previewArcMat);
      this.previewArcGroup.add(tube);

      if (i === maxSegs - 1 || i === 0) {
        const tan = curve.getTangent(0.88);
        const pt = curve.getPoint(0.88);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 10), this.previewArrowMat);
        cone.position.copy(pt);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan.normalize());
        this.previewArcGroup.add(cone);
      }
    }
  }

  clearPreviewArc(): void {
    while (this.previewArcGroup.children.length > 0) {
      const child = this.previewArcGroup.children.pop()!;
      if ((child as THREE.Mesh).geometry) {
        (child as THREE.Mesh).geometry.dispose();
      }
    }
    if (this.captureHighlightSet.size > 0) {
      this.captureHighlightSet.clear();
      this.updateHighlightRings();
    }
  }

  getVisualCounts(): { dan: number[]; quan: boolean[] } {
    return { dan: this.visualDan, quan: this.visualQuan };
  }

  projectPitWorldToScreen(pitIndex: number): { x: number; y: number; visible: boolean } {
    const anchor = getPitBadgeAnchor(pitIndex);
    _v3a.copy(anchor).project(this.camera);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const visible = _v3a.z >= -1 && _v3a.z <= 1;
    return {
      x: ((_v3a.x + 1) / 2) * w,
      y: ((-_v3a.y + 1) / 2) * h,
      visible,
    };
  }

  projectPitCenterToScreen(pitIndex: number): { x: number; y: number } {
    const c = getPitCenter(pitIndex);
    _v3a.set(c.x, BOARD_TOP_Y + 0.55, c.z).project(this.camera);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    return {
      x: ((_v3a.x + 1) / 2) * w,
      y: ((-_v3a.y + 1) / 2) * h,
    };
  }

  spawnCelebrationBurst(): void {
    for (const p of [-3.2, 0, 3.2]) {
      this.spawnParticles(new THREE.Vector3(p, BOARD_TOP_Y + 0.9, 0), 34, 0xffd966, 6.2);
      this.spawnShockwave(new THREE.Vector3(p, BOARD_TOP_Y + 0.1, 0), 0xffd966, 3.5);
    }
    this.trauma = Math.min(1, this.trauma + 0.5);
  }

  private spawnParticles(origin: THREE.Vector3, count: number, colorHex: number, speed = 4.2): void {
    for (let i = 0; i < count; i++) {
      const p = this.burstPool[this.burstCursor];
      this.burstCursor = (this.burstCursor + 1) % MAX_BURST_PARTICLES;
      p.active = true;
      p.pos.copy(origin);
      const a = Math.random() * Math.PI * 2;
      const up = 0.6 + Math.random() * 0.95;
      const rSpeed = speed * (0.35 + Math.random() * 0.7);
      p.vel.set(Math.cos(a) * rSpeed, up * speed * 0.85, Math.sin(a) * rSpeed);
      p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.scale = 0.75 + Math.random() * 0.9;
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.45;
      p.color.setHex(colorHex);
      this.burstInstanced.setColorAt(
        (this.burstCursor - 1 + MAX_BURST_PARTICLES) % MAX_BURST_PARTICLES,
        p.color,
      );
    }
    if (this.burstInstanced.instanceColor) {
      this.burstInstanced.instanceColor.needsUpdate = true;
    }
  }

  private spawnShockwave(pos: THREE.Vector3, colorHex: number, maxScale = 2.1): void {
    const sw = this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    sw.active = true;
    sw.elapsed = 0;
    sw.duration = 0.55;
    sw.maxScale = maxScale;
    sw.mesh.position.set(pos.x, pos.y, pos.z);
    sw.mesh.scale.setScalar(0.3);
    sw.mesh.visible = true;
    sw.mat.color.setHex(colorHex);
    sw.mat.opacity = 0.85;
  }

  private clearFlyingStones(): void {
    this.flyingStones.length = 0;
  }

  private updateHighlightRings(): void {
    for (let i = 0; i < 12; i++) {
      const ring = this.board.highlightRings[i];
      const mat = ring.material as THREE.MeshBasicMaterial;
      if (this.captureHighlightSet.has(i) && this.screenMode === 'playing') {
        mat.color.setHex(0xff6e42);
        mat.opacity = 0.92;
      } else if (this.selectedPit === i) {
        mat.color.setHex(0xffe478);
        mat.opacity = 0.95;
      } else if (this.hintMove && this.hintMove.pitIndex === i) {
        mat.color.setHex(0x6cf2c2);
        mat.opacity = 0.9;
      } else if (this.hoveredPit === i && this.validPitSet.has(i)) {
        mat.color.setHex(0xffd25f);
        mat.opacity = 0.82;
      } else if (this.validPitSet.has(i) && this.screenMode === 'playing') {
        mat.color.setHex(0xdcb45c);
        mat.opacity = 0.34;
      } else {
        mat.opacity = 0;
      }
    }
  }

  private updateCameraTargets(instant: boolean): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;

    // Fit full board width (~14.2 units including Quan rims & side breathing room)
    // across desktop widescreen AND narrow portrait phones!
    const boardSpan = aspect < 0.85 ? 14.8 : 14.2;
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const hFovHalf = Math.atan(Math.tan(fovRad / 2) * aspect);
    const minDistForWidth = boardSpan / (2 * Math.tan(Math.max(0.08, hFovHalf)));

    const seatFlip = this.viewerSeat === 1 ? -1 : 1;

    if (this.screenMode === 'title') {
      const dist = Math.max(15.2, minDistForWidth * 1.12);
      this.desiredCamPos.set(
        Math.sin(this.titleAngle) * dist * 0.48,
        dist * 0.56,
        Math.cos(this.titleAngle) * dist * 0.78,
      );
      this.desiredLookAt.set(0, 0.25, -0.35);
    } else if (this.cameraPreset === 'top') {
      const dist = Math.max(12.6, minDistForWidth * 1.02);
      this.desiredCamPos.set(0, dist * 1.08, seatFlip * 1.35);
      this.desiredLookAt.set(0, 0.35, 0);
    } else {
      const isPortrait = aspect < 0.82;
      const dist = isPortrait
        ? minDistForWidth * 0.86
        : Math.max(11.0, minDistForWidth * 0.96);
      const elev = isPortrait ? 0.98 : 0.74;
      const zMul = isPortrait ? 0.56 : 0.68;
      this.desiredCamPos.set(0, dist * elev, seatFlip * dist * zMul);
      this.desiredLookAt.set(0, isPortrait ? 0.15 : 0.32, 0);
    }

    if (instant) {
      this.camera.position.copy(this.desiredCamPos);
      this.currentLookAt.copy(this.desiredLookAt);
      this.camera.lookAt(this.currentLookAt);
      this.camera.updateMatrixWorld();
    }
  }

  private processNextStep(): void {
    const step = this.stepQueue.shift();
    if (!step) {
      // Wait for all flying stones (captures, Quan, endgame sweeps) to land before snapping state
      if (this.flyingStones.length > 0) {
        this.activeTimer = 0.05;
        return;
      }
      this.animPlaying = false;
      if (this.pendingFinalState) {
        const final = this.pendingFinalState;
        this.pendingFinalState = null;
        this.syncState(final);
      }
      this.callbacks.onAnimationComplete();
      return;
    }

    const screen =
      step.type === 'capture'
        ? this.projectPitCenterToScreen(step.capturePit)
        : step.type === 'reseed'
          ? this.projectPitCenterToScreen(step.targetPits[Math.floor(step.targetPits.length / 2)] ?? 2)
          : null;

    this.callbacks.onAnimationEvent(step, screen);

    switch (step.type) {
      case 'pickup': {
        this.visualDan[step.pitIndex] = 0;
        const center = getPitCenter(step.pitIndex);
        this.spawnShockwave(
          new THREE.Vector3(center.x, BOARD_TOP_Y + 0.08, center.z),
          0xffe291,
          1.45,
        );
        // Move pebbles from pit into dedicated handMeshes so >=12-stone wraps never overwrite them
        const list = this.pitDanMeshes[step.pitIndex];
        this.pitDanMeshes[step.pitIndex] = [];
        list.forEach((m, idx) => {
          m.position.y = BOARD_TOP_Y + 0.62 + Math.min(idx, 5) * 0.05;
          this.handMeshes.push(m);
        });
        this.activeTimer = step.reason === 'chain' ? 0.24 : 0.18;
        break;
      }

      case 'drop': {
        const stone =
          this.handMeshes.pop() ?? this.createDanMesh(step.toPit * 13 + step.resultingDan);
        if (!stone.parent) {
          const fc = getPitCenter(step.fromPit);
          stone.position.set(fc.x, BOARD_TOP_Y + 0.55, fc.z);
          this.scene.add(stone);
        }

        const toList = this.pitDanMeshes[step.toPit];
        const slotIdx = toList.length;
        toList.push(stone);
        this.visualDan[step.toPit] = toList.length;

        const targetCenter = getPitCenter(step.toPit);
        const off = getPebbleSlotOffset(step.toPit, slotIdx);
        const endPos = new THREE.Vector3(
          targetCenter.x + off.x,
          BOARD_TOP_Y + 0.03 + off.y,
          targetCenter.z + off.z,
        );

        const dist = stone.position.distanceTo(endPos);
        const isQuanTarget = step.toPit === 5 || step.toPit === 11;
        this.flyingStones.push({
          mesh: stone,
          start: stone.position.clone(),
          end: endPos,
          arcHeight: Math.min(1.9, 0.75 + dist * 0.16),
          elapsed: 0,
          duration: 0.2,
          spinAxis: new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize(),
          spinSpeed: 8 + Math.random() * 5,
          isQuan: false,
          onLand: () => {
            this.spawnParticles(endPos, isQuanTarget ? 6 : 3, this.theme.sparkColor, 1.8);
            this.spawnShockwave(
              new THREE.Vector3(targetCenter.x, BOARD_TOP_Y + 0.08, targetCenter.z),
              this.theme.sparkColor,
              1.1,
            );
          },
        });
        this.activeTimer = 0.135;
        break;
      }

      case 'capture': {
        const capCenter = getPitCenter(step.capturePit);
        const trayCenter = getScoreTrayCenter(step.player);

        // Heavy juicy feedback on Mandarin Quan capture!
        if (step.quanTaken) {
          this.hitstopTimer = 0.065;
          this.trauma = Math.min(1, this.trauma + 0.48);
          this.spawnParticles(
            new THREE.Vector3(capCenter.x, BOARD_TOP_Y + 0.45, capCenter.z),
            36,
            0xffe066,
            5.8,
          );
          this.spawnShockwave(
            new THREE.Vector3(capCenter.x, BOARD_TOP_Y + 0.1, capCenter.z),
            0xffd24d,
            3.2,
          );
        } else {
          this.trauma = Math.min(1, this.trauma + 0.18);
          this.spawnParticles(
            new THREE.Vector3(capCenter.x, BOARD_TOP_Y + 0.25, capCenter.z),
            16,
            this.theme.sparkColor,
            3.4,
          );
          this.spawnShockwave(
            new THREE.Vector3(capCenter.x, BOARD_TOP_Y + 0.09, capCenter.z),
            0xffe485,
            2.1,
          );
        }

        // Fly Quan stone dramatically to player's score tray
        if (step.quanTaken && this.pitQuanMeshes[step.capturePit]) {
          const qMesh = this.pitQuanMeshes[step.capturePit]!;
          this.pitQuanMeshes[step.capturePit] = null;
          this.visualQuan[step.capturePit] = false;
          const endPos = new THREE.Vector3(
            trayCenter.x + (Math.random() - 0.5) * 0.4,
            trayCenter.y + 0.18,
            trayCenter.z + (Math.random() - 0.5) * 0.4,
          );
          this.flyingStones.push({
            mesh: qMesh,
            start: qMesh.position.clone(),
            end: endPos,
            arcHeight: 2.8,
            elapsed: 0,
            duration: 0.48,
            spinAxis: new THREE.Vector3(0.3, 1, 0.2).normalize(),
            spinSpeed: 6,
            isQuan: true,
            onLand: () => {
              this.spawnParticles(endPos, 20, 0xffe066, 3.6);
            },
          });
        }

        // Fly captured dân pebbles to player's score tray
        const list = this.pitDanMeshes[step.capturePit];
        this.visualDan[step.capturePit] = 0;
        let idx = 0;
        while (list.length > 0) {
          const m = list.pop()!;
          this.trayMeshes[step.player].push(m);
          const sIdx = this.trayMeshes[step.player].length - 1;
          const layer = Math.floor((sIdx % 28) / 10);
          const a = (sIdx % 10) * 0.65 + layer * 0.4;
          const r = sIdx % 10 === 0 ? 0 : 0.34 + (sIdx % 3) * 0.14;
          const endPos = new THREE.Vector3(
            trayCenter.x + Math.cos(a) * r,
            trayCenter.y + layer * 0.16 - 0.06,
            trayCenter.z + Math.sin(a) * r,
          );
          this.flyingStones.push({
            mesh: m,
            start: m.position.clone(),
            end: endPos,
            arcHeight: 1.65 + (idx % 4) * 0.18,
            elapsed: 0,
            duration: 0.36 + Math.min(0.2, idx * 0.025),
            spinAxis: new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize(),
            spinSpeed: 10,
            isQuan: false,
          });
          idx += 1;
        }

        this.activeTimer = step.quanTaken ? 0.56 : 0.36;
        break;
      }

      case 'reseed': {
        const trayPos = getScoreTrayCenter(step.player);
        step.targetPits.forEach((pitIdx, i) => {
          const m = this.trayMeshes[step.player].pop() ?? this.createDanMesh(pitIdx * 19 + i);
          if (!m.parent) {
            m.position.copy(trayPos);
            this.scene.add(m);
          }
          const targetC = getPitCenter(pitIdx);
          const endPos = new THREE.Vector3(targetC.x, BOARD_TOP_Y + 0.04, targetC.z);
          this.pitDanMeshes[pitIdx].push(m);
          this.visualDan[pitIdx] = this.pitDanMeshes[pitIdx].length;
          this.flyingStones.push({
            mesh: m,
            start: m.position.clone(),
            end: endPos,
            arcHeight: 1.8,
            elapsed: -i * 0.06,
            duration: 0.34,
            spinAxis: new THREE.Vector3(0, 1, 0),
            spinSpeed: 7,
            isQuan: false,
            onLand: () => {
              this.spawnShockwave(
                new THREE.Vector3(targetC.x, BOARD_TOP_Y + 0.08, targetC.z),
                0x6cf2c2,
                1.4,
              );
            },
          });
        });
        this.activeTimer = 0.65;
        break;
      }

      case 'sweep': {
        const trayPos = getScoreTrayCenter(step.player);
        const list = this.pitDanMeshes[step.pitIndex];
        this.visualDan[step.pitIndex] = 0;
        while (list.length > 0) {
          const m = list.pop()!;
          this.trayMeshes[step.player].push(m);
          const endPos = new THREE.Vector3(
            trayPos.x + (Math.random() - 0.5) * 0.65,
            trayPos.y + 0.12,
            trayPos.z + (Math.random() - 0.5) * 0.65,
          );
          this.flyingStones.push({
            mesh: m,
            start: m.position.clone(),
            end: endPos,
            arcHeight: 1.5,
            elapsed: 0,
            duration: 0.32,
            spinAxis: new THREE.Vector3(0, 1, 0.3).normalize(),
            spinSpeed: 9,
            isQuan: false,
          });
        }
        this.activeTimer = 0.12;
        break;
      }

      case 'gameover': {
        this.spawnCelebrationBurst();
        this.activeTimer = 0.85;
        break;
      }
    }
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.updateCameraTargets(true);
  }

  private raycastPit(clientX: number, clientY: number): number | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.board.hitTargets, false);
    if (hits.length > 0 && typeof hits[0].object.userData?.pitIndex === 'number') {
      return hits[0].object.userData.pitIndex;
    }
    return null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.screenMode !== 'playing') return;
    const pit = this.raycastPit(e.clientX, e.clientY);
    this.pointerDownPos = { x: e.clientX, y: e.clientY, pit };
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.screenMode !== 'playing') return;
    const now = performance.now();
    if (now - this.lastHoverRaycast < 45) return;
    this.lastHoverRaycast = now;

    const pit = this.raycastPit(e.clientX, e.clientY);
    if (pit !== this.hoveredPit) {
      this.hoveredPit = pit;
      this.renderer.domElement.style.cursor =
        pit !== null && this.validPitSet.has(pit) ? 'pointer' : 'default';
      this.updateHighlightRings();
      this.callbacks.onPitHover(pit);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.screenMode !== 'playing' || !this.pointerDownPos) {
      this.pointerDownPos = null;
      return;
    }
    const { x, y, pit } = this.pointerDownPos;
    this.pointerDownPos = null;

    if (pit === null) return;
    const dx = e.clientX - x;
    const dy = e.clientY - y;
    if (Math.abs(dx) >= 30 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      this.callbacks.onPitSwipe(pit, dx > 0 ? 'right' : 'left');
    } else {
      this.callbacks.onPitTap(pit);
    }
  };

  private handlePointerLeave = (): void => {
    if (this.hoveredPit !== null) {
      this.hoveredPit = null;
      this.updateHighlightRings();
      this.callbacks.onPitHover(null);
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    // Hitstop pauses flying/step sim slightly for tactile Quan capture punch
    let simDt = dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      simDt = 0;
    }

    // 1. Slow graceful camera orbit on Title Screen
    if (this.screenMode === 'title') {
      this.titleAngle += dt * 0.16;
      this.updateCameraTargets(false);
    }

    // Smooth camera damping
    const camLambda = this.screenMode === 'title' ? 2.4 : 6.0;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, camLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, camLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, camLambda, dt);
    this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, this.desiredLookAt.x, camLambda, dt);
    this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, this.desiredLookAt.y, camLambda, dt);
    this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, this.desiredLookAt.z, camLambda, dt);

    // Trauma camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.trauma > 0.001) {
      const mag = this.trauma * this.trauma * 0.28;
      shakeX = (Math.random() - 0.5) * mag;
      shakeY = (Math.random() - 0.5) * mag;
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
    }

    this.camera.lookAt(
      this.currentLookAt.x + shakeX,
      this.currentLookAt.y + shakeY,
      this.currentLookAt.z,
    );

    // 2. Step animation sequencer
    if (this.animPlaying && simDt > 0) {
      this.activeTimer -= simDt;
      if (this.activeTimer <= 0) {
        this.processNextStep();
      }
    }

    // 3. Flying stone Bezier arc updates
    for (let i = this.flyingStones.length - 1; i >= 0; i--) {
      const fs = this.flyingStones[i];
      fs.elapsed += simDt;
      if (fs.elapsed < 0) continue;

      const t = Math.min(1, fs.elapsed / fs.duration);
      const ease = 1 - Math.pow(1 - t, 2.2);
      fs.mesh.position.lerpVectors(fs.start, fs.end, ease);
      const arc = Math.sin(t * Math.PI) * fs.arcHeight;
      fs.mesh.position.y += arc;
      fs.mesh.rotateOnAxis(fs.spinAxis, fs.spinSpeed * simDt);

      // Subtle squash-and-stretch on take-off & landing
      if (!fs.isQuan) {
        const stretch = 1 + Math.sin(t * Math.PI) * 0.14;
        fs.mesh.scale.set(0.96 / Math.sqrt(stretch), stretch, 0.96 / Math.sqrt(stretch));
      }

      if (t >= 1) {
        fs.mesh.position.copy(fs.end);
        if (!fs.isQuan) {
          fs.mesh.scale.setScalar(0.96);
          fs.mesh.rotation.set(0, fs.mesh.rotation.y, 0);
        } else {
          fs.mesh.rotation.set(0, 0, 0);
          fs.mesh.scale.setScalar(0.88);
        }
        fs.onLand?.();
        this.flyingStones.splice(i, 1);
      }
    }

    // 4. Pooled burst particles (zero GC)
    let dirtyParticles = false;
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      const p = this.burstPool[i];
      if (!p.active) continue;
      dirtyParticles = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.burstInstanced.setMatrixAt(i, _mat4);
        continue;
      }
      p.vel.y -= 9.8 * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < PIT_FLOOR_Y) {
        p.pos.y = PIT_FLOOR_Y;
        p.vel.y *= -0.35;
        p.vel.x *= 0.7;
        p.vel.z *= 0.7;
      }
      p.rot.x += dt * 4.5;
      p.rot.y += dt * 3.8;
      const s = p.scale * (1 - p.life / p.maxLife);
      _euler.set(p.rot.x, p.rot.y, p.rot.z);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);
      _mat4.compose(p.pos, _quat, _scale);
      this.burstInstanced.setMatrixAt(i, _mat4);
    }
    if (dirtyParticles) {
      this.burstInstanced.instanceMatrix.needsUpdate = true;
    }

    // 5. Shockwave rings
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.elapsed += dt;
      const t = sw.elapsed / sw.duration;
      if (t >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      sw.mesh.scale.setScalar(0.35 + ease * sw.maxScale);
      sw.mat.opacity = (1 - t) * 0.78;
    }

    // 6. Ambient courtyard drifting petals
    const timeSec = now * 0.001;
    for (let i = 0; i < AMBIENT_PETAL_COUNT; i++) {
      const pet = this.petals[i];
      pet.pos.x += (pet.vel.x + Math.sin(timeSec + pet.phase) * 0.25) * dt;
      pet.pos.y += pet.vel.y * dt;
      pet.pos.z += (pet.vel.z + Math.cos(timeSec * 0.8 + pet.phase) * 0.2) * dt;
      pet.rot.x += pet.rotSpeed.x * dt;
      pet.rot.y += pet.rotSpeed.y * dt;
      pet.rot.z += pet.rotSpeed.z * dt;

      if (pet.pos.y < 0.1 || pet.pos.x > 11) {
        pet.pos.set(-10 + Math.random() * 8, 5.5 + Math.random() * 2.5, (Math.random() - 0.5) * 11);
      }
      _quat.setFromEuler(pet.rot);
      _scale.set(pet.scale, pet.scale, pet.scale);
      _mat4.compose(pet.pos, _quat, _scale);
      this.petalInstanced.setMatrixAt(i, _mat4);
    }
    this.petalInstanced.instanceMatrix.needsUpdate = true;

    // 7. Gentle idle sway on Quan stones for subtle living presence
    for (const q of this.pitQuanMeshes) {
      if (q) {
        q.rotation.y = Math.sin(timeSec * 0.8) * 0.08;
      }
    }

    // 8. Project pit count badge anchors at ~20Hz
    this.badgeUpdateAccum += dt;
    if (this.callbacks.onPitBadgeRefsUpdate && this.badgeUpdateAccum >= 0.04) {
      this.refreshBadgePositions();
    }

    // Render frame
    this.renderer.render(this.scene, this.camera);

    // Paced loop on software WebGL; smooth 60Hz rAF on GPUs
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);

    this.clearPreviewArc();
    this.board.dispose();
    this.textures.dispose();
    this.danGeo.dispose();
    for (const m of this.danMaterials) m.dispose();
    this.previewArcMat.dispose();
    this.previewArrowMat.dispose();
    this.burstInstanced.geometry.dispose();
    (this.burstInstanced.material as THREE.Material).dispose();
    this.petalInstanced.geometry.dispose();
    for (const sw of this.shockwaves) {
      sw.mat.dispose();
    }
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
    // Keep TS happy about _v3c unused warning
    void _v3c;
  }
}
