# Fonts

The fonts of the console, served by the installation itself so that no page asks another host for them.

- `inter-*-wght-normal.woff2`: Inter, the text font, for Latin, Latin extended, Greek and Cyrillic.
- `jetbrains-mono-*-wght-normal.woff2`: JetBrains Mono, for code and ids, for the same four sets.
- `schibsted-grotesk-latin-wght-normal.woff2`: Schibsted Grotesk, for the titles of pages and dialogs, large numbers and the name of the installation. Latin only; a title in another writing system is shown in Inter.
- `OFL-inter.txt`, `OFL-jetbrains-mono.txt`, `OFL-schibsted-grotesk.txt`: their licence, the SIL Open Font License 1.1.

`../tokens.css` declares them with `@font-face`. An application gets them by importing the tokens:

```css
@import '@iraven/odin-ui/tokens.css';
```

Rules: keep each licence file beside its font. The files are copies of published fonts; do not edit them.

`../theme.test.tsx` checks that each file is there and is asked of no other host. Other writing systems, such as Arabic or Chinese, fall back to the fonts of the reader's machine.
