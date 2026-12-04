/** Package terminal launch scripts that reuse the installed Electron runtime. */

import { chmodSync, copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Copy the platform launcher into the application's public command directory.
 * @param destination - Physical runtime/cli directory prepared for the application.
 * @param platform - Target Desktop operating system.
 */
export function prepareDesktopCli(destination: string, platform: 'darwin' | 'win32' | 'linux'): void {
  // Linux resolves the executable at the application root, so it reuses the POSIX launcher with another path.
  const name = platform === 'win32' ? 'dsh.cmd' : 'dsh'
  const source = platform === 'linux' ? 'dsh-linux' : name
  const command = join(destination, 'bin', name)
  mkdirSync(join(destination, 'bin'), { recursive: true })
  copyFileSync(join(import.meta.dirname, '..', 'cli', source), command)
  if (platform === 'darwin' || platform === 'linux') chmodSync(command, 0o755)
}
