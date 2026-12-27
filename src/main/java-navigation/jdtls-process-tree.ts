import { spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process'

export function terminateProcessTree(child: ChildProcessWithoutNullStreams | null): void {
  if (!child || child.exitCode !== null) {
    return
  }
  if (process.platform === 'win32' && child.pid) {
    try {
      spawnSync('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {
        windowsHide: true,
        stdio: 'ignore',
        timeout: 5000
      })
    } catch {}
  } else if (child.pid) {
    try {
      process.kill(-child.pid, 'SIGKILL')
    } catch {}
  }
  try {
    child.kill('SIGKILL')
  } catch {}
}
