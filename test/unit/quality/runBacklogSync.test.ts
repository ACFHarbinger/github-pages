// @vitest-environment node
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const script = path.join(process.cwd(), 'scripts/ci/run-backlog-sync.sh');

function run(env: Record<string, string | undefined>, args: string[] = []): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync('sh', [script, ...args], {
      env: { ...process.env, ...env },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    const failed = error as { status?: number; stdout?: string; stderr?: string };
    return { status: failed.status ?? 1, stdout: failed.stdout ?? '', stderr: failed.stderr ?? '' };
  }
}

describe('run-backlog-sync', () => {
  it('skips when PROJECT_ID is empty instead of calling the sync script', () => {
    const result = run({ PROJECT_ID: '', REPO_OWNER: 'ACFHarbinger', REPO_NAME: 'github-pages' });
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/PROJECT_ID is unset; skipping backlog sync/);
  });

  it('refuses a configured project id when the repository name is missing', () => {
    const result = run({ PROJECT_ID: 'PVT_test', REPO_OWNER: '', REPO_NAME: '' });
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/REPO_OWNER and REPO_NAME are required/);
  });
});
