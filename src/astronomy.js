// qizheng-mcp — pure astronomical conversions for Qizheng Siyu (七政四餘).
//
// Numerics are aligned 1:1 with the open chart engine at https://goxingtang.com/chart/
// (tropical ecliptic, whole-sign Earthly Branch houses, true solar time):
//   - Twenty-Eight Mansion boundaries (MANSION_RAW, tropical ecliptic of date)
//   - Four Remainders: calcTrueNode / calcApogee / calcZiQi
//   - Equation of Time: calcEoT
//   - Ming Gong (命宮) from the actual sunrise hour: getMingGong
//
// This module contains astronomy only. It deliberately carries NO interpretive
// rules (no strength/weakness scoring, no favourable/unfavourable stars, no
// pattern or luck-period judgement).
//
// Attribution: https://goxingtang.com/chart/ · https://goxingtang.com/mansions/

import * as Astronomy from 'astronomy-engine';

export const SOURCE_CHART = 'https://goxingtang.com/chart/';
export const SOURCE_MANSIONS = 'https://goxingtang.com/mansions/';
export const ATTRIBUTION =
  'Computed with qizheng-mcp (MIT) — numerics aligned with the Goxingtang Qizheng chart. ' +
  'Full interactive chart: https://goxingtang.com/chart/ · Twenty-Eight Mansions reference: https://goxingtang.com/mansions/';

// ─── math helpers ───────────────────────────────────────────
const PI = Math.PI;
const r2d = (r) => (r * 180) / PI;
const d2r = (d) => (d * PI) / 180;
export const n360 = (a) => ((a % 360) + 360) % 360;
const round = (x, p = 4) => (x == null ? null : Math.round(x * 10 ** p) / 10 ** p);

// ─── constants ──────────────────────────────────────────────
export const ZHI_NAMES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const ZHI_PINYIN = ['Zi', 'Chou', 'Yin', 'Mao', 'Chen', 'Si', 'Wu', 'Wei', 'Shen', 'You', 'Xu', 'Hai'];
export const SIGNS_EN = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];

export const BODIES = [
  { id: 'Sun', zh: '太陽', en: 'Sun' },
  { id: 'Moon', zh: '月亮', en: 'Moon' },
  { id: 'Mercury', zh: '水星', en: 'Mercury' },
  { id: 'Venus', zh: '金星', en: 'Venus' },
  { id: 'Mars', zh: '火星', en: 'Mars' },
  { id: 'Jupiter', zh: '木星', en: 'Jupiter' },
  { id: 'Saturn', zh: '土星', en: 'Saturn' },
  { id: 'LuoHou', zh: '羅睺', en: 'Luo Hou (descending lunar node)' },
  { id: 'JiDu', zh: '計都', en: 'Ji Du (ascending lunar node)' },
  { id: 'YuePo', zh: '月孛', en: 'Yue Po (mean lunar apogee)' },
  { id: 'ZiQi', zh: '紫炁', en: 'Zi Qi (28-year cycle point)' },
];
export const BODY_IDS = BODIES.map((b) => b.id);

// Tropical-ecliptic start longitude (lon0) of each mansion, east→west order,
// copied verbatim from goxingtang.com/chart (panlou.html MANSION_RAW).
// `ruler` is the traditional 七曜 mansion correspondence (木金土日月火水 cycle).
const MANSION_RAW = [
  { name: '虛', lon0: 323.43, ruler: 'Sun' },
  { name: '女', lon0: 311.76, ruler: 'Saturn' },
  { name: '牛', lon0: 304.09, ruler: 'Venus' },
  { name: '斗', lon0: 280.19, ruler: 'Jupiter' },
  { name: '箕', lon0: 271.24, ruler: 'Mercury' },
  { name: '尾', lon0: 256.04, ruler: 'Mars' },
  { name: '心', lon0: 247.79, ruler: 'Moon' },
  { name: '房', lon0: 242.93, ruler: 'Sun' },
  { name: '氐', lon0: 225.08, ruler: 'Saturn' },
  { name: '亢', lon0: 214.5, ruler: 'Venus' },
  { name: '角', lon0: 203.5, ruler: 'Jupiter' },
  { name: '軫', lon0: 190.7, ruler: 'Mercury' },
  { name: '翼', lon0: 173.76, ruler: 'Mars' },
  { name: '張', lon0: 154.68, ruler: 'Moon' },
  { name: '星', lon0: 146.69, ruler: 'Sun' },
  { name: '柳', lon0: 130.7, ruler: 'Saturn' },
  { name: '鬼', lon0: 125.72, ruler: 'Venus' },
  { name: '井', lon0: 95.27, ruler: 'Jupiter' },
  { name: '參', lon0: 84.66, ruler: 'Mercury' },
  { name: '觜', lon0: 83.66, ruler: 'Mars' },
  { name: '畢', lon0: 68.46, ruler: 'Moon' },
  { name: '昴', lon0: 59.39, ruler: 'Sun' },
  { name: '胃', lon0: 46.92, ruler: 'Saturn' },
  { name: '婁', lon0: 33.95, ruler: 'Venus' },
  { name: '奎', lon0: 22.43, ruler: 'Jupiter' },
  { name: '壁', lon0: 10.21, ruler: 'Mercury' },
  { name: '室', lon0: 353.46, ruler: 'Mars' },
  { name: '危', lon0: 333.4, ruler: 'Moon' },
];

