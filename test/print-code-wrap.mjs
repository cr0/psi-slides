/*
 * print-code-wrap · on paper a code block never loses a character
 *
 * pre carries overflow-x: auto for the screen, and print used to set it
 * visible so a long line could run into the outer margin. That margin ends:
 * a 76-character log line lost its last column at the sheet's edge, and a
 * 120-character shell one-liner lost a third of itself. Print now wraps
 * (pre-wrap, overflow-wrap: anywhere). The projection keeps scaling a wide
 * block instead, so the audience half asserts that nothing changed there.
 *
 * Its own fixture deck: the assertion is about line length, and no lecture
 * owes this spec a 120-character fence.
 */
import fs from 'node:fs';
import { tmpDir } from './tmp.mjs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { serve, ROOT } from './harness.mjs';

export const name = 'print-code-wrap · a long code line wraps on paper and is never cut';
export const lecture = 'tutorial';   // built for other specs already; unused here
export const view = 'audience';

const L80 = 'Event    Recipient   IBAN                     Amount   Purpose   Hash  2af6END80';
const L120 = 'printf "%s" "$payload" | openssl dgst -sha256 -hmac "$key" -binary | xxd -p -c 256 > out.hex && cat out.hex ;:;   END120';

const SOURCE = `---
title: T
---

## title: {#title}

## free: Eighty {.wide #eighty}

A log excerpt.

\`\`\`text
${L80}
\`\`\`

## free: One hundred twenty {.wide #onetwenty}

A shell line.

\`\`\`bash
${L120}
\`\`\`
`;

export async function run({ page, report }) {
  const { ok } = report;
  ok(L80.length === 80 && L120.length === 120, 'the fixture lines are 80 and 120 characters',
     `${L80.length} / ${L120.length}`);

  const dir = tmpDir('psi-prewrap-');
  fs.writeFileSync(path.join(dir, 'source.md'), SOURCE);
  const built = spawnSync(process.execPath,
    [path.join(ROOT, 'build.js'), path.join(dir, 'source.md')],
    { cwd: ROOT, encoding: 'utf8' });
  ok(built.status === 0, 'the fixture deck builds', (built.stdout || '') + (built.stderr || ''));
  if (built.status !== 0) return;

  const { server, port } = await serve(dir);
  try {
    for (const view of ['print', 'print-notes']) {
      await page.emulateMedia({ media: 'print' });
      // An A4 text column at 96 dpi is about 600 px; 794 is the whole sheet.
      await page.setViewportSize({ width: 794, height: 1123 });
      await page.goto(`http://127.0.0.1:${port}/${view}.html`, { waitUntil: 'load' });
      await page.waitForTimeout(300);
      const pres = await page.evaluate(() => [...document.querySelectorAll('pre')].map(p => {
        const r = p.getBoundingClientRect();
        return {
          text: p.textContent,
          overflow: p.scrollWidth - p.clientWidth,
          right: Math.round(r.right),
          lines: Math.round(r.height / parseFloat(getComputedStyle(p).lineHeight || '16')),
        };
      }));
      ok(pres.length === 2, `${view}: both fences are drawn`, JSON.stringify(pres.map(p => p.text.slice(0, 20))));
      for (const p of pres) {
        const tag = p.text.includes('END120') ? '120' : '80';
        ok(p.overflow <= 1, `${view}: the ${tag}-character pre has no horizontal overflow`,
           `scrollWidth - clientWidth = ${p.overflow}`);
        ok(p.right <= 794, `${view}: the ${tag}-character pre stays on the sheet`, `right edge ${p.right}`);
        ok(p.text.includes(tag === '120' ? L120 : L80), `${view}: every character of the ${tag} line is there`);
      }
    }

    // The projection is not paper: it keeps one line per source line.
    await page.emulateMedia({ media: 'screen' });
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(`http://127.0.0.1:${port}/audience.html`, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    const ws = await page.evaluate(() => getComputedStyle(document.querySelector('pre')).whiteSpace);
    ok(ws === 'pre', 'the projection still sets code without wrapping', ws);
  } finally {
    server.close();
  }
}
