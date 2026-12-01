// Recording -> coloring pages, with a person reviewing the scenes in between.
// Usage:
//   node --env-file=.env pipeline.mjs story <audio file>
//     Transcribes (Whisper) and splits into 4 scenes (GPT-OSS), then stops. Check and correct
//     the copy in results/reviewed/.
//   node --env-file=.env pipeline.mjs pages <reviewed file> <id>=<female|male>:<age>... [--redo 1,3] [--dry-run]
//     Builds the scene files, draws each page and saves an outline-only copy (needs Python with
//     Pillow). Pages already drawn from the same prompt are not drawn again, so running it
//     again retries only failed or changed pages. --redo draws rejected pages again with a new
//     seed; earlier images are kept.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESULTS } from './config.mjs';
import { buildSceneFiles } from './build-scenes.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const STT = 'whisper-large-v3';
const SCENE_MODEL = 'openai/gpt-oss-120b';
const PROMPT = 'v6';
// cleanup.py settings: darker than this is a line; solid areas this wide are emptied.
const THRESHOLD = 100, HOLLOW = 13;

const short = path => relative(process.cwd(), path).replaceAll('\\', '/');
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));

// Runs one of the project scripts. It inherits the keys loaded by --env-file.
function run(script, ...args) {
  return spawnSync(process.execPath, [`${ROOT}${script}`, ...args], { cwd: ROOT, stdio: 'inherit' }).status === 0;
}

async function story([audio]) {
  if (!audio || !existsSync(audio)) throw new Error(`Audio file not found: ${audio ?? '(none given)'}`);
  const name = basename(audio).split('.')[0];
  const transcript = `${RESULTS}/${name}.${STT}.txt`;
  const result = `${name}.${STT}.${SCENE_MODEL.replaceAll('/', '_')}.${PROMPT}.run1.scenes.json`;
  const reviewed = `${RESULTS}/reviewed/${result}`;
  // Never overwrite corrections a person may have made.
  if (existsSync(reviewed))
    throw new Error(`A review file already exists: ${short(reviewed)}\nDelete or rename it to start this story again.`);

  if (existsSync(transcript)) console.log(`Reusing the existing transcript: ${short(transcript)}`);
  else if (!run('transcribe.mjs', resolve(audio), STT)) throw new Error('Transcription failed.');

  if (!run('scenes.mjs', transcript, '--model', SCENE_MODEL, '--prompt', PROMPT))
    throw new Error('Scene division failed. Run the same command to try again.');
  const source = `${RESULTS}/scenes/${result}`;
  const { checks, output } = await readJson(source);
  if (checks.some(c => !c.pass)) throw new Error(`The scenes failed these checks: ${checks.filter(c => !c.pass).map(c => c.name).join(', ')}. Run again.`);

  await mkdir(`${RESULTS}/reviewed`, { recursive: true });
  await copyFile(source, reviewed);

  console.log('\nREVIEW BEFORE DRAWING. The checks test the format only, not whether the story is right.\n');
  const roles = new Map(output.characters.map(p => [p.id, p.role]));
  for (const p of output.characters) console.log(`${p.id}  ${p.role}${p.name ? ` (${p.name})` : ''}`);
  for (const s of output.scenes) {
    console.log(`\nScene ${s.position}: ${s.text}`);
    console.log(`  setting: ${s.setting} | time: ${s.time ?? 'not stated'} | objects: ${s.objects.join(', ') || 'none'}`);
    for (const c of s.characters) console.log(`  ${c.character_id} (${roles.get(c.character_id)}, model's age: ${c.life_stage}): ${c.action}`);
  }
  console.log(`\n1. Correct "action", "setting" or "objects" in: ${short(reviewed)}`);
  console.log('2. Then run, choosing a design and age for each person:');
  console.log(`   node --env-file=.env pipeline.mjs pages ${short(reviewed)} ${output.characters.map(p => `${p.id}=<female|male>:<age>`).join(' ')}`);
}

