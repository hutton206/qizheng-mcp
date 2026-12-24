// qizheng-mcp unit tests — node:assert only.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import * as Q from '../src/astronomy.js';
import { CASES } from './cases.mjs';
import { loadPanlouReference, panlouChart } from '../scripts/panlou-reference.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TOL_DEG = 0.05;
const TOL_MIN = 0.05; // minutes, for EoT / true solar time

let passed = 0;
let failed = 0;
const errs = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✔ ${name}`);
  } catch (e) {
    failed++;
    errs.push([name, e]);
    console.log(`  ✘ ${name}\n    ${e.message}`);
  }
}
const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

// ── reference: live panlou.html if the site repo is present, else committed fixtures ──
const live = loadPanlouReference();
const fixtures = JSON.parse(readFileSync(join(ROOT, 'test/fixtures.json'), 'utf8'));
const refSource = live ? 'LIVE goxingtang-site origin/main:public/panlou.html' : `fixtures (${fixtures.generatedFrom})`;
const refFor = (c) => (live ? panlouChart(live.lib, c) : fixtures.cases[c.label]);

console.log(`\nqizheng-mcp tests  ·  reference = ${refSource}\n`);

let maxLonErr = 0;
let maxMansionErr = 0;
let maxTstErrMin = 0;

console.log('1) Cross-check against goxingtang.com chart logic');
for (const c of CASES) {
  const ref = refFor(c);
  await test(`${c.label}: true solar time & EoT`, () => {
    const r = Q.trueSolarTime({ datetime: c.datetime, timezoneOffsetHours: c.tz, longitude: c.lon });
    const eErr = Math.abs(r.equationOfTimeMinutes - ref.eot);
    const tErr = Math.abs(r.apparentSolarHourDecimal - ref.tst) * 60;
    maxTstErrMin = Math.max(maxTstErrMin, eErr, tErr);
    assert.ok(eErr < TOL_MIN, `EoT diff ${eErr} min`);
    assert.ok(tErr < TOL_MIN, `TST diff ${tErr} min`);
  });
  await test(`${c.label}: eleven bodies, mansions, Ming Gong, day/night`, () => {
    const r = Q.qizhengPositions({ datetime: c.datetime, timezoneOffsetHours: c.tz, latitude: c.lat, longitude: c.lon });
    assert.equal(r.bodies.length, 11);
    for (const b of r.bodies) {
      const dl = angDiff(b.eclipticLongitude, ref.bodies[b.id]);
      maxLonErr = Math.max(maxLonErr, dl);
      assert.ok(dl < TOL_DEG, `${b.id} lon diff ${dl}°`);
      assert.equal(b.mansionZh, ref.mansions[b.id].name, `${b.id} mansion`);
      const dm = Math.abs(b.mansionDegree - ref.mansions[b.id].degree);
      maxMansionErr = Math.max(maxMansionErr, dm);
      assert.ok(dm < TOL_DEG, `${b.id} mansion degree diff ${dm}°`);
      assert.equal(b.palaceBranch, Q.ZHI_NAMES[(10 - Math.floor(ref.bodies[b.id] / 30) + 12) % 12], `${b.id} palace`);
    }
    assert.equal(r.mingGong.branch, ref.mingGong, 'Ming Gong');
    assert.equal(r.sun.isDaytime, ref.isDay, 'day/night');
    assert.equal(r.source, 'https://goxingtang.com/chart/');
  });
  await test(`${c.label}: get_mansion_degree(datetime, Sun) == positions`, () => {
    const r = Q.mansionDegree({ datetime: c.datetime, timezoneOffsetHours: c.tz });
    assert.ok(angDiff(r.eclipticLongitude, ref.bodies.Sun) < TOL_DEG);
    assert.equal(r.mansionZh, ref.mansions.Sun.name);
    assert.ok(r.mansionEn && r.mansionElement);
    assert.equal(r.source, 'https://goxingtang.com/mansions/');
  });
}

console.log('\n2) Mansion table integrity');
await test('28 mansions, unique names, all with English names', () => {
  assert.equal(Q.MANSIONS.length, 28);
  assert.equal(new Set(Q.MANSIONS.map((m) => m.name)).size, 28);
  for (const m of Q.MANSIONS) assert.ok(Q.MANSION_EN[m.name], `no English name for ${m.name}`);
});
await test('widths sum to exactly 360° (no gap / no overlap)', () => {
  const sum = Q.MANSIONS.reduce((s, m) => s + m.width, 0);
  assert.ok(Math.abs(sum - 360) < 1e-9, `sum=${sum}`);
  for (const m of Q.MANSIONS) assert.ok(m.width > 0, `${m.name} width ${m.width}`);
});
await test('every 0.001° step maps to exactly one mansion, degree within [0, width)', () => {
  const seen = new Set();
  for (let i = 0; i < 360000; i++) {
    const L = i / 1000;
    const { mansion, degree } = Q.mansionOffset(L);
    assert.ok(degree >= 0 && degree < mansion.width + 1e-9, `lon ${L}: degree ${degree} in ${mansion.name}`);
    seen.add(mansion.name);
  }
  assert.equal(seen.size, 28);
});
await test('each boundary belongs to the mansion that starts there', () => {
  for (const m of Q.MANSIONS) {
    assert.equal(Q.getMansion(m.lon0).name, m.name, `boundary ${m.lon0}`);
    assert.equal(Q.mansionOffset(m.lon0).degree, 0);
  }
});
await test('agrees with panlou getMansion() at every off-boundary 0.01° step', () => {
  if (!live) return;
  const bounds = new Set(Q.MANSIONS.map((m) => m.lon0.toFixed(2)));
  for (let i = 0; i < 36000; i++) {
    const L = i / 100;
    if (bounds.has(L.toFixed(2))) continue;
    assert.equal(Q.getMansion(L).name, live.lib.getMansion(L).name, `lon ${L}`);
  }
});
await test('boundaries match panlou MANSION_RAW exactly', () => {
  const rawRef = live ? live.lib.MANSION_RAW : null;
  if (!rawRef) return; // fixtures-only mode: table itself is the committed source
  assert.deepEqual(
    Q.MANSIONS.map((m) => [m.name, m.lon0, m.ruler]),
    rawRef.map((m) => [m.name, m.lon0, m.ruler]),
  );
});
await test('English names match panlou MANSION_ENFULL', () => {
  if (!live) return;
  const m = /const MANSION_ENFULL = (\{[^;]+\});/.exec(live.html);
  assert.ok(m, 'MANSION_ENFULL not found');
  // eslint-disable-next-line no-new-func
  assert.deepEqual(Q.MANSION_EN, new Function(`return ${m[1]}`)());
});

console.log('\n3) No interpretive rules / secrets in the project');
const FORBIDDEN = [
  '大運', '大限', '恩星', '難星', '仇星', '用星', '恩難仇用', '三層論命', '頂度', '頂星', '格局',
  '喜忌', '強弱', '吉凶', '命主', '身主', 'dayun', 'daxian', 'DING_ASPECTS', 'dayun-calc',
];
const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{20,}/, /sk-ant-[A-Za-z0-9_-]{10,}/, /ghp_[A-Za-z0-9]{30,}/, /github_pat_[A-Za-z0-9_]{20,}/,
  /AKIA[0-9A-Z]{16}/, /AIza[0-9A-Za-z_-]{35}/, /xox[baprs]-[A-Za-z0-9-]{10,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(api[_-]?key|secret|token|password)\s*[:=]\s*['"][^'"\s]{12,}['"]/i,
];
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (['node_modules', '.git'].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}
const files = walk(ROOT).filter((p) => !p.endsWith('test/test.mjs') && !p.endsWith('package-lock.json'));
await test(`no interpretive-rule keywords in ${files.length} project files`, () => {
  for (const f of files) {
    const txt = readFileSync(f, 'utf8');
    for (const w of FORBIDDEN) assert.ok(!txt.includes(w), `"${w}" found in ${relative(ROOT, f)}`);
  }
});
await test('no secret keys / tokens', () => {
  for (const f of [...files, join(ROOT, 'test/test.mjs')]) {
    const txt = readFileSync(f, 'utf8');
    for (const re of SECRET_PATTERNS) {
      if (f.endsWith('test/test.mjs')) continue; // the patterns themselves live here
      assert.ok(!re.test(txt), `secret-like pattern ${re} in ${relative(ROOT, f)}`);
    }
  }
});

console.log('\n4) Input validation');
await test('rejects malformed datetime / out-of-range coordinates', () => {
  assert.throws(() => Q.trueSolarTime({ datetime: '1990/04/08', timezoneOffsetHours: 8, longitude: 121 }));
  assert.throws(() => Q.qizhengPositions({ datetime: '1990-04-08 10:30', timezoneOffsetHours: 8, latitude: 95, longitude: 121 }));
  assert.throws(() => Q.mansionDegree({}));
});
await test('describeLongitude edge cases (0°, 359.999°, 323.43° boundary)', () => {
  assert.equal(Q.describeLongitude(0).zodiacSign, 'Aries');
  assert.equal(Q.describeLongitude(0).palaceBranch, '戌');
  assert.equal(Q.describeLongitude(359.999).palaceBranch, '亥');
  assert.equal(Q.describeLongitude(323.43).mansionZh, '虛');
  assert.equal(Q.describeLongitude(323.43).mansionDegree, 0);
  assert.equal(Q.describeLongitude(323.42).mansionZh, '女');
});

console.log('\n5) MCP stdio server');
await test('server starts, ListTools returns the 3 tools, CallTool works', async () => {
  const transport = new StdioClientTransport({ command: process.execPath, args: [join(ROOT, 'src/index.js')], stderr: 'pipe' });
  const client = new Client({ name: 'qizheng-mcp-test', version: '0.0.0' });
  await client.connect(transport);
  try {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, ['get_mansion_degree', 'get_qizheng_positions', 'get_true_solar_time']);
    for (const t of tools) assert.equal(t.annotations?.readOnlyHint, true, `${t.name} not read-only`);
    const res = await client.callTool({
      name: 'get_qizheng_positions',
      arguments: { datetime: '1990-04-08 10:30', timezoneOffsetHours: 8, latitude: 25.033, longitude: 121.5654 },
    });
    assert.ok(!res.isError, res.content?.[0]?.text);
    const data = JSON.parse(res.content[0].text);
    assert.equal(data.bodies.length, 11);
    assert.match(res.content[0].text, /goxingtang\.com\/chart\//);
    const res2 = await client.callTool({ name: 'get_mansion_degree', arguments: { longitude: 100 } });
    assert.match(res2.content[0].text, /goxingtang\.com\/mansions\//);
    const bad = await client.callTool({ name: 'get_mansion_degree', arguments: {} });
    assert.equal(bad.isError, true);
  } finally {
    await client.close();
  }
});

console.log(`\nMax error vs reference: longitude ${maxLonErr.toExponential(2)}°, mansion degree ${maxMansionErr.toExponential(2)}°, time ${maxTstErrMin.toExponential(2)} min (tolerance ${TOL_DEG}° / ${TOL_MIN} min)`);
console.log(`\n${passed} passed, ${failed} failed\n`);
if (failed) process.exit(1);