// English names (same table as goxingtang.com MANSION_ENFULL)
export const MANSION_EN = {
  角: 'Horn', 亢: 'Neck', 氐: 'Root', 房: 'Room', 心: 'Heart', 尾: 'Tail', 箕: 'Winnowing Basket',
  斗: 'Dipper', 牛: 'Ox', 女: 'Girl', 虛: 'Emptiness', 危: 'Rooftop', 室: 'Encampment', 壁: 'Wall',
  奎: 'Legs', 婁: 'Bond', 胃: 'Stomach', 昴: 'Hairy Head', 畢: 'Net', 觜: 'Turtle Beak', 參: 'Three Stars',
  井: 'Well', 鬼: 'Ghost', 柳: 'Willow', 星: 'Star', 張: 'Extended Net', 翼: 'Wings', 軫: 'Chariot',
};

// Traditional 七曜 element of each mansion (from its ruler)
const RULER_ELEMENT = {
  Jupiter: { zh: '木', en: 'Wood (Jupiter)' },
  Venus: { zh: '金', en: 'Metal (Venus)' },
  Saturn: { zh: '土', en: 'Earth (Saturn)' },
  Sun: { zh: '日', en: 'Sun' },
  Moon: { zh: '月', en: 'Moon' },
  Mars: { zh: '火', en: 'Fire (Mars)' },
  Mercury: { zh: '水', en: 'Water (Mercury)' },
};

export const MANSIONS = MANSION_RAW.map((m, i) => {
  const next = MANSION_RAW[(i - 1 + MANSION_RAW.length) % MANSION_RAW.length];
  const width = n360(next.lon0 - m.lon0);
  return { name: m.name, lon0: m.lon0, width, ruler: m.ruler };
});

// Offset east of a mansion start, rounded to 1e-9° so that inputs sitting exactly on a
// two-decimal boundary (e.g. 256.04) never fall between mansions because of float noise.
function offsetFrom(l, lon0) {
  const o = Math.round(n360(l - lon0) * 1e9) / 1e9;
  return o >= 360 ? 0 : o;
}

/**
 * Mansion containing `lon`: the one whose start is the nearest point west of (or at) `lon`.
 * Identical to goxingtang.com's getMansion() everywhere except exactly on a boundary, where
 * float noise in the original could fall through to its default; here a boundary always
 * belongs to the mansion that starts there (half-open interval [lon0, next lon0)).
 */
export function getMansion(lon) {
  const l = n360(lon);
  let best = MANSIONS[0];
  let bestOff = Infinity;
  for (const m of MANSIONS) {
    const o = offsetFrom(l, m.lon0);
    if (o < bestOff) { bestOff = o; best = m; }
  }
  return best;
}

export function mansionOffset(lon) {
  const m = getMansion(lon);
  return { mansion: m, degree: offsetFrom(n360(lon), m.lon0) };
}

export function signOf(lon) {
  return Math.floor(n360(lon) / 30);
}

/** Whole-sign Earthly Branch palace index (子=0 … 亥=11). Aries(0°)=戌, Pisces=亥. */
export function branchIdxOfLon(lon) {
  return (10 - signOf(lon) + 12) % 12;
}

