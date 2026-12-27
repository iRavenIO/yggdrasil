// Every view of views.ts, measured: nothing is cut off or lies over another at six widths, with text
// at 200 percent and with words half as long again; axe in both themes; every control is reached by
// Tab and shows the focus, also with forced colours; nothing moves when less motion is asked for.
// It needs "npm run build" and Go, no stack. One view: -g 'C20 overview'.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { expect, test, type Page } from '@playwright/test';

import { serveConsole } from './signed-in';
import { openView, prepare, views, type Size } from './views';

test.describe.configure({ mode: 'parallel' });
test.use({ timezoneId: 'Europe/Amsterdam', locale: 'en-GB' });
// The machine may be busy. The limits only end what hangs.
test.setTimeout(900_000);

let console_: Awaited<ReturnType<typeof serveConsole>>;
test.beforeAll(async () => {
  console_ = await serveConsole();
});
test.afterAll(() => console_?.stop());

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const widths = [1280, 1600, 1024, 768, 390, 360] as const;
const height = (width: number) => (width < 760 ? 800 : 820);

/** A menu or a list of choices that lies open over the page: the rest is out of reach meanwhile. */
const popup =
  '[data-radix-popper-content-wrapper] :is([role="menu"], [role="listbox"]), [data-radix-popper-content-wrapper]:is([role="menu"], [role="listbox"])';

/** What sticks out of the window, is cut inside its box, or has a control that lies under another. */
const spoiled = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const say = (what: string, one: Element) =>
      found.push(`${what}: ${one.outerHTML.replace(/ class="[^"]*"/g, '').slice(0, 140)}`);
    const modals = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
    const root: Element = modals[modals.length - 1] ?? document.body;
    const scrolls = (one: Element) => {
      for (let up = one.parentElement; up; up = up.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(up).overflowX)) return true;
      }
      return false;
    };
    const shown = (one: Element) =>
      one.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      !one.closest('.sr-only, [aria-hidden="true"]');
    if (document.documentElement.scrollWidth > window.innerWidth + 1) {
      found.push(
        `the page scrolls sideways by ${document.documentElement.scrollWidth - window.innerWidth}`,
      );
    }
    for (const one of [root, ...root.querySelectorAll('*')]) {
      if (!(one instanceof HTMLElement) || !shown(one)) continue;
      const box = one.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1) continue;
      const style = getComputedStyle(one);
      const words = [...one.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (box.right > window.innerWidth + 1 && !scrolls(one)) say('beyond the window', one);
      // A line that ends in an ellipsis is cut on purpose.
      if (words && style.textOverflow !== 'ellipsis' && style.webkitLineClamp === 'none') {
        const wide = /hidden|clip/.test(style.overflowX) && one.scrollWidth > one.clientWidth + 1;
        const high = /hidden|clip/.test(style.overflowY) && one.scrollHeight > one.clientHeight + 2;
        if (wide || high) say(wide ? 'cut at the side' : 'cut below', one);
      }
      if (!one.matches('a[href], button, input, select, textarea, [role="tab"]')) continue;
      one.scrollIntoView({ block: 'center', inline: 'nearest' });
      const now = one.getBoundingClientRect();
      const at = document.elementFromPoint(now.x + now.width / 2, now.y + now.height / 2);
      const own =
        !at || one.contains(at) || at.contains(one) || !!at.closest('label')?.contains(one);
      if (!own && at.closest('[data-slot="tooltip"], [role="tooltip"]') === null) {
        say(`under ${at.tagName.toLowerCase()} "${at.textContent!.trim().slice(0, 30)}"`, one);
      }
    }
    scrollTo(0, 0);
    return [...new Set(found)].slice(0, 6);
  });

/** Makes every word on the page half as long again. */
const longer = (page: Page) =>
  page.evaluate(() => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    while (walk.nextNode()) texts.push(walk.currentNode as Text);
    for (const text of texts) {
      if (text.parentElement!.closest('code, pre, time, style, script, textarea, svg')) continue;
      text.textContent = text.textContent!.replace(/\p{L}{2,}/gu, (word) =>
        word.padEnd(Math.ceil(word.length * 1.5), 'n'),
      );
    }
  });

/** Goes through the page by Tab: what is never reached, and what shows no focus. */
async function byKeyboard(page: Page, forced: boolean) {
  if (await page.locator(popup).count()) return byArrows(page, forced);
  const total = await page.evaluate(() => {
    const modals = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
    const root: ParentNode = modals[modals.length - 1] ?? document;
    for (const one of root.querySelectorAll<HTMLElement>(
      'a[href], button, input, textarea, select',
    )) {
      const radio = one instanceof HTMLInputElement && one.type === 'radio';
      if (
        !radio &&
        one.tabIndex >= 0 &&
        !one.matches(':disabled') &&
        one.checkVisibility({ visibilityProperty: true })
      ) {
        one.dataset['reach'] = 'no';
      }
    }
    return document.querySelectorAll('*').length;
  });
  const unseen = new Set<string>();
  for (let i = 0; i < Math.min(total, 250); i++) {
    // Tab indents in an editor of code: Escape gives it back, as the line under the editor says.
    if (await page.evaluate(() => !!document.activeElement?.shadowRoot?.activeElement)) {
      await page.keyboard.press('Escape');
    }
    await page.keyboard.press('Tab');
    const { done, faint } = await page.evaluate((forced) => {
      const at = document.activeElement as HTMLElement;
      if (at === document.body) return { done: false, faint: '' };
      const again = at.dataset['seen'] === 'yes';
      at.dataset['seen'] = 'yes';
      at.dataset['reach'] = 'yes';
      // The mark is on the control, or on the box around it that holds the focus. Forced colours
      // take shadows and grounds away, so only an outline counts there.
      let marked = false;
      for (let one: HTMLElement | null = at, up = 0; one && up < 3; one = one.parentElement, up++) {
        const style = getComputedStyle(one);
        const line = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
        if (line || (!forced && style.boxShadow !== 'none')) marked = true;
      }
      return {
        done: again || document.querySelectorAll('[data-reach="no"]').length === 0,
        faint: marked ? '' : at.outerHTML.replace(/ class="[^"]*"/g, '').slice(0, 120),
      };
    }, forced);
    if (faint) unseen.add(`no focus is seen: ${faint}`);
    if (done) break;
  }
  const unreached = await page
    .locator('[data-reach="no"]')
    .evaluateAll((all) =>
      all.map(
        (one) =>
          `not reached by Tab: ${one.outerHTML.replace(/ class="[^"]*"/g, '').slice(0, 120)}`,
      ),
    );
  await page.evaluate(() => {
    for (const one of document.querySelectorAll<HTMLElement>('[data-reach], [data-seen]')) {
      delete one.dataset['reach'];
      delete one.dataset['seen'];
    }
  });
  return [...unreached.slice(0, 4), ...[...unseen].slice(0, 4)];
}

