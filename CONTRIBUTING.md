# Improve MALPARIT!

Developers, and people who are good with AI: help yourselves. Fix something, add something, send a pull request.

## The rules

1. **One improvement per pull request.** Small ones get merged, huge ones get stuck. For a big change (a new system, a new library, a rewrite), open an issue first and wait for an answer.
2. **Play it before you send it.** Ride for at least two minutes with your change, on a computer and at phone size, and look at the browser console: no new errors. If it touches people, traffic or police, provoke all three.
3. **Keep it fast.** The game must still run on a phone. Compare before and after if you touch drawing, loading or the crowd.
4. **Show it.** A screenshot or a short video, before and after, for anything one can see or hear.
5. **AI is welcome, blind copy and paste is not.** Say which AI you used. You must understand the change, have tested it yourself and be able to answer questions about it.
6. **All four languages.** Any new text on the screen exists in French, English, Spanish and Catalan (`src/ui/i18n.ts`). Not sure of one? Say so in the pull request.
7. **Only files you have the right to share.** New sounds, models, pictures or data need an open licence and a line in [CREDITS.md](CREDITS.md). Your code goes under the [MIT licence](LICENSE) of the project. No trackers, no ads, no keys or passwords.
8. **Keep the spirit.** Rude and funny. Nobody dies, no child is ever hit, and the [house rules for the insults](README.md#improve-this-version) apply.

This is a side project: answers can take a while, and a good idea can still get a no. In that case your own version is one fork away, see [Make it yours](README.md#make-it-yours).

## How

Fork the repository, then:

```bash
npm install
npm run dev
```

The game is on http://localhost:5199. Before sending:

```bash
npm run typecheck
npm run build
```

GitHub runs these two again on every pull request. The rest of the automatic tests only work on an Apple silicon Mac for now: they are optional, and listed in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

**With an AI agent:** ask it to read [README.md](README.md), [docs/CONTRACT.md](docs/CONTRACT.md) (conventions), [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) (tests and traps already fallen into) and this page before it writes anything.

## Where to start

- **A more realistic city**, the help we would love most: truer facades, missing monuments and districts, weather. [The list is in the README](README.md#wanted-volunteers-to-make-the-city-more-real).
- Old and slow phones: loading time, memory, smoothness.
- Windows, Linux and gamepads: nobody has tested them properly.
- Insults and translations, above all by native speakers.
- New jobs, new vehicles, your street if something is wrong in it.
- The list [Still to do](docs/DEVELOPMENT.md#still-to-do).

The streets, buildings, trees and monuments are shared with [Barcelona 3D](https://github.com/orbitaloop/barcelona-3d), the city without the game. Send improvements of the city there ([its rules](https://github.com/orbitaloop/barcelona-3d/blob/main/CONTRIBUTING.md)) and improvements of the game here. We copy the city from one to the other.
