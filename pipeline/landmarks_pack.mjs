/* raw/landmarks/<id>.glb (3 levels) -> public/assets/landmarks/<id>.glb (LOD0) and far.glb (LOD1 + LOD2 of everything), meshopt.
   node pipeline/landmarks_pack.mjs [id...]   (always rebuilds far.glb) */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { quantize, reorder, mergeDocuments, unpartition, prune } from '@gltf-transform/functions'
import { EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptEncoder } from 'meshoptimizer'
import { readdirSync, statSync, writeFileSync } from 'node:fs'
await MeshoptEncoder.ready
const io = () => new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const src = 'raw/landmarks/', dst = 'public/assets/landmarks/', want = process.argv.slice(2)
const ids = readdirSync(src).filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4)).sort()
const drop = (d, keep) => { for (const n of d.getRoot().listNodes()) if (!keep(n.getName())) { n.getMesh()?.dispose(); n.dispose() } }
async function finish(d, out) {
  await d.transform(prune({ keepExtras: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ quantizePosition: 16, quantizeNormal: 8, quantizeColor: 8, quantizationVolume: 'mesh', pattern: /^(POSITION|NORMAL)$/ }), unpartition())
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER ?? 'quantize' })
  writeFileSync(out, await io().writeBinary(d)); return statSync(out).size
}
let far = null, sum = 0
for (const id of ids) {
  if ((!want.length || want.includes(id)) && id !== 'serra') { const d = await io().read(src + id + '.glb'); drop(d, n => n.endsWith('_L0')); console.log(id, ((await finish(d, dst + id + '.glb')) / 1024 | 0) + ' KB') }
  const e = await io().read(src + id + '.glb'); drop(e, n => !n.endsWith('_L0')); if (!far) far = e; else { mergeDocuments(far, e); }
}
{ const r = far.getRoot(), [s0, ...rest] = r.listScenes(); for (const s of rest) { for (const n of s.listChildren()) s0.addChild(n); s.dispose() } }
console.log('far', ((await finish(far, dst + 'far.glb')) / 1024 | 0) + ' KB')
for (const f of readdirSync(dst)) sum += statSync(dst + f).size
console.log('TOTAL', (sum / 1048576).toFixed(2), 'MB')
