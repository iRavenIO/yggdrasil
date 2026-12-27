// @vitest-environment jsdom
/* global DOMParser */
// The console's mails, filled as Odin's mail service fills them (odin, internal/mail/template.go).
import { Buffer } from 'node:buffer';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';

import { brandTokens, contrast } from '../packages/ui/src/theme.ts';
import { answer, build, pick } from './build-mail.mjs';
import { mailColors, written } from './gen-mail-colors.mjs';

const folder = resolve('mail');
const json = (name) => JSON.parse(readFileSync(join(folder, name), 'utf8'));
const sample = json('sample.json');
const words = json('words.json');
const languages = ['en', 'nl', 'de'];

// What must appear and what the sender gives beside the brand.
const MAILS = {
  invite_member: { required: ['link', 'role'], sent: ['link', 'role'] },
  alert: {
    required: ['alert_key', 'link'],
    sent: ['alert_key', 'severity', 'started_at', 'about', 'amount', 'limit', 'link'],
  },
  test: { required: [], sent: [] },
};
const BRAND = [
  'brand_name',
  'brand_logo_url',
  'brand_logo_dark_url',
  'brand_color',
  'brand_accent',
  'brand_on_accent',
  'base_url',
];
// What each mail said and linked to before the iRaven design. The look may change, this may not.
const before = JSON.parse(readFileSync(resolve('scripts/__fixtures__/mails-before.json'), 'utf8'));
// The keys the products raise (huginn, and odin's events and mail services).
const KEYS = [
  'huginn.ceiling.warn',
  'huginn.ceiling.reached',
  'huginn.route.unhealthy',
  'huginn.model.unavailable',
  'huginn.provider.auth',
  'huginn.price.missing',
  'huginn.catalogue.large',
  'huginn.meter.rebuilding',
  'odin.mail.template_broken',
  'odin.webhook.disabled',
];
const VARIABLE = /\{\{([A-Za-z0-9_]+)\}\}/g;
const escape = (value) => value.replace(/[<>&'"]/g, (one) => `&#${one.charCodeAt(0)};`);
const fill = (text, values, as = (value) => value) =>
  text.replace(VARIABLE, (_, name) => as(values[name] ?? ''));
const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
const squash = (text) => (text ?? '').replace(/\s+/g, ' ').trim();

test('there are the three mails in the three languages and no other file', () => {
  const files = Object.keys(MAILS).flatMap((mail) => [`${mail}.html`, `${mail}.txt`]);
  for (const language of languages) {
    expect(readdirSync(join(folder, language)).sort()).toEqual([...files].sort());
  }
});

describe.each(languages)('%s', (language) => {
  test.each(Object.keys(MAILS))('%s', (mail) => {
    const { required, sent } = MAILS[mail];
    const template = answer(folder, language, mail);
    for (const name of required) {
      expect(template.html).toContain(`{{${name}}}`);
      expect(template.text).toContain(`{{${name}}}`);
    }
    const all = `${template.subject}${template.html}${template.text}`;
    const used = [...all.matchAll(VARIABLE)].map((one) => one[1]);
    expect(used.filter((name) => ![...sent, ...BRAND].includes(name))).toEqual([]);
    expect(all.replace(VARIABLE, '')).not.toMatch(/\{\{|\}\}/);
    expect(template.subject).not.toMatch(/[\r\n]/);

    // Nothing runs, nothing is fetched but the logo, nothing is filled in.
    expect(template.html).not.toMatch(
      /<(script|form|input|button|iframe|object|link|base)\b|\son\w+=|@import|url\(|https?:\/\//i,
    );
    const page = parse(template.html);
    expect([...page.querySelectorAll('[src]')].map((one) => one.getAttribute('src'))).toEqual([
      '{{brand_logo_url}}',
      '{{brand_logo_dark_url}}',
    ]);
    for (const link of page.querySelectorAll('a')) {
      expect(link.getAttribute('href')).toBe('{{link}}');
    }
    if (sent.includes('link')) {
      expect([...page.querySelectorAll('a')].map((one) => one.textContent)).toContain('{{link}}');
      // Twice: in the light values and in the dark ones. The word goes with its ground.
      for (const name of ['brand_accent', 'brand_on_accent']) {
        expect(used.filter((one) => one === name)).toHaveLength(2);
      }
    }
    // brand_color alone does not say which word can be read on it.
    expect(used).not.toContain('brand_color');
    expect(page.documentElement.lang).toBe(language);
    expect(page.querySelectorAll('h1')).toHaveLength(1);
    expect(page.title).toBe(template.subject);
    for (const table of page.querySelectorAll('table')) {
      expect(table.getAttribute('role')).toBe('presentation');
    }
    const shown = squash(page.body.textContent);
    for (const line of template.text.split('\n')) {
      // In the HTML the severity is a badge and has no label.
      if (line && !line.endsWith('{{severity}}')) expect(shown).toContain(line.replace(/:$/, ''));
    }

    // A value with markup stays text, also in an attribute.
    const bad = `"><script>alert(1)</script><a href='x'>{{code}}`;
    const hostile = Object.fromEntries([...sent, ...BRAND].map((name) => [name, bad]));
    const made = parse(fill(template.html, hostile, escape));
    expect(made.querySelectorAll('script, iframe, form')).toHaveLength(0);
    expect(made.querySelectorAll('a')).toHaveLength(page.querySelectorAll('a').length);
    expect(made.body.textContent).toContain(bad);

    const filled = [template.subject, template.html, template.text].map((part) =>
      fill(part, sample[mail]),
    );
    expect(filled.join('')).not.toContain('{{');
    expect(Buffer.byteLength(JSON.stringify(filled))).toBeLessThan(16 * 1024);
  });

  test('every alert key, severity and role has words, and the mail reads with them', () => {
    const { alert, invite_member: invite } = words[language];
    expect(Object.keys(alert.alert_key)).toEqual(KEYS);
    expect(Object.keys(alert.severity)).toEqual(['info', 'warning', 'critical']);
    expect(Object.keys(invite.role)).toEqual(['owner', 'admin', 'developer', 'reader']);
    for (const sentence of Object.values(alert.alert_key)) {
      expect(sentence).toMatch(/^\p{Lu}.*\.$/u);
      const template = answer(folder, language, 'alert');
      const values = { ...sample.alert, alert_key: sentence };
      expect(fill(template.text, values)).toContain(`\n${sentence}\n`);
    }
  });
});

const each = languages.flatMap((language) =>
  Object.keys(MAILS).map((mail) => [`${language}/${mail}`, language, mail]),
);
const raw = (path) => readFileSync(join(folder, path), 'utf8');
const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\(/gi;

test('colors.json is what gen-mail-colors.mjs makes of tokens.css', () => {
  expect(raw('colors.json')).toBe(written());
});

test.each(each)('%s has the colours of the tokens and no other', (name, language, mail) => {
  // In the file itself a colour is a name; the build puts the value there.
  expect(raw(`${name}.html`).match(COLOUR)).toBeNull();
  const { light, dark } = mailColors();
  const [style, page] = answer(folder, language, mail).html.split('</style>');
  const [always, inDark] = style.split('@media');
  const other = (css, colours) =>
    (css.match(COLOUR) ?? []).filter((one) => !Object.values(colours).includes(one));
  expect(other(always, light)).toEqual([]);
  expect(other(inDark, dark)).toEqual([]);
  expect(page.match(COLOUR).filter((one) => !Object.values(light).includes(one))).toEqual([]);
  // Every place with a colour of its own has one for dark too.
  for (const element of parse(page).querySelectorAll('[style*="color:"]')) {
    expect(inDark).toMatch(new RegExp(`\\.${element.className} \\{`));
  }
});

test.each(each)('%s says and links to what it did before', (name, language, mail) => {
  const page = parse(answer(folder, language, mail).html);
  expect({
    title: page.title,
    shown: squash(page.body.textContent),
    links: [...page.querySelectorAll('a')].map((a) => [a.getAttribute('href'), a.textContent]),
    text: raw(`${name}.txt`),
  }).toEqual(before[name]);
});

test.each(each)('%s has no text under 12 px and no font from elsewhere', (name) => {
  const sizes = [...raw(`${name}.html`).matchAll(/font-size:([^;"]+)/g)].map((one) => one[1]);
  expect(sizes.length).toBeGreaterThan(0);
  for (const size of sizes) expect(parseFloat(size)).toBeGreaterThanOrEqual(12);
  expect(sizes.every((size) => size.endsWith('px'))).toBe(true);
  expect(raw(`${name}.html`)).not.toContain('@font-face');
});

test('the colours of the text can be read', () => {
  for (const colours of Object.values(mailColors())) {
    for (const one of ['text', 'text-muted', 'link']) {
      expect(contrast(colours[one], colours.card)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(colours['primary-text'], colours.primary)).toBeGreaterThanOrEqual(4.5);
    for (const one of ['danger', 'warning', 'info']) {
      expect(contrast(colours[one], colours[`${one}-subtle`])).toBeGreaterThanOrEqual(4.5);
    }
  }
});

describe.each(languages)('the alert in %s', (language) => {
  const { html } = answer(folder, language, 'alert');
  const { alert } = words[language];

  test('each severity has a badge in its own colours, by its code and by its word', () => {
    for (const [key, token] of [
      ['critical', 'danger'],
      ['warning', 'warning'],
      ['info', 'info'],
    ]) {
      for (const severity of [key, alert.severity[key]]) {
        const page = parse(fill(html, { ...sample.alert, severity }, escape));
        const badge = page.querySelector('span.s');
        expect(badge.textContent).toContain(severity);
        // The first class made of the value; the style block has a rule for it, light and dark.
        const name = [...badge.parentElement.classList][0];
        const rules = [...html.matchAll(/^\s*(\.s-[^{]+) \{([^}]*)\}/gm)].filter(([, who]) =>
          who.split(', ').includes(`.${name} .s`),
        );
        expect(rules.map(([, , css]) => css.match(COLOUR))).toEqual(
          Object.values(mailColors()).map((all) => [all[`${token}-subtle`], all[token]]),
        );
      }
    }
  });

  test('a row without a value is hidden, and no other', () => {
    const page = parse(fill(html, { ...sample.alert, limit: '-', amount: '-$2.00' }, escape));
    expect(page.querySelectorAll('tr.r')).toHaveLength(4);
    expect([...page.querySelectorAll('.v--')].map((one) => squash(one.textContent))).toEqual([
      expect.stringMatching(/: -$/),
    ]);
    expect(html).toContain('.v-- { display: none !important; }');
  });

  test('a ceiling is about something in words', () => {
    expect(alert.about[sample.alert.about]).toMatch(/^\p{Lu}[^_{]+, (per|pro) /u);
    expect(Object.keys(alert.about)).toEqual(Object.keys(words.en.alert.about));
  });
});

describe('the main button', () => {
  const html = answer(folder, 'en', 'alert').html;
  // The last value that can be read holds, as in a mail program.
  const last = (css, name) =>
    [...css.matchAll(new RegExp(`(?<![-\\w])${name}:\\s*(#[0-9a-f]{6})(?![0-9a-f])`, 'g'))].at(
      -1,
    )[1];
  const button = (values) => {
    const made = fill(html, { ...sample.alert, ...values }, escape);
    const rule = (name) => new RegExp(`\\.${name} \\{([^}]*)\\}`).exec(made)[1];
    const inline = (selector) => parse(made).querySelector(selector).getAttribute('style');
    return {
      light: [last(inline('td.a'), 'background-color'), last(inline('a.o'), 'color')],
      dark: [last(rule('a'), 'background-color'), last(rule('o'), 'color')],
    };
  };

  test("is Odin's own when the sender gives no colour, whatever brand_color is", () => {
    const { light, dark } = mailColors();
    expect(button({ brand_color: light.link })).toEqual({
      light: [light.primary, light['primary-text']],
      dark: [dark.primary, dark['primary-text']],
    });
  });

  test("takes the customer's colour with the word that can be read on it", () => {
    const { light } = mailColors();
    for (const own of [light.link, light.border, light['text-muted']]) {
      const brand = brandTokens(own).light;
      const pair = [brand['--color-primary'], brand['--color-primary-text']];
      const made = button({ brand_accent: pair[0], brand_on_accent: pair[1] });
      expect(made).toEqual({ light: pair, dark: pair });
      expect(contrast(...pair)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

test('a name of a colour that is not there stops the build', () => {
  const own = mkdtempSync(join(tmpdir(), 'mail-'));
  mkdirSync(join(own, 'en'));
  writeFileSync(join(own, 'colors.json'), written());
  writeFileSync(join(own, 'en/test.txt'), 'Subject: a\n\nb\n');
  for (const wrong of ['[[light.lilac]]', '[[card]]']) {
    writeFileSync(join(own, 'en/test.html'), wrong);
    expect(() => answer(own, 'en', 'test')).toThrow('en/test.html');
  }
  rmSync(own, { recursive: true, force: true });
});

describe('what the container serves', () => {
  const out = mkdtempSync(join(tmpdir(), 'mail-'));
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  test('one file for each mail and language, with words and an ETag of its content', () => {
    const index = build(folder, out);
    for (const mail of Object.keys(MAILS)) {
      for (const language of languages) {
        const file = JSON.parse(readFileSync(join(out, mail, `${language}.json`), 'utf8'));
        expect(file.words).toEqual(words[language][mail]);
        expect(file.text).not.toMatch(/^Subject:/);
        expect(index.etags[mail][language]).toMatch(/^"[0-9a-f]{64}"$/);
      }
    }
    expect(new Set(Object.values(index.etags).flatMap(Object.values)).size).toBe(9);
    expect(pick(index, 'alert', 'de-CH')).toBe('de');
    for (const tag of ['fr', '', undefined, '../en', '__proto__']) {
      expect(pick(index, 'alert', tag)).toBe('en');
    }
  });
});