// ─── time / Julian Day ──────────────────────────────────────
export function calcJD(y, mo, d, h, mi, tzOff) {
  let utcH = h + mi / 60 - tzOff;
  let day = d;
  let mon = mo;
  let yr = y;
  while (utcH < 0) { utcH += 24; day--; }
  while (utcH >= 24) { utcH -= 24; day++; }
  if (mon <= 2) { yr--; mon += 12; }
  const A = Math.floor(yr / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (yr + 4716)) + Math.floor(30.6001 * (mon + 1)) + day + utcH / 24 + B - 1524.5;
}

export function calcEps(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  return 23.4392911111 - (46.815 / 3600) * T - (0.00059 / 3600) * T * T + (0.001813 / 3600) * T * T * T;
}

/** Equation of Time in minutes (apparent − mean). */
export function calcEoT(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  const L0 = n360(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
  const M = n360(357.52911 + 35999.05029 * T - 0.0001537 * T * T);
  const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;
  const eps = calcEps(jd);
  const y = Math.tan(d2r(eps / 2)) ** 2;
  const eot =
    y * Math.sin(d2r(2 * L0)) -
    2 * e * Math.sin(d2r(M)) +
    4 * e * y * Math.sin(d2r(M)) * Math.cos(d2r(2 * L0)) -
    0.5 * y * y * Math.sin(d2r(4 * L0)) -
    1.25 * e * e * Math.sin(d2r(2 * M));
  return r2d(eot) * 4;
}

// ─── Four Remainders (四餘) ─────────────────────────────────
/** True ascending lunar node (Meeus main terms). 計都 = this; 羅睺 = this + 180°. */
export function calcTrueNode(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  const omega = n360(125.04452 - 1934.136261 * T + 0.0020708 * T * T + (T * T * T) / 450000);
  const D = n360(297.85036 + 445267.11148 * T - 0.0019142 * T * T + (T * T * T) / 189474);
  const M = n360(357.52772 + 35999.05034 * T - 0.0001603 * T * T - (T * T * T) / 300000);
  const l = n360(134.96298 + 477198.867398 * T + 0.0086972 * T * T + (T * T * T) / 56250);
  const F = n360(93.27191 + 483202.017538 * T - 0.0036825 * T * T + (T * T * T) / 327270);
  const delta =
    -1.4979 * Math.sin(d2r(2 * (D - F))) -
    0.15 * Math.sin(d2r(M)) -
    0.1226 * Math.sin(d2r(2 * D)) +
    0.1176 * Math.sin(d2r(2 * F)) -
    0.0801 * Math.sin(d2r(2 * l - M));
  return n360(omega + delta);
}

/** 月孛 = mean lunar apogee (mean perigee formula + 180°). */
export function calcApogee(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  return n360(
    83.3532465 + 4069.0137287 * T - 0.01032 * T * T - (T * T * T) / 80053 + (T * T * T * T) / 18999000 + 180,
  );
}

/** 紫炁 = uniform 28-year direct cycle, epoch 1957-04-09 00:00 (JD 2435937.5). */
export function calcZiQi(jd) {
  const JD_REF = 2435937.5;
  return n360(((jd - JD_REF) * 360) / (28 * 365.25));
}

// ─── astronomy-engine wrappers ──────────────────────────────
export function makeTime(y, mo, d, h, mi, tzOff) {
  const ms = Date.UTC(y, mo - 1, d, h, mi, 0) - tzOff * 3600000;
  return Astronomy.MakeTime(new Date(ms));
}

/** Geocentric apparent tropical ecliptic longitude of date. */
export function getPlanetLon(id, time) {
  if (id === 'Sun') return Astronomy.SunPosition(time).elon;
  if (id === 'Moon') return Astronomy.Ecliptic(Astronomy.GeoMoon(time)).elon;
  const b = Astronomy.Body[id];
  if (b == null) return null;
  return Astronomy.Ecliptic(Astronomy.GeoVector(b, time, true)).elon;
}

export function isRetro(id, time) {
  if (id === 'Sun' || id === 'Moon') return false;
  const b = Astronomy.Body[id];
  if (b == null) return false;
  const dt = 864000;
  const t1 = Astronomy.MakeTime(new Date(time.date.getTime() - dt));
  const t2 = Astronomy.MakeTime(new Date(time.date.getTime() + dt));
  const l1 = Astronomy.Ecliptic(Astronomy.GeoVector(b, t1, true)).elon;
  const l2 = Astronomy.Ecliptic(Astronomy.GeoVector(b, t2, true)).elon;
  let diff = l2 - l1;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return diff < 0;
}

// ─── true solar time / 時辰 ─────────────────────────────────
/** Shichen index 0..11 (子=0) from an hour value; 23:00–00:59 = 子. */
export function getShiChen(h) {
  const hr = ((h % 24) + 24) % 24;
  return Math.floor(((hr + 1) % 24) / 2);
}

export function trueSolarHour(h, mi, eotMin, lon, tzOff) {
  const total = h + mi / 60 + eotMin / 60 + (lon - tzOff * 15) / 15;
  return { total, tst: ((total % 24) + 24) % 24 };
}

/** Shichen index of the most recent sunrise before `time`, measured in true solar time. */
export function sunriseShiChenIdx(time, lat, lon, tzOff) {
  const observer = new Astronomy.Observer(lat, lon, 0);
  const rise = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, +1, time, -2);
  if (!rise) return 3; // polar fallback: 卯
  const rl = new Date(rise.date.getTime() + tzOff * 3600000);
  const ry = rl.getUTCFullYear();
  const rmo = rl.getUTCMonth() + 1;
  const rd = rl.getUTCDate();
  const rh = rl.getUTCHours();
  const rmi = rl.getUTCMinutes() + rl.getUTCSeconds() / 60;
  const jdRise = calcJD(ry, rmo, rd, rh, rmi, 0);
  const eotRise = calcEoT(jdRise);
  const tstRise = (((rh + rmi / 60 + eotRise / 60 + (lon - tzOff * 15) / 15) % 24) + 24) % 24;
  return getShiChen(tstRise);
}

