// Turn a structured (v5 or v6) scene-division result into 4 outline scene files. No API calls.
// Usage: node build-scenes.mjs <file.scenes.json> [<scene>:]<id>=<female|male>:<life stage>...
//   e.g. node build-scenes.mjs results/scenes/<name>.v6.run1.scenes.json char_001=female:adult char_002=male:adult
//   The mapping is temporary (until saved family characters exist) and every person needs one.
//   Ages always come from the mapping, never from the model. Add a scene number to change one
//   scene only, e.g. 4:char_001=female:elderly. Differences from the model's ages are listed.
// Writes outline-inputs/generated/<name>-<style>-scene<n>.json for outline.mjs. Nothing is overwritten.
import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LIFE_STAGES, UNKNOWN_STAGE, characterChecks } from './story.mjs';

const INPUTS = fileURLToPath(new URL('./outline-inputs', import.meta.url));
const MAX_REFERENCES = 4;
const GROWN = ['adult', 'middle_aged', 'elderly'];

// The approved reference sets. "looks" lists only what is visible in the face image.
const SETS = {
  female: {
    file: 'female character/girl_01',
    nouns: { infant: 'baby girl', child: 'girl', teen: 'teenage girl', adult: 'young woman', middle_aged: 'middle-aged woman', elderly: 'elderly woman' },
    clothing: 'a simple house dress with short sleeves, a plain round neckline, and sandals',
    looks: { adult: 'long wavy side-parted hair and teardrop earrings', elderly: 'hair in a bun, round glasses, round earrings and gentle wrinkles' },
  },
  male: {
    file: 'male character/boy_01',
    nouns: { infant: 'baby boy', child: 'boy', teen: 'teenage boy', adult: 'young man', middle_aged: 'middle-aged man', elderly: 'elderly man' },
    clothing: 'a short-sleeved button shirt, trousers and sandals',
    looks: { adult: 'short tousled side-swept hair', elderly: 'a bald top with short hair at the sides, thick eyebrows, gentle wrinkles and no glasses' },
  },
};

// Page style the owner approved (benchmark C7). Change STYLE_ID when this wording changes.
const STYLE_ID = 'c7';
const STYLE = 'Professional children\'s coloring book page, landscape. Crisp, clean, smooth black outlines of even medium weight, a little bolder around the characters and finer in the background. Pure white inside every shape, with solid black only in the small eyes. Rounded, friendly cartoon drawing with clear, closed coloring areas. Large characters in the foreground and a tidy layered background drawn in simple outlines.';

// Also drops words that invite the model to color the page.
const clean = text => String(text).trim().replace(/\b(colorful|colourful|vibrant|bright)\s+/gi, '').replace(/[.\s]+$/, '');

// Keys are "char_001" for every scene, or "4:char_001" for scene 4 only.
function parseMapping(args) {
  const mapping = new Map();
  for (const arg of args) {
    const [, position, id, set, stage] = arg.match(/^(?:([1-4]):)?(char_\d{3})=(female|male):(\w+)$/) ?? [];
    if (!id || !LIFE_STAGES.includes(stage))
      throw new Error(`Bad mapping "${arg}". Use [<scene>:]<id>=<female|male>:<${LIFE_STAGES.join('|')}>`);
    mapping.set(position ? `${position}:${id}` : id, { set, stage });
  }
  return mapping;
}

