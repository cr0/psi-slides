/*
 * A draw box has a card's corner, on screen.
 *
 * Cards and boxes round with border-radius: var(--radius-card), 0.3em of the
 * type they hold. A `::: draw` box used to round with rx: 4px, and a px
 * inside an SVG is a user unit, so its corner scaled with the viewBox: on a
 * real deck 9.1 px beside a card's 10.2, less on a figure the slide's height
 * caps, and a `.round` container 29.6 px. DIAGRAM_CSS now sets rx to
 * var(--radius-card) on a rect whose font-size is --dg-em, the body em in
 * user units, which DG_CORNER_JS measures per figure. What this spec holds:
 *
 *   - beside a row of cards at body size (.medium), a default box's corner
 *     is the card's corner - a .large or .small card's corner follows its
 *     own type, as it always has, and a figure's type is the body's;
 *   - `.round` keeps its proportion to the default (13 to 4, so 3.25x) and
 *     `.sharp` stays square;
 *   - a figure capped by the slide's height, whose labels land under the
 *     body size, still draws the body's corner - the case a static rx can
 *     never get right;
 *   - a resized window re-measures;
 *   - print.html gets the same corner on screen and under print media.
 *
 * Its own deck, for the reason test/README.md gives: no lecture puts a box
 * beside a card at a known size, and none owes this spec a capped figure.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { serve, ROOT } from './harness.mjs';

export const name = 'figure corners';
export const lecture = 'diagrams';
export const view = 'audience';

const FIXTURE = `---
title: Corners
collapse: none
---

## figure: Box beside card {.full #pair}

::: draw
box a "Plain" at 0,0
box r "Round" right of a {.round}
box s "Sharp" right of r {.sharp}
:::

::: cards 2 {.medium}
- **One**\\
  a card
- **Two**\\
  another card
:::

## figure: Capped by the height {.wide #tall}

::: draw
box t1 "One" at 0,0
box t2 "Two" below t1
box t3 "Three" below t2
box t4 "Four" below t3
box t5 "Five" below t4
box t6 "Six" below t5
box t7 "Seven" below t6
:::
`;

function buildFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psi-corners-'));
  fs.writeFileSync(path.join(dir, 'source.md'), FIXTURE);
  const r = spawnSync(process.execPath,
    [path.join(ROOT, 'build.js'), path.join(dir, 'source.md'), '--no-optimize-images'],
    { cwd: ROOT, encoding: 'utf8' });
  return { dir, status: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

// Corners in screen px, per box id, and the figure's own numbers beside them:
// the body em on screen and whether the labels landed at it.
const corners = (page, sel) => page.evaluate((sel) => {
  const svg = document.querySelector(sel + ' svg.psi-diagram');
  if (!svg) return null;
  const m = svg.getScreenCTM();
  const T = svg.getBoundingClientRect().width / svg.clientWidth;
  const out = { em: parseFloat(getComputedStyle(svg).fontSize) * T, unit: m.a,
                dgEm: svg.style.getPropertyValue('--dg-em') };
  for (const g of svg.querySelectorAll('g.dg-el.dg-box')) {
    const rc = g.querySelector(':scope > rect:not(.dg-lift)');
    if (rc) out[g.id.replace(/^psiINT-dg\d+-/, '')] = parseFloat(getComputedStyle(rc).rx) * m.a;
  }
  const card = document.querySelector(sel + ' .cards li');
  if (card) out.card = parseFloat(getComputedStyle(card).borderTopLeftRadius);
  return out;
}, sel);

const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

export async function run({ page, report, walkTo }) {
  const { ok } = report;
  const fix = buildFixture();
  ok(fix.status === 0, 'the fixture deck builds', fix.out);
  if (fix.status !== 0) return;
  const { server, port } = await serve(fix.dir);
  try {
    await page.goto(`http://127.0.0.1:${port}/audience.html#pair`, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    let c = await corners(page, '#pair');
    ok(c && c.card > 0 && near(c.a, c.card),
      'a default box has the card\'s corner on screen', JSON.stringify(c));
    ok(c && near(c.r, c.a * 3.25), '.round keeps 3.25x the default corner', JSON.stringify(c));
    ok(c && c.s === 0, '.sharp stays square', JSON.stringify(c));

    await page.evaluate(() => { location.hash = '#tall'; });
    await page.waitForTimeout(800);
    c = await corners(page, '#tall');
    // Capped: a base label is 15 units, so its screen size is 15 * unit; at
    // the body size that is the em. Under it means the height bound.
    ok(c && c.unit * 15 < c.em * 0.9, 'the tall figure is capped below the body size',
      JSON.stringify(c));
    ok(c && near(c.t1, 0.3 * c.em), 'a capped figure still draws the body\'s corner (0.3em)',
      JSON.stringify(c));

    await page.setViewportSize({ width: 1000, height: 700 });
    await page.waitForTimeout(800);
    c = await corners(page, '#tall');
    ok(c && near(c.t1, 0.3 * c.em), 'a resized window re-measures the corner', JSON.stringify(c));
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto(`http://127.0.0.1:${port}/print.html`, { waitUntil: 'load' });
    await page.waitForTimeout(500);
    c = await corners(page, '#pair');
    ok(c && c.card > 0 && near(c.a, c.card), 'print.html: a box has the card\'s corner',
      JSON.stringify(c));
    await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(500);
    c = await corners(page, '#pair');
    ok(c && c.card > 0 && near(c.a, c.card), 'print media: a box has the card\'s corner',
      JSON.stringify(c));
    await page.emulateMedia({ media: 'screen' });
  } finally {
    server.close();
    fs.rmSync(fix.dir, { recursive: true, force: true });
  }
}