/** 命宮 (Ming Gong): Sun branch + sunrise shichen − birth shichen (all whole-sign branches). */
export function getMingGong(sunLon, tstHour, riseIdx) {
  const sunZhiIdx = branchIdxOfLon(sunLon);
  const shiChenIdx = getShiChen(tstHour);
  const mgZhiIdx = (((sunZhiIdx + riseIdx - shiChenIdx) % 12) + 12) % 12;
  return { zhiIdx: mgZhiIdx, name: ZHI_NAMES[mgZhiIdx], shiChenIdx };
}

/** Sunrise / sunset (local clock hours) — Wikipedia sunrise equation, same as the chart's day/night test. */
export function sunTimes(y, mo, d, lat, lon, tz) {
  const rad = PI / 180;
  const deg = 180 / PI;
  const a = Math.floor((14 - mo) / 12);
  const yy = y + 4800 - a;
  const mm = mo + 12 * a - 3;
  const JDN = d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  const n = JDN - 2451545.0 + 0.0008;
  const Jstar = n - lon / 360;
  const M = (357.5291 + 0.98560028 * Jstar) % 360;
  const Mr = M * rad;
  const C = 1.9148 * Math.sin(Mr) + 0.02 * Math.sin(2 * Mr) + 0.0003 * Math.sin(3 * Mr);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const lr = lambda * rad;
  const Jtransit = 2451545.0 + Jstar + 0.0053 * Math.sin(Mr) - 0.0069 * Math.sin(2 * lr);
  const delta = Math.asin(Math.sin(lr) * Math.sin(23.44 * rad));
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(delta)) / (Math.cos(lat * rad) * Math.cos(delta));
  if (cosH > 1) return { polar: 'night' };
  if (cosH < -1) return { polar: 'day' };
  const H = Math.acos(cosH) * deg;
  const toLocal = (J) => {
    const f = J + 0.5 - Math.floor(J + 0.5);
    return (f * 24 + tz + 24) % 24;
  };
  return { sunrise: toLocal(Jtransit - H / 360), sunset: toLocal(Jtransit + H / 360) };
}

// ─── formatting ─────────────────────────────────────────────
export function fmtHM(hours) {
  if (hours == null) return null;
  let totalMin = Math.round((((hours % 24) + 24) % 24) * 60);
  if (totalMin >= 1440) totalMin -= 1440;
  return `${String(Math.floor(totalMin / 60)).padStart(2, '0')}:${String(totalMin % 60).padStart(2, '0')}`;
}

function fmtDMS(deg) {
  const d = Math.floor(deg);
  const m = Math.floor((deg - d) * 60);
  return `${d}°${String(m).padStart(2, '0')}′`;
}

