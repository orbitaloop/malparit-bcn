/** Full screen where the browser gives it to a page (Android, iPad, computers). Safari on the iPhone does not: there the way is "Add to Home Screen", see public/manifest.webmanifest. */
const D = document as any, R = document.documentElement as any, S = screen as any
export const canFull = !!(D.fullscreenEnabled || D.webkitFullscreenEnabled) && !!(R.requestFullscreen || R.webkitRequestFullscreen)
export const isFull = () => !!(D.fullscreenElement || D.webkitFullscreenElement)
/** opened from an icon of the home screen: nothing to gain */
export const installed = () => (navigator as any).standalone === true || !isFull() && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
export const isPhoneOfApple = /iPhone|iPod/.test(navigator.userAgent)
/** in, or out. Must be called from a gesture. On Android the picture also turns to landscape, even when the rotation of the phone is locked */
export async function toggleFull() {
  try { if (isFull()) { await (D.exitFullscreen ?? D.webkitExitFullscreen).call(D); return } await (R.requestFullscreen ?? R.webkitRequestFullscreen).call(R, { navigationUI: 'hide' }); await S.orientation?.lock?.('landscape') } catch { /* refused, or no lock here: the game works without */ }
}
export const onFull = (f: () => void) => { for (const k of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(k, f) }
