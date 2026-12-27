// Takes the place of the one in react-style-singleton, which makes a style element. The content
// security policy refuses that element and allows a sheet that a script constructs.
/* global document, CSSStyleSheet */
export function stylesheetSingleton() {
  let users = 0;
  let sheet;
  return {
    add(css) {
      if (users++ > 0) return;
      sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    },
    remove() {
      if (--users > 0 || !sheet) return;
      document.adoptedStyleSheets = [...document.adoptedStyleSheets].filter((one) => one !== sheet);
      sheet = undefined;
    },
  };
}
