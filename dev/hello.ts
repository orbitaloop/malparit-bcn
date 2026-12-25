import * as THREE from 'three'
import { makeDevCtx } from '../src/core/devctx'
const c = makeDevCtx(); const m = new THREE.Mesh(new THREE.TorusKnotGeometry(.6, .2, 200, 32).translate(0, 1.2, 0), c.lit(new THREE.MeshStandardMaterial({ color: 0xb03a2e, roughness: .35 }))); m.castShadow = true; c.scene.add(m); c.run(); setTimeout(() => (window as any).__ready = true, 300)
