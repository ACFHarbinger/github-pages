// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const script = path.join(process.cwd(), 'scripts/ci/drop-local-gh-pages.sh');
const dirs: string[] = [];

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

function repoWithGhPages(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'gh-pages-'));
  dirs.push(dir);
  git(dir, ['init', '-b', 'main']);
  git(dir, ['config', 'user.email', 'test@example.com']);
  git(dir, ['config', 'user.name', 'Test']);
  writeFileSync(path.join(dir, 'index.html'), 'hi');
  git(dir, ['add', 'index.html']);
  git(dir, ['commit', '-m', 'init']);
  git(dir, ['branch', 'gh-pages']);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('drop-local-gh-pages', () => {
  it('deletes the local gh-pages branch so an orphan checkout can recreate it', () => {
    const dir = repoWithGhPages();
    execFileSync('sh', [script], { cwd: dir });
    expect(git(dir, ['branch'])).not.toMatch(/gh-pages/);
    expect(() => git(dir, ['checkout', '--orphan', 'gh-pages'])).not.toThrow();
  });

  it('does nothing when the local branch is absent', () => {
    const dir = repoWithGhPages();
    git(dir, ['branch', '-D', 'gh-pages']);
    expect(() => execFileSync('sh', [script], { cwd: dir })).not.toThrow();
    expect(git(dir, ['branch'])).not.toMatch(/gh-pages/);
  });
});
