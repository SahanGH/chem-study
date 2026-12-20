import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildImageArgs, buildRunArgs, DOCKERFILE, imageNameFor } from '../../scripts/e2e-docker.mjs';

const ROOT = resolve(__dirname, '../..');
const IMAGE = 'chem-study-e2e-test';

function readText(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), 'utf8');
}

describe('scripts/e2e-docker.mjs argument lists', () => {
  it('builds the image from the e2e Dockerfile with the repository as context', () => {
    const args = buildImageArgs(IMAGE);

    expect(args[args.indexOf('-f') + 1]).toBe(DOCKERFILE);
    expect(args[args.indexOf('-t') + 1]).toBe(IMAGE);
    expect(args.at(-1)).toBe('.');
  });

  // Two working folders may run at once. With one shared name, the second
  // build would re-tag the image before the first folder's run started, and
  // the first folder would test the second folder's source.
  it('names the image differently for each working folder', () => {
    const first = imageNameFor('C:\\work\\chem-study');
    const second = imageNameFor('C:\\work\\chem-study-unit4');

    expect(first).not.toBe(second);
  });

  it('gives one working folder the same valid image name every time', () => {
    const name = imageNameFor('C:\\work\\chem-study');

    expect(name).toBe(imageNameFor('C:\\work\\chem-study'));
    expect(name).toMatch(/^chem-study-e2e-[0-9a-f]{12}$/);
  });

  it('runs a throwaway container', () => {
    const args = buildRunArgs(IMAGE, 'C:\\repo\\test-results');

    expect(args.slice(0, 4)).toEqual(['run', '--rm', '--init', '--ipc=host']);
  });

  it('mounts the host results folder over the container results folder', () => {
    const args = buildRunArgs(IMAGE, 'C:\\repo\\test-results');

    expect(args).toContain('type=bind,src=C:\\repo\\test-results,dst=/app/test-results');
  });

  it('publishes no ports', () => {
    const args = buildRunArgs(IMAGE, 'C:\\repo\\test-results', ['--project=phone']);

    expect(args.filter((arg) => /^(-p|-P|--publish)/.test(arg))).toEqual([]);
  });

  it('forwards extra arguments to playwright after the image name', () => {
    const args = buildRunArgs(IMAGE, 'C:\\repo\\test-results', ['tests/e2e/home.spec.ts', '--project=phone']);

    expect(args.slice(args.indexOf(IMAGE))).toEqual([
      IMAGE, 'npx', 'playwright', 'test', 'tests/e2e/home.spec.ts', '--project=phone',
    ]);
  });
});

describe('scripts/e2e-docker.mjs run as a command', () => {
  let linkParent: string | undefined;

  // The link is removed by itself first, so that removing the folder can
  // never reach through it into the real scripts folder.
  afterEach(() => {
    if (!linkParent) return;
    rmSync(join(linkParent, 'scripts'), { force: true });
    rmSync(linkParent, { recursive: true, force: true });
    linkParent = undefined;
  });

  // Through a link the entry-point check once came out false, and the script
  // ran nothing and exited 0: a pass with no test run. The search path and
  // the working folder hold no "docker", so no container is started here.
  // (An empty PATH is not enough: Linux then searches the working folder,
  // and this repository has a folder named docker.)
  it('fails with a message when docker cannot be found, even when reached through a link', () => {
    linkParent = mkdtempSync(join(tmpdir(), 'e2e-docker-'));
    const linkedScripts = join(linkParent, 'scripts');
    symlinkSync(resolve(ROOT, 'scripts'), linkedScripts, 'junction');

    const result = spawnSync(process.execPath, [join(linkedScripts, 'e2e-docker.mjs')], {
      cwd: linkParent,
      env: { PATH: linkParent, Path: linkParent },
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
    const from = /^FROM mcr\.microsoft\.com\/playwright:v(\d+\.\d+\.\d+)-\S+$/m.exec(dockerfile);

    expect(installed).toBeDefined();
    expect(from, 'no Playwright FROM line found').not.toBeNull();
    expect(from?.[1]).toBe(installed);
  });
});
