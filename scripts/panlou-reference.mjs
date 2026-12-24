// Load the reference calculation functions straight out of goxingtang.com's chart page
// (public/panlou.html on origin/main of the site repo) and evaluate them in isolation,
// so tests can cross-check qizheng-mcp against the live chart logic.
//
// Usage: loadPanlouReference({ repo: '~/goxingtang-site', ref: 'origin/main' })
// Returns null if the repo is not available on this machine.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import * as Astronomy from 'astronomy-engine';

function slice(src, startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  if (a < 0) throw new Error(`panlou.html: marker not found: ${startMarker}`);
  const b = src.indexOf(endMarker, a);
  if (b < 0) throw new Error(`panlou.html: marker not found: ${endMarker}`);
  return src.slice(a, b);
}

export function loadPanlouReference({
  repo = process.env.GOXINGTANG_SITE || join(homedir(), 'goxingtang-site'),
  ref = 'origin/main',
} = {}) {
  if (!existsSync(join(repo, '.git'))) return null;
  let html;
  try {
    html = execFileSync('git', ['-C', repo, 'show', `${ref}:public/panlou.html`], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    return null;
  }
  const zhi = slice(html, 'const ZHI_NAMES', '\n', 0) + '\n' + slice(html, 'const ZHI_SHI_CHEN', '\n');
  const mg = slice(html, 'function getShiChen(h)', '// 小限：');
  const core = slice(html, 'const MANSION_RAW = [', '// 宿名 → 詞條頁');
  const code = `${zhi}\n${mg}\n${core}\n` +
    'return { MANSION_RAW, MANSIONS, getMansion, calcJD, calcEoT, calcTrueNode, calcApogee, calcZiQi, makeTime, ' +
    'sunriseShiChenIdx, getPlanetLon, getShiChen, getMingGong, sunTimes, signOf, n360 };';
  // eslint-disable-next-line no-new-func
  const lib = new Function('Astronomy', 'LANG', code)(Astronomy, 'zh');
  return { lib, html };
}

/** Run panlou's own calculate() pipeline (numerics only) for one chart. */
export function panlouChart(lib, { y, mo, d, h, mi, tz, lat, lon }) {
  const jd = lib.calcJD(y, mo, d, h, mi, tz);
  const time = lib.makeTime(y, mo, d, h, mi, tz);
  const eot = lib.calcEoT(jd);
  const bodies = {};
  for (const id of ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) bodies[id] = lib.getPlanetLon(id, time);
  const nn = lib.calcTrueNode(jd);
  bodies.LuoHou = lib.n360(nn + 180);
  bodies.JiDu = nn;
  bodies.YuePo = lib.calcApogee(jd);
  bodies.ZiQi = lib.calcZiQi(jd);
  const tstTotal = h + mi / 60 + eot / 60 + (lon - tz * 15) / 15;
  const tst = ((tstTotal % 24) + 24) % 24;
  const riseIdx = lib.sunriseShiChenIdx(time, lat, lon, tz);
  const mingGong = lib.getMingGong(bodies.Sun, tst, riseIdx).name;
  const st = lib.sunTimes(y, mo, d, lat, lon, tz);
  const bh = h + mi / 60;
  const isDay = st.polar === 'day' ? true : st.polar === 'night' ? false : bh >= st.sunrise && bh < st.sunset;
  const mansions = {};
  for (const [id, L] of Object.entries(bodies)) {
    const m = lib.getMansion(L);
    mansions[id] = { name: m.name, degree: lib.n360(L - m.lon0) };
  }
  return { eot, tst, bodies, mansions, mingGong, isDay, riseIdx };
}
