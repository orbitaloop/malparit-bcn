/** Paint jobs of the title screen. Pictures: public/assets/ui/bike-<kind>-<paint>.webp, made by dev/ui-bikes.html and tools/ui-bikes.py. */
import type { L4 } from '../game/api'
export interface Paint { id: string; a: number; b: number; name: L4; price: number }
export const PAINTS: Paint[] = [
  { id: 'butane', a: 0xe4561b, b: 0x2a2b2d, price: 30, name: { fr: 'Orange butane', en: 'Butane orange', es: 'Naranja butano', ca: 'Taronja butà' } },
  { id: 'taxi', a: 0xf0b400, b: 0x141414, price: 35, name: { fr: 'Taxi, sans la licence', en: 'Taxi, minus the licence', es: 'Taxi, sin licencia', ca: 'Taxi, sense llicència' } },
  { id: 'sea', a: 0x1d5fa8, b: 0xe9e4d6, price: 30, name: { fr: 'Bleu Barceloneta', en: 'Barceloneta blue', es: 'Azul Barceloneta', ca: 'Blau Barceloneta' } },
  { id: 'pharmacy', a: 0x1f7a4d, b: 0xe9e4d6, price: 30, name: { fr: 'Vert pharmacie', en: 'Pharmacy green', es: 'Verde farmacia', ca: 'Verd farmàcia' } },
  { id: 'gum', a: 0xe0709a, b: 0xf1ede5, price: 40, name: { fr: 'Rose chewing-gum', en: 'Chewing gum pink', es: 'Rosa chicle', ca: 'Rosa xiclet' } },
]
