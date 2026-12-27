import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { forceTerminateProcessTree } from '@orca/process-host/process-tree-termination'

export async function terminateProcessTree(
  child: ChildProcessWithoutNullStreams | null
): Promise<void> {
  if (!child || child.exitCode !== null) {
    return
  }
  try {
    await forceTerminateProcessTree(child)
  } catch {}
  try {
    child.kill('SIGKILL')
  } catch {}
}
