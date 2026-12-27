import type { Plugin } from 'vite';

export function noStyleElements(): Plugin;
export function transformStyles(code: string, id: string): string | undefined;
