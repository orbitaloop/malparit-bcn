#!/usr/bin/env node
/* Scenarios of the street life, played in the real game through tools/shot.mjs (one queue for all the browsers).
   node tools/ai-lab.mjs <scenario.js> <name> [--url "?play=1&no=bs"] [--size 1280x720] [--settle 250] [--set "window.CASES = '...'"]
   The scenario is a list of blocks separated by lines starting with "//--". Each block is the body of an async function that sees lab, game and life;
   --set runs before the first block: it gives a scenario its options.
   what it returns is printed, and a picture is taken after it: shots/ai/<name>-1.png, -2... */
import { spawnSync } from 'node:child_process'
import { readFileSync, mkdirSync } from 'node:fs'
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1] }, here = f => readFileSync(new URL(f, import.meta.url), 'utf8'); mkdirSync('shots/ai', { recursive: true })
const blocks = readFileSync(a[0], 'utf8').split(/^\/\/--.*$/m).filter(b => b.trim()), args = ['tools/shot.mjs', 'http://localhost:5199/' + opt('url', '?play=1&no=bs'), `shots/ai/${a[1]}.png`, '--size', opt('size', '1280x720'), '--settle', opt('settle', '250'), '--timeout', opt('timeout', '60000')]
blocks.forEach((b, i) => args.push('--eval', `(async () => { ${i ? '' : here('./ai-page.js')}\nconst lab = window.lab, game = window.game, life = game.life; ${i ? '' : opt('set', '')};\n${b}\n})()`)); if (a.includes('--fps')) args.push('--fps'); if (a.includes('--quiet')) args.push('--quiet')
process.exit(spawnSync('node', args, { stdio: 'inherit' }).status ?? 1)
