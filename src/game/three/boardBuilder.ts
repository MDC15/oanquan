import * as THREE from 'three';
import type { BoardThemeConfig } from './themes';
import type { ProceduralTextureSet } from './textures';

export const PIT_PITCH = 1.7;
export const ROW_Z = 0.95;
export const QUAN_X = 5.05;
export const BOARD_BASE_Y = 0.02;
export const BOARD_TOP_Y = 0.66;
export const PIT_FLOOR_Y = 0.42;

export function getPitCenter(pitIndex: number): THREE.Vector3 {
  if (pitIndex >= 0 && pitIndex <= 4) {
    return new THREE.Vector3((pitIndex - 2) * PIT_PITCH, PIT_FLOOR_Y, ROW_Z);
  }
  if (pitIndex === 5) {
    return new THREE.Vector3(QUAN_X, PIT_FLOOR_Y, 0);
  }
  if (pitIndex >= 6 && pitIndex <= 10) {
    return new THREE.Vector3((8 - pitIndex) * PIT_PITCH, PIT_FLOOR_Y, -ROW_Z);
  }
  return new THREE.Vector3(-QUAN_X, PIT_FLOOR_Y, 0);
}

export function getPitBadgeAnchor(pitIndex: number): THREE.Vector3 {
  const c = getPitCenter(pitIndex);
  if (pitIndex === 5) return new THREE.Vector3(c.x + 0.16, BOARD_TOP_Y + 0.14, c.z + 1.68);
  if (pitIndex === 11) return new THREE.Vector3(c.x - 0.16, BOARD_TOP_Y + 0.14, c.z + 1.68);
  if (pitIndex <= 4) return new THREE.Vector3(c.x, BOARD_TOP_Y + 0.12, c.z + 0.96);
  return new THREE.Vector3(c.x, BOARD_TOP_Y + 0.12, c.z - 0.98);
}

export function getScoreTrayCenter(player: 0 | 1): THREE.Vector3 {
  return player === 0
    ? new THREE.Vector3(4.1, 0.22, 3.65)
    : new THREE.Vector3(-4.1, 0.22, -3.65);
}

