/** The map of the city (src/world/city.ts, shared with the project barcelona-3d) with what the game adds: vehicles and street furniture. */
import { CityMap } from '../world/city'
import type { SolidCb, World } from './player'
import type { Bodies } from './bodies'
export { inside } from '../world/city'
export class City extends CityMap implements World {
  bodies?: Bodies
  /** street furniture, set when the streetscape module is ready */ solidsFn?: World['solids']
  solids(x: number, z: number, r: number, cb: SolidCb) { this.solidsFn?.(x, z, r, cb) }
}
