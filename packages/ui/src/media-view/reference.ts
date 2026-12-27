// A reference to a kept file: odin-media://<sha256>/<type>. Only the types
// that are kept are read, and none that a browser would run as a page.

const TYPES = {
  'image/png': 'image',
  'image/jpeg': 'image',
  'image/gif': 'image',
  'image/webp': 'image',
  'audio/mpeg': 'audio',
  'audio/wav': 'audio',
  'audio/ogg': 'audio',
  'audio/mp4': 'audio',
  'video/mp4': 'video',
  'video/webm': 'video',
  'application/pdf': 'document',
} as const;

export interface Reference {
  sha256: string;
  type: keyof typeof TYPES;
  kind: (typeof TYPES)[keyof typeof TYPES];
}

const isType = (text: string): text is keyof typeof TYPES => Object.hasOwn(TYPES, text);

export function readReference(text: string): Reference | undefined {
  const [, sha256, type] = /^odin-media:\/\/([0-9a-f]{64})\/([a-z0-9/]{1,32})$/.exec(text) ?? [];
  if (!sha256 || !type || !isType(type)) return undefined;
  return { sha256, type, kind: TYPES[type] };
}
