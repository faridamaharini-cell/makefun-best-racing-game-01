// NOVA RIDGE GP — make.fun entrypoint.
// Copies the static game and the screenshots into the output directory and
// writes dossier.json through the kit's vendor SDK. Every path is resolved
// relative to this script, never to the working directory, so the grader can
// run it from anywhere. Node 22, standard library only.

import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
  : '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function main() {
  mkdirSync(join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });

  // The whole static game, exactly as it ships in the repo.
  cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
  // The real renders of the game's own code.
  cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  const shots = readdirSync(join(outDir, 'screenshots')).sort();
  const shotBytes = shots.map((n) => readFileSync(join(outDir, 'screenshots', n)).length);
  console.log(`NOVA RIDGE GP: wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
  console.log(`screenshots: ${shots.map((n, i) => `${n} (${shotBytes[i]} bytes)`).join(', ')}`);
}

main();