export function createDanPebbleGeometry(): THREE.BufferGeometry {
  // Sculpted river stone ovoid via LatheGeometry (smooth flattened pebble)
  const pts: THREE.Vector2[] = [];
  const segs = 10;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const angle = (t - 0.5) * Math.PI;
    const r = Math.max(0.004, Math.cos(angle) * 0.215);
    const y = Math.sin(angle) * 0.125 + 0.125; // bottom-center pivot at y=0
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.scale(1.12, 0.95, 0.92);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 5-part heirloom carved Mandarin (Quan) seal stone!
 * Bottom-center pivot sits flush at y = 0.
 */
export function createQuanStoneGroup(theme: BoardThemeConfig): {
  group: THREE.Group;
  materials: {
    body: THREE.MeshPhysicalMaterial;
    crown: THREE.MeshStandardMaterial;
    base: THREE.MeshStandardMaterial;
  };
} {
  const group = new THREE.Group();

  const baseMat = new THREE.MeshStandardMaterial({
    color: theme.quanBaseColor,
    roughness: 0.62,
    metalness: 0.08,
  });
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: theme.quanBodyColor,
    roughness: 0.18,
    metalness: 0.05,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const crownMat = new THREE.MeshStandardMaterial({
    color: theme.quanCrownColor,
    roughness: 0.22,
    metalness: 0.92,
  });

  // 1. Stepped pedestal base
  const pedGeo = new THREE.CylinderGeometry(0.46, 0.52, 0.14, 16);
  const ped = new THREE.Mesh(pedGeo, baseMat);
  ped.position.y = 0.07;
  ped.castShadow = true;
  ped.receiveShadow = true;
  group.add(ped);

  // 2. Sculpted fluted jade body (LatheGeometry)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.14),
    new THREE.Vector2(0.43, 0.14),
    new THREE.Vector2(0.48, 0.28),
    new THREE.Vector2(0.41, 0.48),
    new THREE.Vector2(0.45, 0.62),
    new THREE.Vector2(0.35, 0.72),
    new THREE.Vector2(0.22, 0.77),
    new THREE.Vector2(0.01, 0.78),
  ];
  const bodyGeo = new THREE.LatheGeometry(profile, 24);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 3. Lower brushed-gold collar ring
  const collarGeo = new THREE.TorusGeometry(0.43, 0.036, 12, 24);
  collarGeo.rotateX(Math.PI / 2);
  const collar = new THREE.Mesh(collarGeo, crownMat);
  collar.position.y = 0.18;
  collar.castShadow = true;
  group.add(collar);

  // 4. Upper royal seal belt ring
  const beltGeo = new THREE.TorusGeometry(0.42, 0.032, 12, 24);
  beltGeo.rotateX(Math.PI / 2);
  const belt = new THREE.Mesh(beltGeo, crownMat);
  belt.position.y = 0.61;
  belt.castShadow = true;
  group.add(belt);

  // 5. Top gilded crown finial pearl
  const finialStem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.09, 14), crownMat);
  finialStem.position.y = 0.79;
  finialStem.castShadow = true;
  group.add(finialStem);

  const finialBall = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), crownMat);
  finialBall.position.y = 0.89;
  finialBall.castShadow = true;
  group.add(finialBall);

  return {
    group,
    materials: { body: bodyMat, crown: crownMat, base: baseMat },
  };
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function createCapsuleBoardShape(rectW: number, totalH: number): THREE.Shape {
  const r = totalH / 2;
  const hw = rectW / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw, -r);
  s.lineTo(hw, -r);
  s.absarc(hw, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-hw, r);
  s.absarc(-hw, 0, r, Math.PI / 2, (Math.PI * 3) / 2, false);
  return s;
}

/**
 * Compute organic pebble resting offsets inside a pit so stones nest naturally
 * in layers without z-fighting or looking like rigid grids.
 */
export function getPebbleSlotOffset(pitIndex: number, stoneIdx: number): THREE.Vector3 {
  const isQuan = pitIndex === 5 || pitIndex === 11;
  const maxPerLayer = isQuan ? 11 : 7;
  const layer = Math.floor(stoneIdx / maxPerLayer);
  const idx = stoneIdx % maxPerLayer;

  if (idx === 0 && !isQuan && layer === 0) {
    return new THREE.Vector3(0.02, layer * 0.16, -0.02);
  }

  const ringIdx = isQuan ? idx : idx - 1;
  const ringCount = isQuan ? Math.min(maxPerLayer, 10) : Math.min(6, maxPerLayer - 1);
  const angle = (ringIdx / Math.max(1, ringCount)) * Math.PI * 2 + layer * 0.55 + pitIndex * 0.37;
  const baseRadius = isQuan ? 0.56 - layer * 0.08 : 0.38 - layer * 0.06;
  const jitter = ((stoneIdx * 73 + pitIndex * 19) % 11) / 100 - 0.05;
  const r = Math.max(0.14, baseRadius + jitter);

  const rx = isQuan ? r * 0.85 : r;
  const rz = isQuan ? r * 1.35 : r;
  // Offset slightly outward in Quan alcoves so dân pebbles surround the Quan gracefully
  const xBias = pitIndex === 5 ? 0.08 : pitIndex === 11 ? -0.08 : 0;

  return new THREE.Vector3(
    Math.cos(angle) * rx + xBias,
    layer * 0.155,
    Math.sin(angle) * rz,
  );
}

