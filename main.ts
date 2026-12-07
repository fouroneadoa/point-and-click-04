// main.ts — hands the game in.
//
// The program copies game/ and screenshots/ from this repository into the
// output directory and writes /output/dossier.json with buildDossier from
// vendor/makefun-game.ts, exactly as the kit's starter does. It runs twice
// in the grader and both runs must write the same bytes, so nothing here
// reads the clock, the network, or anything outside this repository.
//
// The output directory is MAKEFUN_OUTPUT_DIR first, then OUT_DIR (the
// grader sets only MAKEFUN_OUTPUT_DIR). The program never deletes the
// output directory itself — it is the grader's mount point — it only
// clears the entries inside it (L-GRADE-01).
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));

function outputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR || process.env.OUT_DIR;
  if (fromEnv) return fromEnv;
  return join(REPO_ROOT, 'out');
}

function clearInside(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyTree(src: string, dest: string): void {
  cpSync(src, dest, { recursive: true });
}

function main(): void {
  const out = outputDir();
  const gameDir = join(REPO_ROOT, 'game');
  const shotsDir = join(REPO_ROOT, 'screenshots');
  if (!existsSync(gameDir)) throw new Error('game/: no such directory in this repository');
  if (!existsSync(shotsDir)) throw new Error('screenshots/: no such directory in this repository');
  clearInside(out);
  copyTree(gameDir, join(out, 'game'));
  copyTree(shotsDir, join(out, 'screenshots'));
  const dossier = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648
  });
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = readdirSync(join(out, 'screenshots')).sort();
  console.log('wrote ' + out + ' dossier.json (' + dossier.length + ' bytes), screenshots: ' + shots.join(', '));
}

main();