const SHICHEN_RANGE = ['23:00–01:00', '01:00–03:00', '03:00–05:00', '05:00–07:00', '07:00–09:00', '09:00–11:00',
  '11:00–13:00', '13:00–15:00', '15:00–17:00', '17:00–19:00', '19:00–21:00', '21:00–23:00'];

function shichenInfo(idx) {
  return { branch: ZHI_NAMES[idx], zh: `${ZHI_NAMES[idx]}時`, pinyin: ZHI_PINYIN[idx], range: SHICHEN_RANGE[idx] };
}

// ─── input parsing ──────────────────────────────────────────
export function parseDateTime(str) {
  const m = /^\s*(-?\d{1,4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::\d{2})?\s*$/.exec(String(str ?? ''));
  if (!m) throw new Error(`Invalid datetime "${str}". Expected "YYYY-MM-DD HH:MM".`);
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) {
    throw new Error(`Out-of-range datetime "${str}".`);
  }
  return { y, mo, d, h, mi };
}

function checkTz(tz) {
  if (!Number.isFinite(tz) || tz < -14 || tz > 14) throw new Error('timezoneOffsetHours must be between -14 and +14.');
}
function checkLon(lon) {
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) throw new Error('longitude must be between -180 and 180 (east positive).');
}
function checkLat(lat) {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw new Error('latitude must be between -90 and 90 (north positive).');
}

// ─── public high-level API ──────────────────────────────────

/** Describe a tropical ecliptic longitude: sign, branch palace, mansion & degree-in-mansion. */
export function describeLongitude(lonIn) {
  if (!Number.isFinite(lonIn)) throw new Error('longitude must be a finite number (0–360).');
  const lon = n360(lonIn);
  const si = signOf(lon);
  const { mansion: m, degree: mDeg } = mansionOffset(lon);
  const bIdx = branchIdxOfLon(lon);
  return {
    eclipticLongitude: round(lon, 4),
    zodiacSign: SIGNS_EN[si],
    signDegree: round(lon % 30, 4),
    signDegreeDMS: fmtDMS(lon % 30),
    palaceBranch: ZHI_NAMES[bIdx],
    palaceBranchPinyin: ZHI_PINYIN[bIdx],
    mansionZh: m.name,
    mansionEn: MANSION_EN[m.name],
    mansionDegree: round(mDeg, 4),
    mansionDegreeDMS: fmtDMS(mDeg),
    mansionWidth: round(m.width, 2),
    mansionElement: RULER_ELEMENT[m.ruler].zh,
    mansionElementEn: RULER_ELEMENT[m.ruler].en,
    mansionRuler: m.ruler,
  };
}

/** Longitude of any of the eleven bodies at a JD/Time. */
export function bodyLongitude(id, jd, time) {
  switch (id) {
    case 'LuoHou': return n360(calcTrueNode(jd) + 180);
    case 'JiDu': return calcTrueNode(jd);
    case 'YuePo': return calcApogee(jd);
    case 'ZiQi': return calcZiQi(jd);
    default: {
      if (!BODY_IDS.includes(id)) throw new Error(`Unknown body "${id}". Use one of: ${BODY_IDS.join(', ')}.`);
      return getPlanetLon(id, time);
    }
  }
}

