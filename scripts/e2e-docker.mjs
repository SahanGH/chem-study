// Runs the Playwright suite inside a Linux container.
// Usage: npm run test:e2e:docker -- [playwright arguments]
import { spawnSync } from 'node:child_process';
import { mkdirSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const IMAGE_NAME = 'chem-study-e2e';
export const DOCKERFILE = 'docker/e2e.Dockerfile';
export const CONTAINER_RESULTS = '/app/test-results';

export function buildImageArgs() {
  return ['build', '-f', DOCKERFILE, '-t', IMAGE_NAME, '.'];
}

// --ipc=host: Chromium can exhaust the container's small shared memory.
// No ports are published: the preview server stays inside the container.
export function buildRunArgs(hostResultsDir, extraArgs = []) {
  return [
    'run',
    '--rm',
    '--init',
    '--ipc=host',
    '--mount',
    `type=bind,src=${hostResultsDir},dst=${CONTAINER_RESULTS}`,
    IMAGE_NAME,
    'npx',
    'playwright',
    'test',
    ...extraArgs,
  ];
}

function runDocker(args, cwd) {
  const result = spawnSync('docker', args, { cwd, stdio: 'inherit' });
  if (result.error) {
    const missing = result.error.code === 'ENOENT';
    console.error(
      missing
        ? 'Could not start "docker": it is not installed or not on PATH. Install Docker Desktop and try again.'
        : `Could not run "docker ${args[0]}": ${result.error.message}`,
    );
    return 1;
  }
  if (result.status === null) {
    console.error(`"docker ${args[0]}" was stopped by signal ${result.signal}.`);
    return 1;
  }
  return result.status;
}

function main() {
  const root = resolve(fileURLToPath(import.meta.url), '..', '..');
  const hostResults = resolve(root, 'test-results');
  mkdirSync(hostResults, { recursive: true });

  const buildStatus = runDocker(buildImageArgs(), root);
  if (buildStatus !== 0) {
    console.error(
      'The image did not build. If the message above says the daemon is not running, start Docker Desktop and run this again.',
    );
    return buildStatus;
  }
  return runDocker(buildRunArgs(hostResults, process.argv.slice(2)), root);
}

// Real paths on both sides: Node resolves links in import.meta.url but not in
// argv[1], so a plain comparison fails when the script is reached through a
// symlink or junction, and the command would then run no test and succeed.
const entryPoint = process.argv[1];
if (entryPoint && realpathSync(entryPoint) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exit(main());
}
