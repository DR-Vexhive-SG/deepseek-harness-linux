/** Approved packaging workflows and machine publication targets. */
import { z } from 'zod'

/**
 * Each listed target is produced by its own manually dispatched workflow. `linux-x64` is absent
 * because this fork carries no Linux package workflow: that target is packaged on a local machine
 * and its artifact is attached to a GitHub Release by hand.
 */
export const desktopPackageWorkflows = {
  'mac-arm64': '.github/workflows/macos-package.yml',
  'mac-x64': '.github/workflows/macos-intel-package.yml',
  'win-x64': '.github/workflows/windows-package.yml',
} as const

const targetSchema = z.enum(['mac-arm64', 'mac-x64', 'win-x64', 'linux-x64'])

/**
 * Machine labels are unique; a scalar target is shorthand for a one-element target list. A machine
 * may route only targets whose package workflow exists, so no route can claim linux-x64.
 */
export const desktopPublishRunnersSchema = z.record(z.string(), z.object({
  label: z.string().regex(/^dsh-[a-z0-9-]+$/u),
  target: z.union([targetSchema, z.array(targetSchema).min(1)])
    .transform(value => typeof value === 'string' ? [value] : value),
})).superRefine((routes, context) => {
  for (const [runner, route] of Object.entries(routes)) {
    for (const target of route.target) {
      if (!(target in desktopPackageWorkflows)) {
        context.addIssue({ code: 'custom', path: [runner, 'target'],
          message: `desktop publish: ${runner} routes ${target}, which has no package workflow` })
      }
    }
  }
})
