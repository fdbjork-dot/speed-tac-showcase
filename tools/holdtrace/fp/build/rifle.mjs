// Holdtrace first-person kit: a phone-weight copy of the rifle and optics in assets/models (sources untouched).
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, simplify, weld, textureCompress, quantize, mergeDocuments } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs';
const R = process.argv[2], O = process.argv[3], io = new NodeIO().registerExtensions(ALL_EXTENSIONS); await MeshoptSimplifier.ready;
async function cut(src, out, { drop = [], ratio = 0.5, err = 0.001, size = 512 }) {
  const d = await io.read(src), kill = new Set(drop);
  for (const n of d.getRoot().listNodes()) if (kill.has(n.getName())) { const t = []; n.traverse((c) => t.push(c)); t.forEach((c) => c.dispose()); }
  await d.transform(prune(), dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: err }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 78 }), quantize(), prune());
  await io.write(out, d); let tris = 0; for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices().getCount() / 3; console.log(out, fs.statSync(out).size, 'tris', tris);
}
const bolt = ['SM_BoltRing_001','SM_BoltRing_002','SM_BoltRing_003','SM_Extractor_Buffer','SM_ExtractorSpring','SM_M4_Bolt_Cam_Pin','SM_M4_Bolt_Carrier_Retaining_Pin','SM_M4_Bolt_Ejector','SM_M4_Bolt_Ejector_Spring','SM_M4_Ejector_Spring_Pin','SM_M4_Extractor_Pin','SM_M4_Firing_Pin','SM_M4_BoltCarrier_Bolt_001','SM_M4_BoltCarrier_Bolt_002','SpeedTac_CenterGuideRib','SpeedTac_DualReliefPocket_Left','SpeedTac_DualReliefPocket_Right','SpeedTac_DualRelief_Pockets'];
await cut(R + '/m4a1_pbr_modular_v3.glb', O + '/rifle.glb', { drop: [...bolt, 'Ammo_556_SpentCase','Barrel_103_Light','Barrel_160_HBAR','Gas_Block_MK12','Handguard_KAC_RIS','Rearsight_Carry_Handle','Magazine_Windowed_30','Firing_Mechanism_Internals'], ratio: 0.4, err: 0.0015 });
await cut(R + '/v4_hardware/cco_m68.glb', O + '/cco.glb', { ratio: 0.6, size: 256 });
await cut(R + '/v4_hardware/acog_ta31.glb', O + '/acog.glb', { ratio: 0.6, size: 256 });
await cut(R + '/v4_hardware/burlap_sandbags.glb', O + '/bags.glb', { ratio: 0.5, size: 512 });
