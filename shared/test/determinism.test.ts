import { readdirSync, readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

/** The shared simulation runs on the client and on the server and must replay exactly: only the seeded rng may make chance. */
describe('shared/src is deterministic', () => {
  const dir = new URL('../src/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
    it(`${file} has no clock or Math.random`, () => {
      const code = readFileSync(new URL(file, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code).not.toMatch(/Math\.random|Date\.now|performance\.now|new Date\(/);
    });
  }
});
