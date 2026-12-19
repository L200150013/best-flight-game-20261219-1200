// Ring Runner hand-in program.
//
// Copies the static game and its screenshots from this repository into the
// output directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere),
// then writes dossier.json with the kit library so the judge reads exactly
// the game that ships. Standard library only; paths resolve from this file.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The output directory is a mount point in the grader: empty its contents,
// never remove the directory itself.
mkdirSync(outputDir, { recursive: true });
for (const entry of readdirSync(outputDir)) {
  rmSync(join(outputDir, entry), { recursive: true, force: true });
}

for (const part of ['game', 'screenshots']) {
  const source = join(repoRoot, part);
  if (!existsSync(source)) {
    throw new Error(`Ring Runner hand-in: missing ${part}/ beside main.ts`);
  }
  cpSync(source, join(outputDir, part), { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(
  `Ring Runner handed in: game/ + screenshots/ copied to ${outputDir}, ` +
  `dossier.json ${dossier.length} bytes.`,
);
