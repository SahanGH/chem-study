import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildImageArgs, buildRunArgs, DOCKERFILE, IMAGE_NAME } from '../../scripts/e2e-docker.mjs';

const ROOT = resolve(__dirname, '../..');

function readText(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), 'utf8');
}

describe('scripts/e2e-docker.mjs argument lists', () => {
  it('builds the image from the e2e Dockerfile with the repository as context', () => {
    const args = buildImageArgs();

    expect(args[args.indexOf('-f') + 1]).toBe(DOCKERFILE);
    expect(args[args.indexOf('-t') + 1]).toBe(IMAGE_NAME);
    expect(args.at(-1)).toBe('.');
  });

  it('runs a throwaway container', () => {
    const args = buildRunArgs('C:\\repo\\test-results');

    expect(args.slice(0, 4)).toEqual(['run', '--rm', '--init', '--ipc=host']);
  });

  it('mounts the host results folder over the container results folder', () => {
    const args = buildRunArgs('C:\\repo\\test-results');

    expect(args).toContain('type=bind,src=C:\\repo\\test-results,dst=/app/test-results');
  });

  it('publishes no ports', () => {
    const args = buildRunArgs('C:\\repo\\test-results', ['--project=phone']);

    expect(args.filter((arg) => /^(-p|-P|--publish)/.test(arg))).toEqual([]);
  });

  it('forwards extra arguments to playwright after the image name', () => {
    const args = buildRunArgs('C:\\repo\\test-results', ['tests/e2e/home.spec.ts', '--project=phone']);

    expect(args.slice(args.indexOf(IMAGE_NAME))).toEqual([
      IMAGE_NAME, 'npx', 'playwright', 'test', 'tests/e2e/home.spec.ts', '--project=phone',
    ]);
  });
});

describe('scripts/e2e-docker.mjs run as a command', () => {
  let linkParent: string | undefined;

  afterEach(() => {
    if (linkParent) rmSync(linkParent, { recursive: true, force: true });
    linkParent = undefined;
  });

  // Through a link the entry-point check once came out false, and the script
  // ran nothing and exited 0: a pass with no test run. An empty PATH makes
  // "docker" unfindable, so no container is started here.
  it('fails with a message when docker cannot be found, even when reached through a link', () => {
    linkParent = mkdtempSync(join(tmpdir(), 'e2e-docker-'));
    const linkedScripts = join(linkParent, 'scripts');
    symlinkSync(resolve(ROOT, 'scripts'), linkedScripts, 'junction');

    const result = spawnSync(process.execPath, [join(linkedScripts, 'e2e-docker.mjs')], {
      env: { PATH: '', Path: '' },
      encoding: 'utf8',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Could not start "docker"');
  });
});

describe('docker/e2e.Dockerfile', () => {
  it('uses a Playwright image tagged with the installed @playwright/test version', () => {
    const lock = JSON.parse(readText('package-lock.json')) as {
      packages?: Record<string, { version?: string }>;
    };
    const installed = lock.packages?.['node_modules/@playwright/test']?.version;
    const dockerfile = readText('docker/e2e.Dockerfile');
    // \r?: a Windows checkout may give the file CRLF line endings.
    const from = /^FROM mcr\.microsoft\.com\/playwright:v(\d+\.\d+\.\d+)-\S+\r?$/m.exec(dockerfile);

    expect(installed).toBeDefined();
    expect(from, 'no Playwright FROM line found').not.toBeNull();
    expect(from?.[1]).toBe(installed);
  });
});
