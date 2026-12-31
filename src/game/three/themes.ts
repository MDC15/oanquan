import type { BoardThemeId } from '../types';

export interface BoardThemeConfig {
  id: BoardThemeId;
  labelVi: string;
  labelEn: string;
  swatchHex: string;
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  keyLightColor: number;
  keyLightIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  rimLightColor: number;
  rimLightIntensity: number;
  exposure: number;
  boardBaseHex: string;
  boardGrainHex: string;
  boardRoughness: number;
  boardMetalness: number;
  boardClearcoat: number;
  wellBaseHex: string;
  wellAccentHex: string;
  rimMetalColor: number;
  rimMetalRoughness: number;
  rimMetalMetalness: number;
  floorTileA: string;
  floorTileB: string;
  floorGrout: string;
  matColor: string;
  matBorder: string;
  pebblePalette: number[];
  quanBodyColor: number;
  quanCrownColor: number;
  quanBaseColor: number;
  petalColor: number;
  sparkColor: number;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardThemeConfig> = {
  rosewood: {
    id: 'rosewood',
    labelVi: 'Gỗ Gụ',
    labelEn: 'Rosewood',
    swatchHex: '#7d3e24',
    skyColor: 0x3b271c,
    fogColor: 0x3a2519,
    fogDensity: 0.022,
    keyLightColor: 0xffe4b8,
    keyLightIntensity: 2.35,
    hemiSkyColor: 0x9ec0df,
    hemiGroundColor: 0x5c3621,
    hemiIntensity: 0.85,
    rimLightColor: 0xffc67d,
    rimLightIntensity: 0.9,
    exposure: 1.12,
    boardBaseHex: '#5c2a18',
    boardGrainHex: '#3c180b',
    boardRoughness: 0.36,
    boardMetalness: 0.08,
    boardClearcoat: 0.52,
    wellBaseHex: '#2f140b',
    wellAccentHex: '#c49746',
    rimMetalColor: 0xd9a84e,
    rimMetalRoughness: 0.24,
    rimMetalMetalness: 0.92,
    floorTileA: '#4a2b20',
    floorTileB: '#3e231a',
    floorGrout: '#22130d',
    matColor: '#b7976b',
    matBorder: '#7c321e',
    pebblePalette: [0xe6dac5, 0x8ea991, 0xd8a86a, 0xc3b5a1, 0x6f8c7a],
    quanBodyColor: 0x2e7a5a,
    quanCrownColor: 0xe8b954,
    quanBaseColor: 0x8e2e20,
    petalColor: 0xf7b2bd,
    sparkColor: 0xffd76e,
  },
  lacquer: {
    id: 'lacquer',
    labelVi: 'Sơn Mài',
    labelEn: 'Lacquer',
    swatchHex: '#9d1e1e',
    skyColor: 0x221210,
    fogColor: 0x21110f,
    fogDensity: 0.024,
    keyLightColor: 0xffdca1,
    keyLightIntensity: 2.25,
    hemiSkyColor: 0x8a9eb5,
    hemiGroundColor: 0x4b1a14,
    hemiIntensity: 0.78,
    rimLightColor: 0xffaa52,
    rimLightIntensity: 1.1,
    exposure: 1.1,
    boardBaseHex: '#7d1514',
    boardGrainHex: '#4a0b0b',
    boardRoughness: 0.22,
    boardMetalness: 0.12,
    boardClearcoat: 0.9,
    wellBaseHex: '#1b1111',
    wellAccentHex: '#e3b554',
    rimMetalColor: 0xf0c259,
    rimMetalRoughness: 0.2,
    rimMetalMetalness: 0.95,
    floorTileA: '#35221e',
    floorTileB: '#2b1b18',
    floorGrout: '#190f0d',
    matColor: '#521a16',
    matBorder: '#cfa042',
    pebblePalette: [0xf1e7d2, 0xd99e44, 0x6c6562, 0xcab087, 0x8f2d27],
    quanBodyColor: 0xb62721,
    quanCrownColor: 0xf5cb63,
    quanBaseColor: 0x1c1816,
    petalColor: 0xf2b85e,
    sparkColor: 0xffe07d,
  },
  jade: {
    id: 'jade',
    labelVi: 'Ngọc Bích',
    labelEn: 'Jade',
    swatchHex: '#2c6b63',
    skyColor: 0x13222a,
    fogColor: 0x122028,
    fogDensity: 0.022,
    keyLightColor: 0xdff0ff,
    keyLightIntensity: 2.15,
    hemiSkyColor: 0x7cb6c4,
    hemiGroundColor: 0x1f3534,
    hemiIntensity: 0.9,
    rimLightColor: 0x84e3d2,
    rimLightIntensity: 0.95,
    exposure: 1.14,
    boardBaseHex: '#1e4a45',
    boardGrainHex: '#112e2b',
    boardRoughness: 0.3,
    boardMetalness: 0.14,
    boardClearcoat: 0.72,
    wellBaseHex: '#0d2221',
    wellAccentHex: '#c6d8db',
    rimMetalColor: 0xc9d7d9,
    rimMetalRoughness: 0.22,
    rimMetalMetalness: 0.92,
    floorTileA: '#24353c',
    floorTileB: '#1d2c32',
    floorGrout: '#101a1f',
    matColor: '#365452',
    matBorder: '#9bbab7',
    pebblePalette: [0xe6f1f0, 0x7cc3b8, 0x99b8c6, 0xd8c38c, 0x518b86],
    quanBodyColor: 0x1c5973,
    quanCrownColor: 0xdce6e8,
    quanBaseColor: 0x1d4039,
    petalColor: 0x9be5dc,
    sparkColor: 0xa7fff0,
  },
};
