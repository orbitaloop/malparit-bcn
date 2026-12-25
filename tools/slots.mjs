// Queue shared by every test that opens a browser. import { slot } from './slots.mjs'; await slot(); the place is given back when the process ends.
import { mkdirSync, writeFileSync, readFileSync, rmSync, statSync } from 'node:fs'
import { loadavg, tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
/* At most 2 browsers at once, only 1 when memory is short: the others wait here (the timeouts below start after the wait). */
const free = () => { try { return +execFileSync('/usr/sbin/sysctl', ['-n', 'kern.memorystatus_level']) } catch { return 100 } }
const SLOTS = () => +(process.env.SHOT_SLOTS || (free() < 55 || loadavg()[0] > 14 ? 1 : 2)), dir = tmpdir() + '/malparit-shot'; mkdirSync(dir, { recursive: true }); let mine = ''
const alive = f => { try { process.kill(+readFileSync(f, 'utf8'), 0); return true } catch (e) { return e.code === 'EPERM' || (e.code !== 'ESRCH' && Date.now() - (statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0) < 3000) } }
/** heavy = needs the machine for itself (a real WebKit takes up to 2.5 GB): only one at a time, on top of the normal place */
export async function slot(heavy = false) {
  const take = async names => { for (const t0 = Date.now(); ;) { for (const n of names()) { const f = `${dir}/${n}`; try { writeFileSync(f, String(process.pid), { flag: 'wx' }); return f } catch { if (!alive(f)) rmSync(f, { force: true }) } } if (Date.now() - t0 > 400000) { console.log('no free browser slot after 400 s'); process.exit(4) } await new Promise(r => setTimeout(r, 700 + Math.random() * 600)) } }
  const got = []; process.on('exit', () => got.forEach(f => rmSync(f, { force: true }))); for (const g of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(g, () => process.exit(130))
  if (heavy) got.push(await take(() => ['heavy'])); got.push(await take(() => Array.from({ length: SLOTS() }, (_, i) => i)))
}