export interface BoardAssembly {
  root: THREE.Group;
  hitTargets: THREE.Mesh[];
  highlightRings: THREE.Mesh[];
  opponentRing: THREE.Mesh;
  woodMat: THREE.MeshPhysicalMaterial;
  wellMat: THREE.MeshStandardMaterial;
  metalMat: THREE.MeshStandardMaterial;
  lotusMat: THREE.MeshStandardMaterial;
  floorMat: THREE.MeshStandardMaterial;
  matMeshMat: THREE.MeshStandardMaterial;
  trayMat: THREE.MeshStandardMaterial;
  petalMat: THREE.MeshStandardMaterial;
  updateTextures: (textures: ProceduralTextureSet, theme: BoardThemeConfig) => void;
  dispose: () => void;
}

export function buildCourtyardAndBoard(
  theme: BoardThemeConfig,
  textures: ProceduralTextureSet,
): BoardAssembly {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Shared PBR Materials
  const woodMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      bumpScale: 0.025,
      roughness: theme.boardRoughness,
      metalness: theme.boardMetalness,
      clearcoat: theme.boardClearcoat,
      clearcoatRoughness: 0.18,
    }),
  );

  const wellMat = track(
    new THREE.MeshStandardMaterial({
      color: theme.wellBaseHex,
      roughness: 0.62,
      metalness: 0.06,
    }),
  );

  const metalMat = track(
    new THREE.MeshStandardMaterial({
      color: theme.rimMetalColor,
      roughness: theme.rimMetalRoughness,
      metalness: theme.rimMetalMetalness,
    }),
  );

  const lotusMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.lotusMap,
      roughness: 0.48,
      metalness: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.floorMap,
      bumpMap: textures.floorBump,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );

  const matMeshMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.matMap,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  const trayMat = track(
    new THREE.MeshStandardMaterial({
      color: theme.boardBaseHex,
      roughness: 0.4,
      metalness: 0.1,
    }),
  );

  const petalMat = track(
    new THREE.MeshStandardMaterial({
      color: theme.petalColor,
      roughness: 0.65,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  // 1. Courtyard Stone Terrace (natural outdoor floor fading into horizon fog)
  const floorGeo = track(new THREE.PlaneGeometry(56, 56));
  floorGeo.rotateX(-Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  // 2. Woven Bamboo / Silk Table Runner Mat directly under the board
  const matGeo = track(new THREE.BoxGeometry(14.8, 0.035, 6.2));
  const matMesh = new THREE.Mesh(matGeo, matMeshMat);
  matMesh.position.y = 0.02;
  matMesh.receiveShadow = true;
  root.add(matMesh);

  // Soft contact shadow directly under the board deck
  const shadowPlaneGeo = track(new THREE.PlaneGeometry(14.2, 5.8));
  shadowPlaneGeo.rotateX(-Math.PI / 2);
  const shadowPlaneMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  const boardShadow = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
  boardShadow.position.y = 0.042;
  root.add(boardShadow);

  // 3. Board Pedestal Feet (4 sculpted low bracket feet sitting flush on mat y=0.037)
  const footGeo = track(new THREE.CylinderGeometry(0.45, 0.58, 0.2, 16));
  const footPositions: Array<[number, number]> = [
    [-4.3, -1.65],
    [4.3, -1.65],
    [-4.3, 1.65],
    [4.3, 1.65],
  ];
  for (const [fx, fz] of footPositions) {
    const foot = new THREE.Mesh(footGeo, metalMat);
    foot.position.set(fx, 0.137, fz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    root.add(foot);
  }

  // 4. Main Heirloom Board Capsule Body (ExtrudeGeometry with smooth bevels!)
  const boardShape = createCapsuleBoardShape(8.7, 4.45);
  const boardGeo = track(
    new THREE.ExtrudeGeometry(boardShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.1,
      bevelSegments: 4,
      curveSegments: 28,
    }),
  );
  boardGeo.rotateX(-Math.PI / 2);
  const boardMesh = new THREE.Mesh(boardGeo, woodMat);
  boardMesh.position.y = 0.24;
  boardMesh.castShadow = true;
  boardMesh.receiveShadow = true;
  root.add(boardMesh);

  // Subtle decorative brass rail running around the outer deck perimeter
  const rimCurveShape = createCapsuleBoardShape(8.62, 4.34);
  const rimHole = createCapsuleBoardShape(8.56, 4.2);
  rimCurveShape.holes.push(rimHole);
  const outerRimGeo = track(
    new THREE.ExtrudeGeometry(rimCurveShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 28,
    }),
  );
  outerRimGeo.rotateX(-Math.PI / 2);
  const outerRim = new THREE.Mesh(outerRimGeo, metalMat);
  outerRim.position.y = BOARD_TOP_Y - 0.012;
  outerRim.castShadow = false;
  outerRim.receiveShadow = true;
  root.add(outerRim);

  // Central divider molding ridge separating Player 0 and Player 1 rows
  const dividerGeo = track(new THREE.BoxGeometry(8.3, 0.06, 0.11));
  const divider = new THREE.Mesh(dividerGeo, metalMat);
  divider.position.set(0, BOARD_TOP_Y + 0.01, 0);
  divider.receiveShadow = true;
  root.add(divider);

  // 5. Recessed Sculpted Pits (10 Dân + 2 Semicircular Quan) + Invisible Hit Targets + Glow Rings
  const hitTargets: THREE.Mesh[] = [];
  const highlightRings: THREE.Mesh[] = [];

  const hitMat = track(
    new THREE.MeshBasicMaterial({
      visible: false,
    }),
  );

  // Shared Dân well geometries
  const danFloorGeo = track(new THREE.CylinderGeometry(0.67, 0.64, 0.04, 28));
  const danRimGeo = track(new THREE.TorusGeometry(0.69, 0.042, 12, 32));
  danRimGeo.rotateX(Math.PI / 2);
  const danHighlightGeo = track(new THREE.RingGeometry(0.7, 0.81, 36));
  danHighlightGeo.rotateX(-Math.PI / 2);
  const danHitGeo = track(new THREE.CylinderGeometry(0.82, 0.82, 0.65, 16));

  // Shared Quan alcove geometries
  const createQuanHalfShape = (radius: number) => {
    const s = new THREE.Shape();
    s.moveTo(0, -radius);
    s.absarc(0, 0, radius, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(0, -radius);
    return s;
  };
  const quanFloorGeo = track(
    new THREE.ExtrudeGeometry(createQuanHalfShape(1.52), {
      depth: 0.03,
      bevelEnabled: false,
      curveSegments: 28,
    }),
  );
  quanFloorGeo.rotateX(-Math.PI / 2);

  // Build Quan rim as a crisp semicircular TubeGeometry arch (never fills solidly!)
  const quanArchPts: THREE.Vector3[] = [];
  const archSegs = 28;
  for (let i = 0; i <= archSegs; i++) {
    const a = -Math.PI / 2 + (i / archSegs) * Math.PI;
    quanArchPts.push(new THREE.Vector3(Math.cos(a) * 1.54, 0, Math.sin(a) * 1.54));
  }
  const quanArchCurve = new THREE.CatmullRomCurve3(quanArchPts);
  const quanRimGeo = track(new THREE.TubeGeometry(quanArchCurve, 32, 0.055, 10, false));
  const quanBarGeo = track(new THREE.BoxGeometry(0.09, 0.09, 3.12));

  const quanHighlightGeo = track(new THREE.RingGeometry(1.02, 1.15, 36));
  quanHighlightGeo.rotateX(-Math.PI / 2);
  const quanHitGeo = track(new THREE.CylinderGeometry(1.3, 1.3, 0.7, 16));

  const lotusDiscGeo = track(new THREE.CircleGeometry(0.82, 32));
  lotusDiscGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < 12; i++) {
    const center = getPitCenter(i);
    const isQuan = i === 5 || i === 11;

    if (!isQuan) {
      // Recessed well floor (offset slightly above board deck? No, sits as recessed lacquer bowl with raised rim)
      const bowl = new THREE.Mesh(danFloorGeo, wellMat);
      bowl.position.set(center.x, BOARD_TOP_Y - 0.005, center.z);
      bowl.receiveShadow = true;
      root.add(bowl);

      // Subtle inner carved wall collar
      const wallCollar = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.7, 0.67, 0.08, 28, 1, true)),
        woodMat,
      );
      wallCollar.position.set(center.x, BOARD_TOP_Y + 0.025, center.z);
      root.add(wallCollar);

      // Raised gilded rim molding
      const rim = new THREE.Mesh(danRimGeo, metalMat);
      rim.position.set(center.x, BOARD_TOP_Y + 0.05, center.z);
      rim.receiveShadow = true;
      root.add(rim);

      // Interactive highlight ring (invisible by default; colored per state)
      const hMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xffd56a,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const hRing = new THREE.Mesh(danHighlightGeo, hMat);
      hRing.position.set(center.x, BOARD_TOP_Y + 0.068, center.z);
      highlightRings.push(hRing);
      root.add(hRing);

      // Simplified invisible raycast hit proxy
      const hitMesh = new THREE.Mesh(danHitGeo, hitMat);
      hitMesh.position.set(center.x, BOARD_TOP_Y + 0.25, center.z);
      hitMesh.userData = { pitIndex: i };
      hitMesh.layers.set(1);
      hitTargets.push(hitMesh);
      root.add(hitMesh);
    } else {
      const sign = i === 5 ? 1 : -1;
      const baseX = sign * 4.25;

      const qFloor = new THREE.Mesh(quanFloorGeo, wellMat);
      qFloor.position.set(baseX, BOARD_TOP_Y - 0.004, 0);
      if (sign < 0) qFloor.rotation.y = Math.PI;
      qFloor.receiveShadow = true;
      root.add(qFloor);

      // Lotus medallion inlaid inside each Quan alcove!
      const lotus = new THREE.Mesh(lotusDiscGeo, lotusMat);
      lotus.position.set(center.x, BOARD_TOP_Y + 0.032, 0);
      lotus.receiveShadow = true;
      root.add(lotus);

      const qRim = new THREE.Mesh(quanRimGeo, metalMat);
      qRim.position.set(baseX, BOARD_TOP_Y + 0.048, 0);
      if (sign < 0) qRim.rotation.y = Math.PI;
      root.add(qRim);

      const qBar = new THREE.Mesh(quanBarGeo, metalMat);
      qBar.position.set(baseX, BOARD_TOP_Y + 0.048, 0);
      root.add(qBar);

      const hMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xffd56a,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const hRing = new THREE.Mesh(quanHighlightGeo, hMat);
      hRing.position.set(center.x, BOARD_TOP_Y + 0.068, 0);
      highlightRings.push(hRing);
      root.add(hRing);

      const hitMesh = new THREE.Mesh(quanHitGeo, hitMat);
      hitMesh.position.set(center.x, BOARD_TOP_Y + 0.25, 0);
      hitMesh.userData = { pitIndex: i };
      hitMesh.layers.set(1);
      hitTargets.push(hitMesh);
      root.add(hitMesh);
    }
  }

  // Opponent real-time cursor glow ring (online multiplayer)
  const oppRingGeo = track(new THREE.RingGeometry(0.75, 0.87, 36));
  oppRingGeo.rotateX(-Math.PI / 2);
  const oppRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff6e54,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const opponentRing = new THREE.Mesh(oppRingGeo, oppRingMat);
  opponentRing.position.y = BOARD_TOP_Y + 0.085;
  root.add(opponentRing);

  // 6. Side Score-Tray Lacquer Bowls (captured stones physically collect here, well clear of board!)
  const bowlProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.68, 0),
    new THREE.Vector2(0.84, 0.12),
    new THREE.Vector2(0.92, 0.3),
    new THREE.Vector2(0.85, 0.31),
    new THREE.Vector2(0.76, 0.14),
    new THREE.Vector2(0.01, 0.09),
  ];
  const scoreBowlGeo = track(new THREE.LatheGeometry(bowlProfile, 28));
  const scoreBowlRimGeo = track(new THREE.TorusGeometry(0.89, 0.028, 10, 28));
  scoreBowlRimGeo.rotateX(Math.PI / 2);

  for (const p of [0, 1] as Array<0 | 1>) {
    const pos = getScoreTrayCenter(p);
    const bowlGroup = new THREE.Group();
    const bowl = new THREE.Mesh(scoreBowlGeo, trayMat);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    bowlGroup.add(bowl);

    const rim = new THREE.Mesh(scoreBowlRimGeo, metalMat);
    rim.position.y = 0.3;
    bowlGroup.add(rim);

    // Contact shadow disc
    const cShad = new THREE.Mesh(
      track(new THREE.CircleGeometry(1.02, 24)).rotateX(-Math.PI / 2),
      shadowPlaneMat,
    );
    cShad.position.y = 0.018;
    bowlGroup.add(cShad);

    bowlGroup.position.set(pos.x, 0.038, pos.z);
    root.add(bowlGroup);
  }

  // 7. Courtyard Storytelling Vignette Props (far rear corners, never obstructing the board!)
  const celadonMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x7ba89b,
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    }),
  );

  // Handcrafted Vietnamese celadon teapot + 2 small tea cups
  const teaGroup = new THREE.Group();
  const potProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.42, 0),
    new THREE.Vector2(0.58, 0.28),
    new THREE.Vector2(0.52, 0.56),
    new THREE.Vector2(0.32, 0.68),
    new THREE.Vector2(0.28, 0.72),
    new THREE.Vector2(0.01, 0.72),
  ];
  const potBody = new THREE.Mesh(track(new THREE.LatheGeometry(potProfile, 22)), celadonMat);
  potBody.castShadow = true;
  teaGroup.add(potBody);

  const lidKnob = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 14, 12)), metalMat);
  lidKnob.position.y = 0.81;
  teaGroup.add(lidKnob);

  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.42, 0.26, 0),
    new THREE.Vector3(0.75, 0.36, 0),
    new THREE.Vector3(0.84, 0.62, 0),
  ]);
  const spout = new THREE.Mesh(track(new THREE.TubeGeometry(spoutCurve, 12, 0.075, 10, false)), celadonMat);
  spout.castShadow = true;
  teaGroup.add(spout);

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.38, 0.58, 0),
    new THREE.Vector3(-0.78, 0.48, 0),
    new THREE.Vector3(-0.76, 0.18, 0),
    new THREE.Vector3(-0.46, 0.18, 0),
  ]);
  const handle = new THREE.Mesh(track(new THREE.TubeGeometry(handleCurve, 14, 0.055, 8, false)), celadonMat);
  handle.castShadow = true;
  teaGroup.add(handle);

  const cupProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.18, 0),
    new THREE.Vector2(0.24, 0.22),
    new THREE.Vector2(0.21, 0.22),
    new THREE.Vector2(0.15, 0.04),
    new THREE.Vector2(0.01, 0.04),
  ];
  const cupGeo = track(new THREE.LatheGeometry(cupProfile, 16));
  const cup1 = new THREE.Mesh(cupGeo, celadonMat);
  cup1.position.set(1.05, 0, 0.38);
  cup1.castShadow = true;
  teaGroup.add(cup1);

  const cup2 = new THREE.Mesh(cupGeo, celadonMat);
  cup2.position.set(0.8, 0, 0.92);
  cup2.castShadow = true;
  teaGroup.add(cup2);

  // Small wooden serving coaster under tea set
  const coaster = new THREE.Mesh(track(new THREE.CylinderGeometry(1.5, 1.56, 0.06, 24)), woodMat);
  coaster.position.set(0.32, 0.03, 0.25);
  coaster.receiveShadow = true;
  teaGroup.add(coaster);

  teaGroup.position.set(7.6, 0.0, -4.6);
  teaGroup.rotation.y = -0.5;
  root.add(teaGroup);

  // Distant decorative bamboo planters framing the outdoor horizon
  const bambooMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4f7c46,
      roughness: 0.65,
      metalness: 0.02,
    }),
  );
  const planterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c4738,
      roughness: 0.85,
      metalness: 0.04,
    }),
  );
  const planterGeo = track(new THREE.CylinderGeometry(1.15, 0.85, 1.3, 18));
  const culmGeo = track(new THREE.CylinderGeometry(0.085, 0.105, 4.6, 10));
  const leafGeo = track(new THREE.ConeGeometry(0.14, 0.72, 4));
  leafGeo.scale(1, 1, 0.22);

  const planterCoords: Array<[number, number]> = [
    [-9.8, -6.5],
    [10.2, -6.8],
  ];
  for (const [px, pz] of planterCoords) {
    const pGroup = new THREE.Group();
    const pot = new THREE.Mesh(planterGeo, planterMat);
    pot.position.y = 0.65;
    pot.castShadow = true;
    pot.receiveShadow = true;
    pGroup.add(pot);

    for (let c = 0; c < 4; c++) {
      const a = (c / 4) * Math.PI * 2 + 0.3;
      const culm = new THREE.Mesh(culmGeo, bambooMat);
      culm.position.set(Math.cos(a) * 0.35, 3.1 + (c % 2) * 0.4, Math.sin(a) * 0.35);
      culm.rotation.z = (c - 1.5) * 0.05;
      culm.castShadow = true;
      pGroup.add(culm);

      // Leaf clusters along upper culm
      for (let l = 0; l < 4; l++) {
        const leaf = new THREE.Mesh(leafGeo, bambooMat);
        leaf.position.set(
          Math.cos(a) * 0.35 + Math.cos(a + l * 1.4) * 0.32,
          3.4 + l * 0.55,
          Math.sin(a) * 0.35 + Math.sin(a + l * 1.4) * 0.32,
        );
        leaf.rotation.set(0.7, a + l * 1.4, 0.8);
        pGroup.add(leaf);
      }
    }

    pGroup.position.set(px, 0, pz);
    root.add(pGroup);
  }

  return {
    root,
    hitTargets,
    highlightRings,
    opponentRing,
    woodMat,
    wellMat,
    metalMat,
    lotusMat,
    floorMat,
    matMeshMat,
    trayMat,
    petalMat,
    updateTextures: (nextTex, nextTheme) => {
      woodMat.map = nextTex.woodMap;
      woodMat.bumpMap = nextTex.woodBump;
      woodMat.roughness = nextTheme.boardRoughness;
      woodMat.metalness = nextTheme.boardMetalness;
      woodMat.clearcoat = nextTheme.boardClearcoat;
      woodMat.needsUpdate = true;

      wellMat.color.set(nextTheme.wellBaseHex);
      metalMat.color.setHex(nextTheme.rimMetalColor);
      metalMat.roughness = nextTheme.rimMetalRoughness;
      metalMat.metalness = nextTheme.rimMetalMetalness;

      lotusMat.map = nextTex.lotusMap;
      lotusMat.needsUpdate = true;

      floorMat.map = nextTex.floorMap;
      floorMat.bumpMap = nextTex.floorBump;
      floorMat.needsUpdate = true;

      matMeshMat.map = nextTex.matMap;
      matMeshMat.needsUpdate = true;

      trayMat.color.set(nextTheme.boardBaseHex);
      petalMat.color.setHex(nextTheme.petalColor);
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
