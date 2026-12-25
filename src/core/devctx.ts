/** Test-page context: flat ground, daylight, shadows. Same interface as the game. */
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Sky } from 'three/addons/objects/Sky.js'
import { LITE, type Ctx } from './ctx'
import { EventBus } from './events'
export interface DevOpts { cam?: [number, number, number]; target?: [number, number, number]; fov?: number; sunElevation?: number; sunAzimuth?: number; night?: number; floor?: boolean; floorSize?: number; shadowSize?: number }
export function makeDevCtx(o: DevOpts = {}): Ctx & { controls: OrbitControls; run(update?: (dt: number) => void): void } {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight)
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.78
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  document.body.style.margin = '0'; document.body.append(renderer.domElement)
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(o.fov ?? 45, innerWidth / innerHeight, 0.05, 5000)
  camera.position.set(...(o.cam ?? [4, 2.2, 6])); const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(...(o.target ?? [0, 1, 0])); controls.update()
  const el = THREE.MathUtils.degToRad(o.sunElevation ?? 38), az = THREE.MathUtils.degToRad(o.sunAzimuth ?? 35), night = o.night ?? 0
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
  const sky = new Sky(); sky.scale.setScalar(4000); const u = (sky.material as THREE.ShaderMaterial).uniforms
  u.turbidity.value = 4; u.rayleigh.value = 1.2; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8; u.sunPosition.value.copy(dir)
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(sky); const env = pm.fromScene(es, 0, 0.1, 5000).texture
  scene.environment = env; scene.environmentIntensity = night > 0.5 ? 0.05 : 0.17; if (night > 0.5) scene.background = new THREE.Color(0x05070d); else scene.add(sky)
  const sun = new THREE.DirectionalLight(night > 0.5 ? 0x8fa5ff : 0xfff0dc, night > 0.5 ? 0.25 : 5.2); const S = o.shadowSize ?? 14
  sun.position.copy(dir).multiplyScalar(120).add(controls.target); sun.target.position.copy(controls.target); sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 400 }); sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.02
  scene.add(sun, sun.target)
  if (o.floor !== false) { const f = new THREE.Mesh(new THREE.PlaneGeometry(o.floorSize ?? 400, o.floorSize ?? 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.92 })); f.receiveShadow = true; scene.add(f) }
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight) })
  const ctx: any = { scene, camera, renderer, controls, t: 0, dt: 0, frame: 0, lite: LITE, quality: 'high', sun: { dir, night }, events: new EventBus(), lit: (m: any) => m, ground: { height: () => 0, kind: () => 'road' } }
  ctx.run = (up?: (dt: number) => void) => { let l = performance.now(); renderer.setAnimationLoop(() => { const n = performance.now(); ctx.dt = Math.min(0.05, (n - l) / 1000); l = n; ctx.t += ctx.dt; ctx.frame++; up?.(ctx.dt); renderer.render(scene, camera) }) }
  return ctx
}
