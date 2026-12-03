import { TRACKS } from '../src/data/tracks.js';
import { buildPath, validatePath } from '../src/trackPath.js';
for (const t of TRACKS) {
  const p = buildPath(t);
  const v = validatePath(p);
  const ys = p.samples.map(s=>s.y);
  const flag = (v.minRadius < 22 ? ' RADIUS!' : '') + (v.minGap < 6 ? ' GAP!' : '');
  console.log(t.id.padEnd(9), 'len', v.length.toFixed(0).padStart(5), 'minR', v.minRadius.toFixed(1).padStart(6), 'gap', v.minGap.toFixed(1).padStart(7), 'maxY', Math.max(...ys).toFixed(1), flag, v.gapAt ? JSON.stringify(v.gapAt.map(i=>[Math.round(p.samples[i].x),Math.round(p.samples[i].z)])) : '');
}
