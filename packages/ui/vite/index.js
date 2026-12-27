// The content security policy allows styles from the installation's own origin only, so a built
// bundle must not make a style element. Three libraries would.
// This plugin changes those places while the bundle is built.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sheet = fileURLToPath(new URL('./constructed-sheet.js', import.meta.url));

/** Replaces one place, and stops the build when a new version of the library has moved it. */
function swap(code, place, by, id) {
  if (!place.test(code)) throw new Error(`no-style-elements: ${id} has changed, look at it again`);
  return code.replace(place, () => by);
}

const changes = [
  {
    // The sheet of the toasts. Toaster.tsx imports the same rules as a file.
    file: /\/sonner\/dist\/index\.mjs$/,
    apply: (code, id) =>
      swap(
        swap(code, /^function __insertCSS\(code\) \{[\s\S]*?^\}$/m, '', id),
        /^__insertCSS\(".*"\);?$/m,
        '',
        id,
      ),
  },
  {
    // The sheet that keeps the page still behind a dialog or a menu.
    file: /\/react-style-singleton\/dist\/es\w+\/singleton\.js$/,
    apply: () => `export { stylesheetSingleton } from ${JSON.stringify(sheet)};\n`,
  },
  {
    // Hides the scroll bar of a list of choices. The rules are in select/viewport.css.
    file: /\/@radix-ui\/react-select\/dist\/index\.mjs$/,
    apply: (code, id) =>
      swap(
        code,
        /jsx\(\s*"style",\s*\{\s*dangerouslySetInnerHTML:\s*\{\s*__html:\s*`[^`]*`\s*\},\s*nonce\s*\}\s*\)/,
        'null',
        id,
      ),
  },
  {
    // CodeMirror. The editor lives in a shadow root and takes a constructed sheet there; this
    // removes the other way, so that no editor can ever take it.
    file: /\/style-mod\/src\/style-mod\.js$/,
    apply: (code, id) =>
      swap(
        swap(code, /!root\.head && root\.adoptedStyleSheets/, 'root.adoptedStyleSheets', id),
        /this\.styleTag = doc\.createElement\("style"\)/,
        'throw new Error("This browser cannot construct a style sheet")',
        id,
      ),
  },
];

export function transformStyles(code, id) {
  const path = id.split('?')[0].replaceAll('\\', '/');
  return changes.find(({ file }) => file.test(path))?.apply(code, path);
}

// The fonts go into every bundle that uses the tokens, and their licence goes with them.
const licences = ['inter', 'jetbrains-mono', 'schibsted-grotesk'].map((name) => `OFL-${name}.txt`);

export function noStyleElements() {
  return {
    name: 'odin:no-style-elements',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      const out = transformStyles(code, id);
      return out === undefined ? null : { code: out, map: null };
    },
    generateBundle() {
      for (const name of licences) {
        const source = readFileSync(new URL(`../src/fonts/${name}`, import.meta.url), 'utf8');
        this.emitFile({ type: 'asset', fileName: `licences/${name}`, source });
      }
    },
  };
}
