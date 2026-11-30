import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** The globally installed Codex CLI's entry script (npm -g @openai/codex). */
function codexScript(): string {
  const candidates = [
    process.env.CODEX_JS,
    process.env.APPDATA && path.join(process.env.APPDATA, 'npm/node_modules/@openai/codex/bin/codex.js'),
  ].filter((p): p is string => !!p);
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error('Codex CLI not found: npm install -g @openai/codex (or set CODEX_JS)');
  return found;
}

/**
 * Asks Codex ($imagegen, the owner's ChatGPT login) for one image with the given reference
 * images, and copies the image it reports to `out`. Codex's sandbox is read-only, so it
 * leaves the image in its own folder and replies with the path.
 */
export function generateImage(prompt: string, refs: string[], out: string): void {
  const dir = path.dirname(out);
  fs.mkdirSync(dir, { recursive: true });
  const reply = out.replace(/\.png$/, '.reply.txt');
  const args = [codexScript(), 'exec', '--skip-git-repo-check', '--ephemeral', '-C', dir, '-o', reply];
  for (const r of refs) args.push('-i', r);
  // The prompt goes on stdin: `-i` takes several files and would swallow it as one more image.
  const run = spawnSync(process.execPath, args, { input: prompt, encoding: 'utf8', timeout: 10 * 60 * 1000 });
  fs.writeFileSync(out.replace(/\.png$/, '.log'), `${run.stdout ?? ''}\n${run.stderr ?? ''}`);
  const text = fs.existsSync(reply) ? fs.readFileSync(reply, 'utf8') : '';
  const image = text.match(/[A-Za-z]:[^`'"\n]*?\.png/)?.[0];
  if (run.status !== 0 || !image || !fs.existsSync(image)) {
    throw new Error(`Codex gave no image (exit ${run.status}): ${text.slice(0, 300) || (run.stderr ?? '').slice(-300)}`);
  }
  fs.copyFileSync(image, out);
}
