import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import decodeWebp, { init as initWebp } from '@jsquash/webp/decode.js';
import { writePng } from './png.ts';

/**
 * Text to image on the AI Horde, a free service that runs on volunteers' graphics cards. The
 * anonymous key needs no account: its jobs wait at the back of the queue, and the service
 * accepts two submissions a second.
 */
const API = 'https://aihorde.net/api/v2';
const HEADERS = {
  // The service sits behind Cloudflare, which turns away the default Node and Python agents.
  'User-Agent': 'generic-script/1.0',
  'Client-Agent': 'generic-script:1:anon',
  apikey: '0000000000',
  'Content-Type': 'application/json',
};
/**
 * FLUX.1 schnell (Apache-2.0: the images are free to use). It follows a long description closely
 * where the pixel-art Stable Diffusion models do not: a pressure cooker came back as a plain
 * can and a plate of rice and beans as a lantern.
 */
const MODEL = 'Flux.1-Schnell fp8 (Compact)';
const SUBMIT_GAP_MS = 1500;
const POLL_MS = 8000;
const GIVE_UP_MS = 20 * 60 * 1000;
// A job waits about 13 minutes in the anonymous queue, so the number of jobs sent at once sets how fast a batch comes back (12 at once gave about one drawing a minute).
const IN_FLIGHT = 48;

/** The flat green background is what the pipeline clears afterwards. */
export const iconPrompt = (description: string): string =>
  `Pixel art game item icon of ${description}. Bold chunky pixel art with a thick dark outline, three shades per colour, grimy worn colours, hard-edged pixels, one object centred and filling most of the frame, on a plain flat solid green background, no text.`;

export interface IconJob {
  /** The PNG's name in the output folder. */
  name: string;
  description: string;
  seed: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call<T>(method: 'GET' | 'POST', route: string, body?: unknown): Promise<T> {
  for (let tries = 0; ; tries++) {
    const res = await fetch(API + route, { method, headers: HEADERS, body: body === undefined ? undefined : JSON.stringify(body) });
    if (res.status === 429 && tries < 10) {
      await sleep(2500);
      continue;
    }
    if (!res.ok) throw new Error(`${method} ${route}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return (await res.json()) as T;
  }
}

let nextSubmit = 0;
/** Spaces the submissions of all the jobs running side by side. */
async function paced(): Promise<void> {
  const wait = nextSubmit - Date.now();
  nextSubmit = Math.max(Date.now(), nextSubmit) + SUBMIT_GAP_MS;
  if (wait > 0) await sleep(wait);
}

async function drawOne(job: IconJob, out: string): Promise<void> {
  await paced();
  const { id } = await call<{ id: string }>('POST', '/generate/async', {
    prompt: iconPrompt(job.description),
    params: { sampler_name: 'k_euler', cfg_scale: 1, width: 768, height: 768, steps: 6, n: 1, seed: String(job.seed) },
    nsfw: false, censor_nsfw: true, trusted_workers: false, slow_workers: true, models: [MODEL],
    // r2: the image is fetched from a link; shared: false keeps it out of the service's public dataset.
    r2: true, shared: false,
  });
  const started = Date.now();
  for (;;) {
    await sleep(POLL_MS);
    const check = await call<{ done: boolean; faulted: boolean }>('GET', `/generate/check/${id}`);
    if (check.faulted) throw new Error('the service gave up on the job');
    if (check.done) break;
    if (Date.now() - started > GIVE_UP_MS) throw new Error('still in the queue after 20 minutes');
  }
  const status = await call<{ generations?: { img: string; censored?: boolean }[] }>('GET', `/generate/status/${id}`);
  const made = status.generations?.[0];
  if (!made) throw new Error('the service returned no image');
  // A flagged image comes back replaced by a warning picture, which must not be taken for an icon.
  if (made.censored) throw new Error("the worker's safety filter replaced the image");
  const link = made.img;
  const bytes = Buffer.from(await (await fetch(link, { headers: { 'User-Agent': HEADERS['User-Agent'] } })).arrayBuffer());
  const image = await decodeWebp(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  writePng(out, { width: image.width, height: image.height, data: new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.byteLength) });
}

/**
 * Draws each job into `<dir>/<name>.png` (768x768, on the flat background the prompt asks for).
 * Jobs whose file already exists are skipped, so running again only fills the gaps.
 */
export async function drawIcons(jobs: IconJob[], dir: string): Promise<void> {
  fs.mkdirSync(dir, { recursive: true });
  const queue = jobs.filter((j) => !fs.existsSync(path.join(dir, `${j.name}.png`)));
  if (queue.length === 0) return;
  const wasm = path.join(path.dirname(createRequire(import.meta.url).resolve('@jsquash/webp/decode.js')), 'codec/dec/webp_dec.wasm');
  await initWebp({ wasmBinary: fs.readFileSync(wasm) });
  const failed: string[] = [];
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        await drawOne(job, path.join(dir, `${job.name}.png`));
        console.log(`drew ${job.name}`);
      } catch (e) {
        failed.push(job.name);
        console.log(`${job.name} failed: ${(e as Error).message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(IN_FLIGHT, queue.length) }, worker));
  if (failed.length > 0) throw new Error(`${failed.length} icons failed (run the command again to retry them): ${failed.join(' ')}`);
}
