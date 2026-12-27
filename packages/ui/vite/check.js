// Builds an application in memory and names every module in the bundle that can make a style
// element. React itself is left out: it makes one only for a <style> that a module renders, and
// that module is then named.
const react = /\/node_modules\/react-dom\/cjs\//;

const makes = [
  /createElement(?:NS)?\)?\(\s*(?:[^,()]*,\s*)?(["'`])style\1/,
  /\bjsx(?:s|DEV)?\)?\(\s*(["'`])style\1/,
  /<style[\s>]/,
];

export function makesStyleElement(code) {
  // A comment line that writes about a style element makes none.
  const bare = code.replace(/^\s*\/\/.*$/gm, '');
  return makes.some((pattern) => pattern.test(bare));
}

/** `build` is the build function of the application's own Vite. */
export async function findStyleElements({ build, ...config }) {
  const found = [];
  let modules = 0;
  await build({
    ...config,
    logLevel: 'error',
    build: { write: false },
    plugins: [
      {
        name: 'odin:find-style-elements',
        generateBundle(_, bundle) {
          for (const [name, file] of Object.entries(bundle)) {
            if (file.type === 'asset') {
              if (name.endsWith('.html') && makesStyleElement(String(file.source)))
                found.push(name);
              continue;
            }
            for (const [id, module] of Object.entries(file.modules)) {
              modules++;
              const path = id.replaceAll('\\', '/');
              if (!react.test(path) && makesStyleElement(module.code ?? '')) found.push(id);
            }
          }
        },
      },
    ],
  });
  if (modules === 0) throw new Error('The build showed no module; nothing was checked.');
  return found;
}
