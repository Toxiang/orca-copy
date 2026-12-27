const { execFileSync } = require('node:child_process')
const { resolve } = require('node:path')
const base = require('./electron-builder.config.cjs')
const {
  RESOURCE_SUBDIR,
  defaultRuntimePaths,
  finalizePortableJavaApp
} = require('./scripts/desktop-distribution/windows/java-navigation-runtime.cjs')

const projectRoot = resolve(__dirname, '..')
const defaults = defaultRuntimePaths(projectRoot)
const stageRoot = resolve(process.env.ORCA_JAVA_PORTABLE_STAGE ?? defaults.stageRoot)
const outputDir = resolve(process.env.ORCA_JAVA_PORTABLE_OUTPUT ?? defaults.outputDir)

function buildCommit() {
  if (process.env.ORCA_BUILD_COMMIT) {
    return process.env.ORCA_BUILD_COMMIT
  }
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      cwd: projectRoot,
      encoding: 'utf8'
    }).trim()
  } catch {
    return 'unknown'
  }
}

const baseBeforePack = base.beforePack
const baseAfterPack = base.afterPack

module.exports = {
  ...base,
  appId: 'com.toxiang.orca.javaportable',
  productName: 'Orca',
  protocols: [],
  publish: [],
  directories: {
    ...base.directories,
    output: outputDir
  },
  extraMetadata: {
    ...base.extraMetadata,
    productName: 'Orca'
  },
  beforePack: async (context) => {
    await baseBeforePack(context)
  },
  afterPack: async (context) => {
    await baseAfterPack(context)
    if (context.electronPlatformName === 'win32') {
      finalizePortableJavaApp(context.appOutDir, {
        version: context.packager.appInfo.version,
        commit: buildCommit()
      })
    }
  },
  win: {
    ...base.win,
    executableName: 'Orca',
    signtoolOptions: {},
    extraResources: [
      ...(base.win?.extraResources ?? []),
      {
        from: stageRoot,
        to: RESOURCE_SUBDIR
      }
    ]
  }
}