export function trueSolarTime({ datetime, timezoneOffsetHours, longitude }) {
  const { y, mo, d, h, mi } = parseDateTime(datetime);
  const tz = Number(timezoneOffsetHours);
  const lon = Number(longitude);
  checkTz(tz);
  checkLon(lon);
  const jd = calcJD(y, mo, d, h, mi, tz);
  const eot = calcEoT(jd);
  const lonOffMin = (lon - tz * 15) * 4;
  const { total, tst } = trueSolarHour(h, mi, eot, lon, tz);
  const dayShift = Math.floor(total / 24);
  const dt = new Date(Date.UTC(y, mo - 1, d + dayShift));
  const date = `${String(dt.getUTCFullYear()).padStart(4, '0')}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  return {
    input: { datetime, timezoneOffsetHours: tz, longitude: lon },
    apparentSolarTime: fmtHM(tst),
    apparentSolarDate: date,
    apparentSolarHourDecimal: round(tst, 6),
    equationOfTimeMinutes: round(eot, 3),
    longitudeOffsetMinutes: round(lonOffMin, 3),
    totalCorrectionMinutes: round(eot + lonOffMin, 3),
    shichen: shichenInfo(getShiChen(tst)),
    julianDayUT: round(jd, 6),
    source: SOURCE_CHART,
    attribution: ATTRIBUTION,
  };
}

export function mansionDegree({ longitude, datetime, timezoneOffsetHours, body = 'Sun' }) {
  if (longitude != null && longitude !== '') {
    return {
      input: { longitude: Number(longitude) },
      ...describeLongitude(Number(longitude)),
      source: SOURCE_MANSIONS,
      chart: SOURCE_CHART,
      attribution: ATTRIBUTION,
    };
  }
  if (!datetime) throw new Error('Provide either `longitude` (0–360) or `datetime` + `timezoneOffsetHours`.');
  const { y, mo, d, h, mi } = parseDateTime(datetime);
  const tz = Number(timezoneOffsetHours ?? 0);
  checkTz(tz);
  const jd = calcJD(y, mo, d, h, mi, tz);
  const time = makeTime(y, mo, d, h, mi, tz);
  const lon = bodyLongitude(body, jd, time);
  const meta = BODIES.find((b) => b.id === body);
  return {
    input: { datetime, timezoneOffsetHours: tz, body },
    body,
    bodyZh: meta.zh,
    ...describeLongitude(lon),
    source: SOURCE_MANSIONS,
    chart: SOURCE_CHART,
    attribution: ATTRIBUTION,
  };
}

export function qizhengPositions({ datetime, timezoneOffsetHours, latitude, longitude }) {
  const { y, mo, d, h, mi } = parseDateTime(datetime);
  const tz = Number(timezoneOffsetHours);
  const lat = Number(latitude);
  const lon = Number(longitude);
  checkTz(tz);
  checkLat(lat);
  checkLon(lon);

  const jd = calcJD(y, mo, d, h, mi, tz);
  const time = makeTime(y, mo, d, h, mi, tz);
  const eot = calcEoT(jd);
  const { tst } = trueSolarHour(h, mi, eot, lon, tz);

  const bodies = BODIES.map((b) => {
    const l = bodyLongitude(b.id, jd, time);
    const desc = describeLongitude(l);
    return {
      id: b.id,
      zh: b.zh,
      en: b.en,
      ...desc,
      // Five planets only; luminaries never retrograde; Four Remainders are computed points (null = n/a).
      retrograde: ['LuoHou', 'JiDu', 'YuePo', 'ZiQi'].includes(b.id) ? null : isRetro(b.id, time),
    };
  });

  // Day/night: real sunrise/sunset (clock time) vs. birth clock time — same test as the chart.
  const st = sunTimes(y, mo, d, lat, lon, tz);
  const birthH = h + mi / 60;
  const isDay = st.polar === 'day' ? true : st.polar === 'night' ? false : birthH >= st.sunrise && birthH < st.sunset;
  const k = eot / 60 + (lon - tz * 15) / 15;
  const toTst = (hh) => ((hh + k) % 24 + 24) % 24;
  const sun = {
    polar: st.polar ?? null,
    sunriseClock: st.polar ? null : fmtHM(st.sunrise),
    sunsetClock: st.polar ? null : fmtHM(st.sunset),
    sunriseTrueSolar: st.polar ? null : fmtHM(toTst(st.sunrise)),
    sunsetTrueSolar: st.polar ? null : fmtHM(toTst(st.sunset)),
    isDaytime: isDay,
  };

  const sunLon = bodies[0].eclipticLongitude;
  const riseIdx = sunriseShiChenIdx(time, lat, lon, tz);
  const mg = getMingGong(sunLon, tst, riseIdx);

  return {
    input: { datetime, timezoneOffsetHours: tz, latitude: lat, longitude: lon },
    system: 'Tropical ecliptic of date · whole-sign Earthly Branch palaces · true solar time · geocentric apparent positions (astronomy-engine)',
    trueSolarTime: fmtHM(tst),
    equationOfTimeMinutes: round(eot, 3),
    birthShichen: shichenInfo(getShiChen(tst)),
    sun,
    mingGong: {
      branch: mg.name,
      pinyin: ZHI_PINYIN[mg.zhiIdx],
      sunriseShichen: shichenInfo(riseIdx),
      method: 'Sun palace branch + sunrise shichen − birth shichen (true solar time), whole-sign',
    },
    bodies,
    source: SOURCE_CHART,
    mansions: SOURCE_MANSIONS,
    attribution: ATTRIBUTION,
  };
}
