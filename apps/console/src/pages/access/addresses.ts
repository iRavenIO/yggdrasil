// Redirect addresses and origins, judged as Heimdall judges them (heimdall internal/domain/clients.go).
// The server judges again; this only says why before it is sent.
const scheme = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/;

export function redirectProblem(address: string): string | undefined {
  if (!address || address.length > 2000) return 'form';
  if (/[#*\\]/.test(address) || /[^!-~]/.test(address)) return 'characters';
  if (address.startsWith('https://') || address.startsWith('http://')) {
    let url: URL;
    try {
      url = new URL(address);
    } catch {
      return 'form';
    }
    if (url.username || url.password || address.endsWith(':')) return 'form';
    const loop = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    return url.protocol === 'http:' && !loop ? 'http' : undefined;
  }
  const [name = '', ...rest] = address.split(':');
  const path = rest.join(':');
  return scheme.test(name) && path.startsWith('/') && !path.startsWith('//') ? undefined : 'form';
}

export function originProblem(origin: string): string | undefined {
  if (origin.includes('*')) return 'wildcard';
  const match = /^(https?):\/\/([^/?#]*)(.*)$/.exec(origin);
  if (!match) return 'form';
  const [, protocol, rest = '', after] = match;
  if (after === '/') return 'slash';
  if (after) return 'path';
  const port = /:(\d*)$/.exec(rest)?.[1];
  const host = port === undefined ? rest : rest.slice(0, -port.length - 1);
  if (port !== undefined) {
    const number = Number(port);
    if (!Number.isInteger(number) || number < 1 || number > 65535 || String(number) !== port) {
      return 'form';
    }
    if ((protocol === 'https' && number === 443) || (protocol === 'http' && number === 80)) {
      return 'port';
    }
  }
  if (protocol === 'http' && host !== 'localhost') return 'http';
  // As a browser writes it: small letters, no user, a whole host.
  try {
    return new URL(origin).origin === origin ? undefined : 'form';
  } catch {
    return 'form';
  }
}

export const lines = (text: string) =>
  text
    .split('\n')
    .map((one) => one.trim())
    .filter(Boolean);
