import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');

function readText(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), 'utf8');
}

describe('scripts/e2e-docker.mjs argument lists', () => {
  it('builds the image from the e2e Dockerfile with the repository as context', async () => {
    const { buildImageArgs, DOCKERFILE, IMAGE_NAME } = await import('../../scripts/e2e-docker.mjs');

    expect(buildImageArgs()).toEqual(['build', '-f', DOCKERFILE, '-t', IMAGE_NAME, '.']);
  });

  it('runs a throwaway container that mounts results, forwards extra arguments and publishes no ports', async () => {
    const { buildRunArgs, IMAGE_NAME } = await import('../../scripts/e2e-docker.mjs');

    const args = buildRunArgs('C:\\repo\\test-results', ['tests/e2e/home.spec.ts', '--project=phone']);

    expect(args.slice(0, 4)).toEqual(['run', '--rm', '--init', '--ipc=host']);
    expect(args).toContain('type=bind,src=C:\\repo\\test-results,dst=/app/test-results');
    expect(args).not.toContain('-p');
    expect(args).not.toContain('--publish');
    expect(args.slice(args.indexOf(IMAGE_NAME))).toEqual([
      IMAGE_NAME, 'npx', 'playwright', 'test', 'tests/e2e/home.spec.ts', '--project=phone',
    ]);
  });
});

describe('docker/e2e.Dockerfile', () => {
  it('uses a Playwright image tagged with the installed @playwright/test version', () => {
    const lock = JSON.parse(readText('package-lock.json')) as {
      packages: Record<string, { version: string }>;
    };
    const installed = lock.packages['node_modules/@playwright/test']?.version;
    const dockerfile = readText('docker/e2e.Dockerfile');
    // \r?: a Windows checkout may give the file CRLF line endings.
    const from = /^FROM mcr\.microsoft\.com\/playwright:v(\d+\.\d+\.\d+)-\S+\r?$/m.exec(dockerfile);

    expect(installed).toBeDefined();
    expect(from, 'no Playwright FROM line found').not.toBeNull();
    expect(from?.[1]).toBe(installed);
  });
});
