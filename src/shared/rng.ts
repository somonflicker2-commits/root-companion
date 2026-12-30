import type { ClearingSuit } from './types';

let counter = 0;

export function nextId(prefix: string): string {
  counter += 1;
  const rand = Math.floor(Math.random() * 0xfffff)
    .toString(36)
    .padStart(4, '0');
  return `${prefix}_${Date.now().toString(36)}_${counter}_${rand}`;
}

export function randomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  return Math.floor(Math.random() * maxExclusive);
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function rollRootDice(): [number, number] {
  const a = randomInt(4);
  const b = randomInt(4);
  return a >= b ? [a, b] : [b, a];
}

export function rollMobDie(): ClearingSuit {
  const suits: ClearingSuit[] = ['fox', 'rabbit', 'mouse'];
  return suits[randomInt(3)]!;
}