/** A menu and a list of choices are gone through by the arrows: the choice in turn is marked. */
async function byArrows(page: Page, forced: boolean) {
  const unseen = new Set<string>();
  const items = page.locator(popup).getByRole('menuitem').or(page.getByRole('option'));
  for (let i = 0; i < (await items.count()); i++) {
    await page.keyboard.press('ArrowDown');
    const faint = await page.evaluate((forced) => {
      const at = document.activeElement as HTMLElement;
      const style = getComputedStyle(at);
      const line = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
      const ground = style.backgroundColor !== 'rgba(0, 0, 0, 0)';
      return line || (!forced && ground) ? '' : at.textContent!.trim().slice(0, 60);
    }, forced);
    if (faint) unseen.add(`no focus is seen on the choice: ${faint}`);
  }
  return [...unseen].slice(0, 4);
}

async function sound(page: Page) {
  await page.evaluate(axe);
  // Over an open menu the page behind is hidden on purpose, so the menu is what is checked.
  const within = (await page.locator(popup).count()) ? popup : null;
  return page.evaluate(async (within) => {
    type Found = { id: string; nodes: { target: string[] }[] };
    const { run } = (
      window as unknown as {
        axe: { run: (context: unknown, options: unknown) => Promise<{ violations: Found[] }> };
      }
    ).axe;
    const context = within ? document.querySelector(within) : document;
    // A part of a page has no landmark and no heading of its own to be asked for.
    const options = within ? { rules: { region: { enabled: false } } } : {};
    return (await run(context, options)).violations.map(
      (one) =>
        `axe ${one.id}: ${one.nodes
          .slice(0, 2)
          .map((n) => n.target.join(' '))
          .join(', ')}`,
    );
  }, within);
}

const moving = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((one) => one.playState === 'running')
      .filter((one) => {
        const { duration, iterations } = one.effect!.getTiming();
        return Number(duration) > 10 || iterations === Infinity;
      })
      .map(
        (one) => `moves though less motion is asked for: ${(one as CSSAnimation).animationName}`,
      ),
  );

for (const view of views) {
  test(`${view.no} ${view.name}`, async ({ page }) => {
    const unanswered = await prepare(page, console_.origin, view);
    const found: string[] = [];
    const note = (where: string, what: string[]) =>
      found.push(...what.map((one) => `${where}: ${one}`));
    // A view that has sizes of its own is one that only those sizes reach.
    const first: Size = view.sizes?.[0] ?? ['desktop', 1280, 820];
    const many = view.sizes ? view.sizes.map((size) => size[1]) : widths;
    const tall = (width: number) =>
      view.sizes?.find((size) => size[1] === width)?.[2] ?? height(width);
    const draw = (theme: 'light' | 'dark', size: Size = first) =>
      openView(page, console_.origin, view, theme, size);

    await draw('light');
    for (const width of many) {
      await page.setViewportSize({ width, height: tall(width) });
      // What floats is placed anew a moment after the window has changed.
      await page.waitForTimeout(250);
      note(`${width} px`, await spoiled(page));
    }
    await page.setViewportSize({ width: first[1], height: first[2] });
    note('light', await sound(page));
    note('motion', await moving(page));
    note('keyboard', await byKeyboard(page, false));
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
    note('forced colours', await byKeyboard(page, true));
    await page.emulateMedia({ forcedColors: 'none', contrast: 'more', reducedMotion: 'reduce' });
    note('more contrast', [...(await spoiled(page)), ...(await sound(page))]);
    await page.emulateMedia({ contrast: 'no-preference' });

    await draw('dark');
    note('dark', await sound(page));

    for (const width of view.sizes ? [first[1]] : [1280, 390]) {
      const size: Size = [first[0], width, tall(width)];
      await draw('light', size);
      await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
      note(`text at 200 percent, ${width} px`, await spoiled(page));
      await draw('light', size);
      await longer(page);
      note(`longer words, ${width} px`, await spoiled(page));
    }
    expect(found).toEqual([]);
    expect(unanswered.filter((one) => one.startsWith('http'))).toEqual([]);
  });
}

test('no raw colour, no old value and no old name', () => {
  const root = fileURLToPath(new URL('../../..', import.meta.url));
  for (const script of ['check-tokens', 'check-styles', 'check-names']) {
    execFileSync(process.execPath, [`${root}scripts/${script}.mjs`], { cwd: root, stdio: 'pipe' });
  }
});