function buildScene(scene, people, mapping) {
  const where = `Scene ${scene.position}`;
  // Never drop or merge a character silently: surface the scene for review instead.
  if (scene.characters.length > MAX_REFERENCES)
    throw new Error(`${where} has ${scene.characters.length} people; at most ${MAX_REFERENCES} references are supported.`);
  const cast = scene.characters.map(c => {
    const mapped = mapping.get(`${scene.position}:${c.character_id}`) ?? mapping.get(c.character_id);
    const stage = mapped.stage, set = SETS[mapped.set];
    // The model's age is only a hint for the person reviewing: it has been wrong on both test stories.
    if (c.life_stage !== UNKNOWN_STAGE && c.life_stage !== stage)
      console.log(`${where}: ${c.character_id} uses ${stage}; the model suggested ${c.life_stage}.`);
    const reference = `characters/${set.file}_${stage}_face.png`;
    if (!existsSync(`${INPUTS}/${reference}`)) throw new Error(`${where}: missing reference ${reference}`);
    return { ...c, stage, set, reference, noun: set.nouns[stage], person: people.get(c.character_id) };
  });
  if (new Set(cast.map(c => c.reference)).size !== cast.length)
    throw new Error(`${where}: two people use the same reference image, so they would look identical.`);

  const nouns = new Map(cast.map(c => [c.character_id, c.noun]));
  const sentences = cast.flatMap(c => {
    const look = c.set.looks[c.stage];
    const clothing = c.person.clothing ?? (GROWN.includes(c.stage) ? c.set.clothing : null);
    return [
      look && `The ${c.noun} has ${look}.`,
      clothing && `The ${c.noun} wears ${clean(clothing)}.`,
      `The ${c.noun} ${clean(c.action).replace(/char_\d+/g, id => `the ${nouns.get(id)}`)}.`,
    ].filter(Boolean);
  });
  const count = ['No people.', 'Exactly one person.'][cast.length] ?? `Exactly ${cast.length} people.`;
  const images = cast.map((c, i) => `image ${i} is the ${c.noun}'s face`).join(' and ');

  const prompt = [
    STYLE,
    count,
    ...sentences,
    `Setting: ${clean(scene.setting)}.`,
    scene.time && `Time: ${clean(scene.time)}.`,
    scene.objects.length && `Include: ${scene.objects.map(clean).join('; ')}.`,
    'No text, numbers or watermarks.',
    cast.length && `In the reference images, ${images}; copy only faces and hairstyles, drawn in the same black-and-white line art.`,
  ].filter(Boolean).join(' ');

  return { prompt, references: cast.map(c => `../${c.reference}`), width: 1024, height: 768, seed: 1 };
}

// Returns the scene file paths. "replace" rebuilds files that already exist.
export async function buildSceneFiles(file, mappingArgs, { replace = false } = {}) {
  if (!file) throw new Error('Usage: node build-scenes.mjs <file.scenes.json> [<scene>:]<id>=<female|male>:<life stage>...');
  const run = JSON.parse(await readFile(file, 'utf8'));
  const output = run.output;
  if (run.checks?.some(c => !c.pass) || output?.scenes?.length !== 4 || characterChecks(output).some(c => !c.pass))
    throw new Error('This result is not a passing structured scene division. Run scenes.mjs with --prompt v6.');

  const people = new Map(output.characters.map(p => [p.id, p]));
  const mapping = parseMapping(mappingArgs);
  const unmapped = output.characters.filter(p => !mapping.has(p.id));
  if (unmapped.length)
    throw new Error(`Add a mapping for:\n${unmapped.map(p => `  ${p.id}  ${p.role}${p.name ? ` (${p.name})` : ''}`).join('\n')}`);

  // Build all four first, so a problem in one scene writes nothing.
  const scenes = output.scenes.map(s => buildScene(s, people, mapping));
  const dir = `${INPUTS}/generated`, name = basename(file, '.scenes.json');
  await mkdir(dir, { recursive: true });
  const paths = [];
  for (const [i, scene] of scenes.entries()) {
    const target = `${name}-${STYLE_ID}-scene${i + 1}.json`;
    await writeFile(`${dir}/${target}`, JSON.stringify(scene, null, 2) + '\n', { flag: replace ? 'w' : 'wx' });
    console.log(`saved outline-inputs/generated/${target}`);
    paths.push(`${dir}/${target}`);
  }
  return paths;
}

// Command-line use (skipped when another script imports this file).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, ...mappingArgs] = process.argv.slice(2);
  buildSceneFiles(file, mappingArgs).catch(error => { console.error(error.message); process.exitCode = 1; });
}
