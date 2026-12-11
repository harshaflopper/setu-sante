// Shrinks the village .glb models for cheap phones: drops animations and skins (animals stand still),
// merges duplicate data, welds vertices and quantizes positions/normals (three.js reads this natively).
// Usage: node scripts/optimize-models.mjs public/models/village
import { NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize } from '@gltf-transform/functions';
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const io = new NodeIO().registerExtensions([KHRMeshQuantization]);
for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.glb'))) {
  const file = path.join(dir, f);
  const before = fs.statSync(file).size;
  const doc = await io.read(file);
  const root = doc.getRoot();
  for (const a of root.listAnimations()) a.dispose();
  for (const n of root.listNodes()) if (n.getSkin()) n.setSkin(null);
  for (const s of root.listSkins()) s.dispose();
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) for (const sem of ['JOINTS_0', 'WEIGHTS_0']) {
    const a = p.getAttribute(sem); if (a) { p.setAttribute(sem, null); }
  }
  for (const m of root.listMeshes()) { for (const p of m.listPrimitives()) for (const t of p.listTargets()) { p.removeTarget(t); t.dispose(); } m.setWeights([]); }
  await doc.transform(prune(), dedup(), weld(), quantize());
  await io.write(file, doc);
  console.log(f.padEnd(22), (before / 1024).toFixed(0).padStart(5), 'KB ->', (fs.statSync(file).size / 1024).toFixed(0).padStart(5), 'KB');
}
