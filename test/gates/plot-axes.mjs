/*
 * A plot's axis titles stand clear of its tick labels at any aspect.
 *
 * The tick rows and the titles were placed a fixed number of grid units off
 * the frame (0.2 and 0.55 below it, 0.12 and 0.62 left of it), and a grid
 * unit is not a label: on a flat plot in a fine grid - CYS T03
 * `#birthday-bound`, transcribed below - 0.35 of a unit was about 8 px, half
 * a line of small type, and "Personen im Raum" stood on the ticks 100 and
 * 150. Each offset is now the larger of the unit figure and what the labels
 * measure, so a plot that had room draws exactly as before.
 *
 * The other half: the pair check in dgOverlapWarnings looks at authored
 * elements only, so it could never see this. Plots get a check of their own,
 * and the census below asserts it stays quiet on the fixed geometry; that it
 * speaks when the offsets are wrong was checked by reverting them by hand.
 */
import { render } from './harness.mjs';
import { parseDrawOpener, drawCompilerAttrs } from '../../tails.mjs';
import { DG_FONT, DG_LINE_H } from '../../diagram-core.mjs';

export const name = 'plot-axes: axis titles stand clear of the tick labels';

const FLAT = `plot bd "Personen im Raum" "Wahrscheinlichkeit in %" at 0,0 w 7.0 aspect 3.8:1 x 0,300 y 0,100 tick 50
edge pair bd@0,bd@0 -- bd@300,bd@100 via bd@23,bd@50.7 bd@57,bd@99 bd@150,bd@100 {.smooth .thick .bold}`;
const TALL = `plot p "x" "y" at 0,0 w 3 aspect 1:1.4 x 0,1000 y 0,1000 tick 250`;

const pos = (svg, id) => {
  const m = svg.match(new RegExp(`data-lab="${id}--l"[^>]*transform="translate\\(([-\\d.]+),([-\\d.]+)\\)`));
  return m ? [+m[1], +m[2]] : null;
};

export async function run({ report }) {
  const { ok } = report;
  const smallH = DG_FONT * 0.8 * DG_LINE_H;
  for (const [label, body, head, p, ytop] of [
    ['flat 3.8:1 in a 60x23 grid', FLAT, drawCompilerAttrs(parseDrawOpener('::: draw 60x23 frame 9.1x7.5')), 'bd', 'bd-yt-2'],
    ['upright with a four-digit y tick', TALL, '', 'p', 'p-yt-4'],
  ]) {
    const r = render(body, head);
    ok(r.ok, `${label}: compiles`, r.msg);
    if (!r.ok) continue;
    const xt = pos(r.print, `${p}-xt-0`), xl = pos(r.print, `${p}-xl`);
    const yt = pos(r.print, ytop), yl = pos(r.print, `${p}-yl`);
    ok(xt && xl && yt && yl, `${label}: the four labels are drawn`);
    if (!(xt && xl && yt && yl)) continue;
    ok(xl[1] - xt[1] >= smallH + 2,
      `${label}: the x title is a whole line plus a gap below the tick row`,
      `${(xl[1] - xt[1]).toFixed(1)} px between centres, a line is ${smallH}`);
    // yt is right-anchored at its point; the turned title is centred on its own.
    ok(yt[0] - yl[0] >= 9 * 0.8 * 3 * 0.5 + smallH / 2,
      `${label}: the y title stands left of the widest tick`, `${(yt[0] - yl[0]).toFixed(1)} px`);
    ok(!r.warns.some(w => /axis title/.test(w)),
      `${label}: the compiler reports no axis-title overlap`, r.warns.join(' | '));
  }
}
