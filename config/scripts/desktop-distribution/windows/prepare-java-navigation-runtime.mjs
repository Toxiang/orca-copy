import { resolve } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  defaultRuntimePaths,
  prepareJavaNavigationRuntime
} = require('./java-navigation-runtime.cjs')

const args = process.argv.slice(2)
function argValue(name, fallback) {
  const index = args.indexOf(name)
  return index !== -1 && args[index + 1] ? args[index + 1] : fallback
}

const projectRoot = resolve(argValue('--project-root', resolve(process.cwd())))
const defaults = defaultRuntimePaths(projectRoot)
const cacheDir = resolve(argValue('--cache-dir', defaults.cacheDir))
const stageRoot = resolve(argValue('--stage-dir', defaults.stageRoot))

const provenance = await prepareJavaNavigationRuntime({ projectRoot, cacheDir, stageRoot })
console.log(JSON.stringify(provenance, null, 2))
