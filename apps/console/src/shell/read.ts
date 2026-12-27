// For answers of routes that no description holds yet: nothing is taken without a look at it.
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const textOf = (value: unknown) => (typeof value === 'string' ? value : '');
