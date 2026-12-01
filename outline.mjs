// Draw ONE coloring page with a FLUX.2 model on Cloudflare Workers AI, with optional reference images.
// Usage: node --env-file=.env outline.mjs <scene.json> [--model <id>] [--dry-run]
//   --model compares another model, e.g. @cf/black-forest-labs/flux-2-klein-9b (default: klein 4B).
//   --dry-run checks the scene file and reference images and shows the request. Nothing is sent.
// Saves results/outlines/<scene name>/<time>.<jpg|png> and a .json record. Nothing is overwritten.
// With --model, the folder is <scene name>--<model name>.
//
// scene.json: { "prompt": "...", "references": ["characters/woman.png", ...], "width": 1024, "height": 1024, "seed": 1 }
//   references (optional) are relative to the scene file. Their order sets input_image_0..3,
//   which the prompt calls "image 0".."image 3". Without references it is text-only.
// Request format: https://developers.cloudflare.com/changelog/post/2026-01-15-flux-2-klein-4b-workers-ai/
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { basename, dirname, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RESULTS } from './config.mjs';

const MODEL = '@cf/black-forest-labs/flux-2-klein-4b'; // steps are fixed at 4
const MAX_REFERENCES = 4;
const REFERENCE_LIMIT = 512; // each reference must be smaller than 512x512
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Type and size from a PNG or JPEG header, or null for anything else.
function imageInfo(buf) {
  if (buf.length >= 24 && buf.subarray(0, 8).equals(PNG))
    return { type: 'image/png', ext: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  // JPEG: skip from segment to segment until the "start of frame" one, which holds the size.
  for (let i = 2; i + 9 <= buf.length && buf[i] === 0xff; i += 2 + buf.readUInt16BE(i + 2)) {
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { type: 'image/jpeg', ext: 'jpg', width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
  }
  return null;
}

async function loadReference(path) {
  const data = await readFile(path).catch(() => { throw new Error(`Reference image not found: ${path}`); });
  const info = imageInfo(data);
  if (!info) throw new Error(`Reference must be a PNG or JPEG: ${path}`);
  if (info.width >= REFERENCE_LIMIT || info.height >= REFERENCE_LIMIT)
    throw new Error(`Reference must be smaller than ${REFERENCE_LIMIT}x${REFERENCE_LIMIT}, got ${info.width}x${info.height}: ${path}`);
  return { path, data, ...info };
}

// Read and check a scene file and its reference images.
export async function loadScene(file) {
  const { prompt, references = [], width = 1024, height = 1024, seed } = JSON.parse(await readFile(file, 'utf8'));
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('"prompt" must be a non-empty string.');
  if (!Array.isArray(references)) throw new Error('"references" must be a list of image paths.');
  // Never drop a reference silently: a missing character would change the scene.
  if (references.length > MAX_REFERENCES) throw new Error(`Too many references: ${references.length} (maximum ${MAX_REFERENCES}).`);
  for (const [name, value] of Object.entries({ width, height }))
    if (!Number.isInteger(value) || value < 256 || value > 1920) throw new Error(`"${name}" must be a whole number from 256 to 1920.`);
  if (seed !== undefined && !Number.isInteger(seed)) throw new Error('"seed" must be a whole number.');
  const loaded = [];
  for (const path of references) loaded.push(await loadReference(resolve(dirname(file), path)));
  return { prompt: prompt.trim(), references: loaded, width, height, seed };
}

// One API call. Returns the image bytes.
export async function generateOutline({ prompt, references = [], width, height, seed }, { account, token, model = MODEL }) {
  const form = new FormData();
  form.append('prompt', prompt);
  form.append('width', String(width));
  form.append('height', String(height));
  if (seed !== undefined) form.append('seed', String(seed));
  references.forEach((r, i) => form.append(`input_image_${i}`, new Blob([r.data], { type: r.type }), basename(r.path)));

  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }, // fetch sets the multipart Content-Type itself
    body: form,
  });
  const data = await res.json().catch(() => null);
  const image = data?.result?.image; // base64
  if (!image) throw new Error(`HTTP ${res.status} - ${data?.errors?.map(e => e.message).join('; ') || res.statusText}`);
  return Buffer.from(image, 'base64');
}

async function main(args) {
  const dryRun = args.includes('--dry-run');
  const files = args.filter(a => a !== '--dry-run');
  const flag = files.indexOf('--model');
  const model = flag >= 0 ? files.splice(flag, 2)[1] : MODEL;
  if (files.length !== 1 || !model?.startsWith('@cf/'))
    throw new Error('Usage: node --env-file=.env outline.mjs <scene.json> [--model @cf/...] [--dry-run]');

  const scene = await loadScene(files[0]);
  const request = {
    model, prompt: scene.prompt, width: scene.width, height: scene.height, seed: scene.seed ?? null,
    // Paths are saved relative to the current folder, so records don't expose local user folders.
    references: scene.references.map((r, i) => ({
      field: `input_image_${i}`, path: relative(process.cwd(), r.path).replaceAll('\\', '/'), size: `${r.width}x${r.height}`,
    })),
  };
  if (dryRun) { console.log(JSON.stringify(request, null, 2)); return; }

  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
  if (!account || !token) // The token is never printed.
    throw new Error('CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN is missing. Put them in .env and use --env-file=.env');

  const started = Date.now();
  const image = await generateOutline(scene, { account, token, model });
  const ms = Date.now() - started;

  const suffix = model === MODEL ? '' : `--${model.split('/').pop()}`;
  const dir = `${RESULTS}/outlines/${basename(files[0], '.json')}${suffix}`;
  await mkdir(dir, { recursive: true });
  const createdAt = new Date().toISOString();
  const out = `${dir}/${createdAt.replaceAll(':', '-')}`;
  const ext = imageInfo(image)?.ext ?? 'jpg';
  await writeFile(`${out}.${ext}`, image, { flag: 'wx' });
  await writeFile(`${out}.json`, JSON.stringify({ ...request, ms, createdAt }, null, 2), { flag: 'wx' });
  console.log(`saved ${out}.${ext}`);
}

// Command-line use (skipped when another script imports this file).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
