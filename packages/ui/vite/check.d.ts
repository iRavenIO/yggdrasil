import type { build as viteBuild, InlineConfig } from 'vite';

export function makesStyleElement(code: string): boolean;
export function findStyleElements(
  options: InlineConfig & { build: typeof viteBuild },
): Promise<string[]>;
