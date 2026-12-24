// Regenerate test/fixtures.json from goxingtang.com's chart logic (panlou.html @ origin/main).
// The fixtures let `npm test` cross-check numerics even on machines without the site repo.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadPanlouReference, panlouChart } from './panlou-reference.mjs';
import { CASES } from '../test/cases.mjs';

const ref = loadPanlouReference();
if (!ref) {
  console.error('goxingtang-site repo not found (set GOXINGTANG_SITE). Cannot regenerate fixtures.');
  process.exit(1);
}
const out = { generatedFrom: 'goxingtang-site origin/main:public/panlou.html', cases: {} };
for (const c of CASES) out.cases[c.label] = panlouChart(ref.lib, c);
const path = fileURLToPath(new URL('../test/fixtures.json', import.meta.url));
writeFileSync(path, JSON.stringify(out, null, 2) + '\n');
console.log(`wrote ${path}`);
