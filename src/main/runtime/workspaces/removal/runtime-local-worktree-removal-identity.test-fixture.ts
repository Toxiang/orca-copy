import { execFile } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { readCheckoutMarkerIdentity } from '../../../workspaces/removal/worktree-removal-gitdir-identity'

const execFileAsync = promisify(execFile)

export async function git(args: string[], cwd: string): Promise<void> {
  await execFileAsync('git', args, { cwd })
}

export async function initRepo(path: string): Promise<void> {
  await mkdir(path, { recursive: true })
  await git(['init', '-q'], path)
  await git(['config', 'user.email', 'removal@example.invalid'], path)
  await git(['config', 'user.name', 'Worktree Removal'], path)
  await git(['config', 'maintenance.auto', 'false'], path)
  await writeFile(join(path, 'seed.txt'), 'seed\n')
  await git(['add', '-A'], path)
  await git(['commit', '-qm', 'seed'], path)
}

export async function replaceWithOtherRepoCheckout(scratchDir: string): Promise<{
  repoPath: string
  worktreePath: string
  record: { worktreePath: string; gitdir: string | undefined }
}> {
  const repoPath = join(scratchDir, 'repo')
  const otherRepoPath = join(scratchDir, 'other')
  const worktreePath = join(scratchDir, 'checkout')
  await initRepo(repoPath)
  await initRepo(otherRepoPath)
  await git(['worktree', 'add', '-q', worktreePath, '-b', 'feature'], repoPath)
  const record = { worktreePath, gitdir: await readCheckoutMarkerIdentity(worktreePath) }
  // The accepted registration is gone and another repo's checkout now sits at the path.
  await git(['worktree', 'remove', '--force', worktreePath], repoPath)
  await git(['worktree', 'add', '-q', worktreePath, '-b', 'other'], otherRepoPath)
  await writeFile(join(worktreePath, 'work.txt'), 'unsaved\n')
  return { repoPath, worktreePath, record }
}
