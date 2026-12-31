import type { PlayerId } from './types';

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export const RPS_CHOICES: RpsChoice[] = ['rock', 'paper', 'scissors'];

export interface RpsLastResult {
  round: number;
  choices: [RpsChoice, RpsChoice];
  winner: PlayerId | 'draw';
}

export interface RpsSnapshot {
  round: number;
  phase: 'choosing' | 'reveal' | 'done';
  picked: [boolean, boolean];
  lastResult: RpsLastResult | null;
  deadlineMs: number | null;
  durationMs: number;
}

export function isValidRpsChoice(value: unknown): value is RpsChoice {
  return value === 'rock' || value === 'paper' || value === 'scissors';
}

export function randomRpsChoice(rng: () => number = Math.random): RpsChoice {
  const idx = Math.floor(rng() * 3) % 3;
  return RPS_CHOICES[Math.max(0, Math.min(2, idx))];
}

/**
 * Resolve classic Vietnamese Oẳn Tù Xì (Kéo - Búa - Bao):
 * - rock (Búa) beats scissors (Kéo)
 * - scissors (Kéo) beats paper (Bao)
 * - paper (Bao) beats rock (Búa)
 */
export function resolveRps(p0: RpsChoice, p1: RpsChoice): PlayerId | 'draw' {
  if (p0 === p1) return 'draw';
  if (
    (p0 === 'rock' && p1 === 'scissors') ||
    (p0 === 'scissors' && p1 === 'paper') ||
    (p0 === 'paper' && p1 === 'rock')
  ) {
    return 0;
  }
  return 1;
}

export function getRpsLabel(choice: RpsChoice, lang: 'vi' | 'en'): string {
  if (lang === 'vi') {
    if (choice === 'rock') return 'Búa';
    if (choice === 'paper') return 'Bao';
    return 'Kéo';
  }
  if (choice === 'rock') return 'Rock';
  if (choice === 'paper') return 'Paper';
  return 'Scissors';
}
