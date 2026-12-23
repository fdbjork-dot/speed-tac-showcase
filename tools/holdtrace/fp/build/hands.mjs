// Slim the sculpted gloves for a phone: keep detail in the glove, spend less on the sleeve.
// Usage: node hands.mjs RAW.glb OUT.glb   (npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer)
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { weld, simplifyPrimitive, quantize, prune } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer'; import fs from 'fs';
await MeshoptSimplifier.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), d = await io.read(process.argv[2]); await d.transform(weld());
for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ...(p.getMaterial().getName() === 'Glove' ? { ratio: 0.36, error: 0.0009 } : { ratio: 0.09, error: 0.006 }) });
await d.transform(quantize({ quantizePosition: 14 }), prune()); await io.write(process.argv[3], d); console.log(process.argv[3], fs.statSync(process.argv[3]).size);
