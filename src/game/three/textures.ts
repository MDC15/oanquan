import * as THREE from 'three';
import type { BoardThemeConfig } from './themes';

export interface ProceduralTextureSet {
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  floorMap: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  matMap: THREE.CanvasTexture;
  lotusMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createProceduralTextures(
  theme: BoardThemeConfig,
  maxAnisotropy: number,
): ProceduralTextureSet {
  // 1. Wood / Lacquer Grain Albedo + Bump
  const [woodCanvas, wctx] = makeCanvas(512, 512);
  const [bumpCanvas, bctx] = makeCanvas(512, 512);

  wctx.fillStyle = theme.boardBaseHex;
  wctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  const rand = seededRand(42);
  for (let y = 0; y < 512; y++) {
    const wave = Math.sin(y * 0.045) * 0.5 + Math.sin(y * 0.13 + 1.4) * 0.3 + Math.sin(y * 0.017) * 0.2;
    const alpha = 0.08 + Math.abs(wave) * 0.2;
    wctx.fillStyle = theme.boardGrainHex;
    wctx.globalAlpha = alpha;
    wctx.fillRect(0, y, 512, 1.5);

    const bv = Math.floor(110 + wave * 32);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, 512, 1);
  }
  wctx.globalAlpha = 1;

  // Fine organic wood pores
  for (let i = 0; i < 650; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 18 + rand() * 58;
    wctx.strokeStyle = theme.boardGrainHex;
    wctx.globalAlpha = 0.08 + rand() * 0.1;
    wctx.lineWidth = 1;
    wctx.beginPath();
    wctx.moveTo(x, y);
    wctx.quadraticCurveTo(x + len * 0.5, y + (rand() - 0.5) * 4, x + len, y + (rand() - 0.5) * 2);
    wctx.stroke();

    bctx.strokeStyle = 'rgba(65,65,65,0.35)';
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + len, y);
    bctx.stroke();
  }
  wctx.globalAlpha = 1;

  const woodMap = new THREE.CanvasTexture(woodCanvas);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = THREE.RepeatWrapping;
  woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.anisotropy = maxAnisotropy;

  const woodBump = new THREE.CanvasTexture(bumpCanvas);
  woodBump.wrapS = THREE.RepeatWrapping;
  woodBump.wrapT = THREE.RepeatWrapping;
  woodBump.anisotropy = maxAnisotropy;

  // 2. Terracotta / Stone Courtyard Floor Tiles
  const [floorCanvas, fctx] = makeCanvas(512, 512);
  const [fbumpCanvas, fbctx] = makeCanvas(512, 512);
  fctx.fillStyle = theme.floorGrout;
  fctx.fillRect(0, 0, 512, 512);
  fbctx.fillStyle = '#303030';
  fbctx.fillRect(0, 0, 512, 512);

  const tiles = 4;
  const tileSize = 512 / tiles;
  const pad = 5;
  const frand = seededRand(101);
  for (let row = 0; row < tiles; row++) {
    for (let col = 0; col < tiles; col++) {
      const tx = col * tileSize + pad;
      const ty = row * tileSize + pad;
      const tw = tileSize - pad * 2;
      const th = tileSize - pad * 2;
      fctx.fillStyle = (row + col) % 2 === 0 ? theme.floorTileA : theme.floorTileB;
      fctx.fillRect(tx, ty, tw, th);

      fbctx.fillStyle = '#b8b8b8';
      fbctx.fillRect(tx, ty, tw, th);

      // Subtle weathering speckles
      for (let s = 0; s < 45; s++) {
        fctx.fillStyle = s % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
        const rx = tx + frand() * tw;
        const ry = ty + frand() * th;
        const rr = 2 + frand() * 9;
        fctx.beginPath();
        fctx.arc(rx, ry, rr, 0, Math.PI * 2);
        fctx.fill();
      }
      // Tile inner bevel
      fctx.strokeStyle = 'rgba(255,240,210,0.06)';
      fctx.lineWidth = 2;
      fctx.strokeRect(tx + 2, ty + 2, tw - 4, th - 4);
    }
  }

  const floorMap = new THREE.CanvasTexture(floorCanvas);
  floorMap.colorSpace = THREE.SRGBColorSpace;
  floorMap.wrapS = THREE.RepeatWrapping;
  floorMap.wrapT = THREE.RepeatWrapping;
  floorMap.repeat.set(9, 9);
  floorMap.anisotropy = maxAnisotropy;

  const floorBump = new THREE.CanvasTexture(fbumpCanvas);
  floorBump.wrapS = THREE.RepeatWrapping;
  floorBump.wrapT = THREE.RepeatWrapping;
  floorBump.repeat.set(9, 9);
  floorBump.anisotropy = maxAnisotropy;

  // 3. Woven Bamboo Table Mat / Silk Runner
  const [matCanvas, mctx] = makeCanvas(512, 256);
  mctx.fillStyle = theme.matColor;
  mctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 6) {
    mctx.fillStyle = y % 12 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
    mctx.fillRect(0, y, 512, 3);
  }
  for (let x = 0; x < 512; x += 24) {
    mctx.fillStyle = 'rgba(0,0,0,0.06)';
    mctx.fillRect(x, 0, 2, 256);
  }
  // Ornate border band
  mctx.strokeStyle = theme.matBorder;
  mctx.lineWidth = 18;
  mctx.strokeRect(9, 9, 494, 238);
  mctx.strokeStyle = theme.wellAccentHex;
  mctx.lineWidth = 2;
  mctx.strokeRect(22, 22, 468, 212);

  const matMap = new THREE.CanvasTexture(matCanvas);
  matMap.colorSpace = THREE.SRGBColorSpace;
  matMap.anisotropy = maxAnisotropy;

  // 4. Lotus Medallion (for bottom of Quan alcoves!)
  const [lotusCanvas, lctx] = makeCanvas(256, 256);
  lctx.fillStyle = theme.wellBaseHex;
  lctx.fillRect(0, 0, 256, 256);
  lctx.translate(128, 128);
  lctx.strokeStyle = theme.wellAccentHex;
  lctx.globalAlpha = 0.55;
  lctx.lineWidth = 2;
  lctx.beginPath();
  lctx.arc(0, 0, 96, 0, Math.PI * 2);
  lctx.stroke();
  lctx.beginPath();
  lctx.arc(0, 0, 82, 0, Math.PI * 2);
  lctx.stroke();

  // 8 stylized lotus petals
  for (let i = 0; i < 8; i++) {
    lctx.save();
    lctx.rotate((i * Math.PI) / 4);
    lctx.beginPath();
    lctx.moveTo(0, -18);
    lctx.quadraticCurveTo(22, -48, 0, -76);
    lctx.quadraticCurveTo(-22, -48, 0, -18);
    lctx.fillStyle = theme.wellAccentHex;
    lctx.globalAlpha = 0.14;
    lctx.fill();
    lctx.globalAlpha = 0.58;
    lctx.stroke();
    lctx.restore();
  }
  lctx.beginPath();
  lctx.arc(0, 0, 14, 0, Math.PI * 2);
  lctx.fillStyle = theme.wellAccentHex;
  lctx.globalAlpha = 0.45;
  lctx.fill();

  const lotusMap = new THREE.CanvasTexture(lotusCanvas);
  lotusMap.colorSpace = THREE.SRGBColorSpace;
  lotusMap.anisotropy = maxAnisotropy;

  // 5. Soft radial contact shadow texture
  const [shadCanvas, sctx] = makeCanvas(256, 256);
  const grad = sctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 256, 256);
  const contactShadowMap = new THREE.CanvasTexture(shadCanvas);

  return {
    woodMap,
    woodBump,
    floorMap,
    floorBump,
    matMap,
    lotusMap,
    contactShadowMap,
    dispose: () => {
      woodMap.dispose();
      woodBump.dispose();
      floorMap.dispose();
      floorBump.dispose();
      matMap.dispose();
      lotusMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
