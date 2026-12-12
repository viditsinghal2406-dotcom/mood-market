// Runs every claim on the claim seeds and writes src/claims.json.
//   node scripts/sweep-claims.js          recompute and write
//   node scripts/sweep-claims.js --check  fail if a rule fails or the file is stale
//   node scripts/sweep-claims.js --tuning print results on the tuning seeds
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { SEEDS, WORLDS, worldsForSeed, buildClaims } from '../src/core/sweep.js';
import { PARAMS } from '../src/core/market.js';

const FILE = new URL('../src/claims.json', import.meta.url);

function sweep([first, last]) {
  const seeds = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const lanes = Math.min(seeds.length, availableParallelism());
  const jobs = Array.from({ length: lanes }, (_, k) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: seeds.filter((_, i) => i % lanes === k) });
    worker.on('message', resolve);
    worker.on('error', reject);
  }));
  return Promise.all(jobs).then(parts => parts.flat().sort((a, b) => a.seed - b.seed).map(x => x.worlds));
}

// Six significant digits, so the file survives last-bit differences between machines.
const tidy = value => JSON.parse(JSON.stringify(value, (_, v) =>
  typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(6)) : v));

async function main() {
  const tuning = process.argv.includes('--tuning');
  const seeds = tuning ? SEEDS.tuning : SEEDS.claims;
  const claims = buildClaims(await sweep(seeds));
  for (const c of claims) console.log(`${c.pass ? 'met ' : c.gate ? 'FAIL' : 'miss'}  ${c.id}: ${c.text}`);
  if (tuning) return;

  const report = tidy({
    claimSeeds: SEEDS.claims, firstLookSeeds: SEEDS.firstLook, tuningSeeds: SEEDS.tuning, params: PARAMS, worlds: WORLDS, claims,
  });
  const failed = claims.filter(c => c.gate && !c.pass).map(c => c.id);
  if (failed.length) {
    console.error(`Claims failing their rule: ${failed.join(', ')}. Change the claim, not the data.`);
    process.exitCode = 1;
  }
  if (process.argv.includes('--check')) {
    let stored;
    try { stored = JSON.parse(readFileSync(FILE, 'utf8')); } catch { stored = null; }
    if (!isDeepStrictEqual(stored, report)) {
      console.error('src/claims.json is stale. Run: npm run claims');
      process.exitCode = 1;
    } else console.log('claims.json is up to date.');
  } else if (!failed.length) {
    writeFileSync(FILE, JSON.stringify(report, null, 2) + '\n');
    console.log('Wrote src/claims.json');
  }
}

if (isMainThread) await main();
else parentPort.postMessage(workerData.map(seed => ({ seed, worlds: worldsForSeed(seed) })));