// The newest image drawn from this exact prompt, or null.
async function drawnImage(sceneFile) {
  const dir = `${RESULTS}/outlines/${basename(sceneFile, '.json')}`;
  if (!existsSync(dir)) return null;
  const { prompt } = await readJson(sceneFile);
  for (const file of (await readdir(dir)).sort().reverse()) {
    if (!file.endsWith('.json') || (await readJson(`${dir}/${file}`)).prompt !== prompt) continue;
    const stem = `${dir}/${file.slice(0, -'.json'.length)}`;
    return ['jpg', 'png'].map(ext => `${stem}.${ext}`).find(existsSync) ?? null;
  }
  return null;
}

// Outline-only copy of a page: black lines on white, solid areas emptied. The original is kept.
function outlineOnly(image) {
  const out = image.replace(/\.(jpg|png)$/, `.clean-t${THRESHOLD}-h${HOLLOW}.png`);
  if (!existsSync(out)) {
    const args = [`${ROOT}cleanup.py`, image, '--threshold', String(THRESHOLD), '--hollow', String(HOLLOW)];
    if (spawnSync('python', args, { stdio: ['ignore', 'ignore', 'inherit'] }).status !== 0) return null;
  }
  return out;
}

// The same prompt and seed give the same picture, so a redo needs a seed not used before.
async function useNewSeed(sceneFile) {
  const dir = `${RESULTS}/outlines/${basename(sceneFile, '.json')}`;
  const records = existsSync(dir) ? (await readdir(dir)).filter(f => f.endsWith('.json')) : [];
  const seeds = await Promise.all(records.map(async f => (await readJson(`${dir}/${f}`)).seed ?? 0));
  const seed = Math.max(0, ...seeds) + 1;
  await writeFile(sceneFile, JSON.stringify({ ...await readJson(sceneFile), seed }, null, 2) + '\n');
  return seed;
}

async function pages(args) {
  const dryRun = args.includes('--dry-run');
  const rest = args.filter(a => a !== '--dry-run');
  const at = rest.indexOf('--redo');
  const redo = at >= 0 ? String(rest.splice(at, 2)[1]).split(',').map(Number) : [];
  if (redo.some(n => ![1, 2, 3, 4].includes(n))) throw new Error('--redo takes page numbers 1-4, e.g. --redo 1 or --redo 1,3');
  const [file, ...mapping] = rest;
  if (!file) throw new Error('Give the reviewed scenes file.');
  const sceneFiles = await buildSceneFiles(resolve(file), mapping, { replace: true });

  const failed = [];
  for (const [i, sceneFile] of sceneFiles.entries()) {
    console.log(`\nPage ${i + 1}`);
    const redoing = redo.includes(i + 1);
    if (redoing) console.log(`redrawing with seed ${await useNewSeed(sceneFile)}`);
    let image = redoing ? null : await drawnImage(sceneFile);
    if (image) console.log('already drawn from this prompt, not drawn again');
    // One failure (for example a timeout) does not stop the other pages.
    else if (!run('outline.mjs', sceneFile, ...(dryRun ? ['--dry-run'] : []))) { failed.push(i + 1); continue; }
    if (dryRun) continue;
    image ??= await drawnImage(sceneFile);
    const page = image && outlineOnly(image);
    if (page) console.log(`coloring page: ${short(page)}`);
    else failed.push(i + 1);
  }
  if (failed.length) throw new Error(`\nPages not finished: ${failed.join(', ')}. Run the same command to retry them.`);
  // Without --redo, a later run shows the newest image of each page.
  console.log(dryRun ? '\nDry run only: nothing was sent.' : '\nColoring pages are in results/outlines/. Check every page before a child sees it.');
}

const [step, ...args] = process.argv.slice(2);
const steps = { story, pages };
(steps[step] ?? (async () => { throw new Error('Usage: node --env-file=.env pipeline.mjs <story|pages> ...'); }))(args)
  .catch(error => { console.error(error.message); process.exitCode = 1; });
