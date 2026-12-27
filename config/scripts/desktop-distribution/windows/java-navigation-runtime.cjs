const { createHash } = require('node:crypto')
const {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} = require('node:fs')
const https = require('node:https')
const { join, resolve } = require('node:path')
const { spawnSync } = require('node:child_process')

const RESOURCE_SUBDIR = 'java-navigation'
const JDTLS_SUBDIR = 'jdtls'
const JAVA21_SUBDIR = 'java21'
const LICENSE_SUBDIR = 'licenses'

const JDTLS_PIN = {
  release: '1.58.0-202604151538',
  version: '1.58.0',
  archiveName: 'jdt-language-server-1.58.0-202604151538.tar.gz',
  url: 'https://download.eclipse.org/jdtls/milestones/1.58.0/jdt-language-server-1.58.0-202604151538.tar.gz',
  sha256: '2a5bbe55ec91b4325392050dc422cead3220a2459b3766be35e1fff45b4a50d9',
  size: 51482806,
  coreJar: 'org.eclipse.jdt.ls.core_1.58.0.202604151538.jar',
  launcherPattern: /^org\.eclipse\.equinox\.launcher_.*\.jar$/,
  configDir: 'config_win'
}

const JAVA21_PIN = {
  version: '21.0.13.1+2',
  vendor: 'Azul Zulu Community',
  archiveName: 'zulu21.54.201-ca-jre21.0.13.1-win_x64.zip',
  url: 'https://cdn.azul.com/zulu/bin/zulu21.54.201-ca-jre21.0.13.1-win_x64.zip',
  sha256: '888995f738298e22c34c3e4bf72230573360e4b63a19455ec76c0bf59235a972',
  size: 49379100,
  metadataUrl:
    'https://api.azul.com/metadata/v1/zulu/packages/b74183d9-e32f-4ba4-a923-9420a32566bd/'
}

const LICENSE_ENTRY_PATTERN =
  /(?:^|\/)(?:about\.html|about\.properties|about_files\/.+|META-INF\/(?:LICENSE(?:\.[A-Za-z0-9]+)?|NOTICE(?:\.[A-Za-z0-9]+)?)|LICENSE(?:\.[A-Za-z0-9]+)?|NOTICE(?:\.[A-Za-z0-9]+)?)$/i

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex')
}

function defaultBuildRoot(projectRoot = resolve(__dirname, '../../../..')) {
  return resolve(projectRoot, '..', '.agent-specs', 'portable-jdtls-build')
}

function defaultRuntimePaths(projectRoot = resolve(__dirname, '../../../..')) {
  const buildRoot = defaultBuildRoot(projectRoot)
  return {
    buildRoot,
    cacheDir: join(buildRoot, 'cache'),
    stageRoot: join(buildRoot, 'assets', RESOURCE_SUBDIR),
    outputDir: join(buildRoot, 'dist')
  }
}

function requireSuccess(result, label) {
  if (result.error || result.status !== 0) {
    throw new Error(
      `${label} failed (status ${result.status ?? 'error'}): ${result.error?.message ?? result.stderr ?? ''}`
    )
  }
}

function runTar(args, label) {
  requireSuccess(
    spawnSync('tar', args, { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }),
    label
  )
}

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms))
}

function downloadOnce(url, destination, log, redirects = 0) {
  return new Promise((resolveDownload, rejectDownload) => {
    const request = https.get(
      url,
      { headers: { 'User-Agent': 'orca-java-portable-build/1.0' } },
      (response) => {
        if (
          response.statusCode &&
          response.statusCode >= 300 &&
          response.statusCode < 400 &&
          response.headers.location
        ) {
          response.resume()
          if (redirects >= 8) {
            rejectDownload(new Error(`too many redirects for ${url}`))
            return
          }
          resolveDownload(
            downloadOnce(
              new URL(response.headers.location, url).toString(),
              destination,
              log,
              redirects + 1
            )
          )
          return
        }
        if (response.statusCode !== 200) {
          response.resume()
          rejectDownload(new Error(`HTTP ${response.statusCode} for ${url}`))
          return
        }
        const output = require('node:fs').createWriteStream(destination)
        let bytes = 0
        let nextLog = 8 * 1024 * 1024
        response.on('data', (chunk) => {
          bytes += chunk.length
          if (bytes >= nextLog) {
            nextLog += 8 * 1024 * 1024
            log(`download ${url} ${(bytes / 1024 / 1024).toFixed(1)} MiB`)
          }
        })
        response.on('error', rejectDownload)
        output.on('error', rejectDownload)
        output.on('finish', () => resolveDownload(bytes))
        response.pipe(output)
      }
    )
    request.setTimeout(120000, () => request.destroy(new Error(`download timeout for ${url}`)))
    request.on('error', rejectDownload)
  })
}

async function ensurePinnedArchive(pin, cacheDir, log) {
  mkdirSync(cacheDir, { recursive: true })
  const destination = join(cacheDir, pin.archiveName)
  if (existsSync(destination)) {
    const existingHash = sha256File(destination)
    if (existingHash === pin.sha256) {
      log(`cache hit verified sha256 ${pin.sha256} ${pin.archiveName}`)
      return { path: destination, cached: true, bytes: statSync(destination).size }
    }
    log(`cache mismatch for ${pin.archiveName}; re-downloading`)
    rmSync(destination, { force: true })
  }
  const partial = `${destination}.part`
  let lastError
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    rmSync(partial, { force: true })
    try {
      log(`fetching ${pin.url} (attempt ${attempt})`)
      await downloadOnce(pin.url, partial, log)
      const actual = sha256File(partial)
      if (actual !== pin.sha256) {
        throw new Error(
          `sha256 mismatch for ${pin.archiveName}: got ${actual}, expected ${pin.sha256}`
        )
      }
      renameSync(partial, destination)
      log(`downloaded ${pin.archiveName} sha256=${actual}`)
      return { path: destination, cached: false, bytes: statSync(destination).size }
    } catch (error) {
      lastError = error
      log(`download attempt ${attempt} failed: ${error.message}`)
      if (attempt < 4) {
        await sleep(2000 * attempt)
      }
    }
  }
  throw lastError
}

async function fetchJsonOptional(url, log) {
  try {
    const body = await new Promise((resolveFetch, rejectFetch) => {
      const request = https.get(
        url,
        { headers: { 'User-Agent': 'orca-java-portable-build/1.0' } },
        (response) => {
          if (response.statusCode !== 200) {
            response.resume()
            rejectFetch(new Error(`HTTP ${response.statusCode}`))
            return
          }
          let text = ''
          response.setEncoding('utf8')
          response.on('data', (chunk) => {
            text += chunk
          })
          response.on('end', () => resolveFetch(text))
          response.on('error', rejectFetch)
        }
      )
      request.setTimeout(10000, () => request.destroy(new Error('metadata timeout')))
      request.on('error', rejectFetch)
    })
    return JSON.parse(body)
  } catch (error) {
    log(`official metadata check unavailable: ${error.message}`)
    return null
  }
}

function verifyJavaRuntime(javaHome) {
  const executable = join(javaHome, 'bin', 'java.exe')
  if (!existsSync(executable)) {
    throw new Error(`Missing bundled Windows Java executable: ${executable}`)
  }
  const releasePath = join(javaHome, 'release')
  const release = readFileSync(releasePath, 'utf8')
  const javaVersion = /^JAVA_VERSION="([^"]+)"/m.exec(release)?.[1]
  if (!javaVersion || !javaVersion.startsWith('21.0.13.1')) {
    throw new Error(`Unexpected bundled Java version: ${javaVersion ?? 'missing'}`)
  }
  const probe = spawnSync(executable, ['-version'], {
    encoding: 'utf8',
    timeout: 10000,
    windowsHide: true
  })
  requireSuccess(probe, 'bundled java -version')
  const output = `${probe.stdout ?? ''}\n${probe.stderr ?? ''}`
  if (!/version "21\.0\.13\.1/.test(output)) {
    throw new Error(`Bundled java -version mismatch: ${output.trim()}`)
  }
  return { version: javaVersion, output: output.trim() }
}

function extractJdtlsLicenses(jdtlsHome, licensesDir, log) {
  const extractedRoot = join(licensesDir, 'eclipse-jdtls', 'extracted')
  mkdirSync(extractedRoot, { recursive: true })
  const manifest = []
  let eplText = null
  let noticeText = null
  for (const folder of ['plugins', 'features']) {
    const dir = join(jdtlsHome, folder)
    if (!existsSync(dir)) {
      continue
    }
    for (const name of readdirSync(dir)
      .filter((entry) => entry.endsWith('.jar'))
      .sort()) {
      const jarPath = join(dir, name)
      const list = spawnSync('tar', ['-tf', jarPath], {
        encoding: 'utf8',
        windowsHide: true,
        maxBuffer: 16 * 1024 * 1024
      })
      if (list.error || list.status !== 0) {
        log(`warning: unable to list ${name}`)
        continue
      }
      const entries = (list.stdout ?? '')
        .split(/\r?\n/)
        .map((entry) => entry.trim())
        .filter((entry) => entry && LICENSE_ENTRY_PATTERN.test(entry))
      if (entries.length === 0) {
        continue
      }
      const safeJarName = name.replace(/\.jar$/i, '')
      const destination = join(extractedRoot, safeJarName)
      mkdirSync(destination, { recursive: true })
      runTar(['-xf', jarPath, '-C', destination, ...entries], `extract licenses from ${name}`)
      for (const entry of entries) {
        manifest.push(`${folder}/${name}/${entry}`)
        const filePath = join(destination, ...entry.split('/'))
        if (!eplText && existsSync(filePath) && /LICENSE-2\.0\.txt$/i.test(entry)) {
          eplText = readFileSync(filePath, 'utf8')
        }
        if (!noticeText && existsSync(filePath) && /(?:^|\/)NOTICE$/i.test(entry)) {
          noticeText = readFileSync(filePath, 'utf8')
        }
      }
    }
  }
  const root = join(licensesDir, 'eclipse-jdtls')
  if (eplText) {
    writeFileSync(join(root, 'EPL-2.0.txt'), eplText, 'utf8')
  }
  if (noticeText) {
    writeFileSync(join(root, 'NOTICE.txt'), noticeText, 'utf8')
  }
  writeFileSync(
    join(root, 'README.txt'),
    [
      'Eclipse JDT Language Server 1.58.0-202604151538',
      `Source: ${JDTLS_PIN.url}`,
      `SHA-256: ${JDTLS_PIN.sha256}`,
      'License: Eclipse Public License 2.0 (EPL-2.0).',
      'This directory retains the LICENSE, NOTICE, about.html and about_files entries',
      'embedded in the bundled JDT LS plugins/features jars.',
      ''
    ].join('\r\n'),
    'utf8'
  )
  log(`extracted ${manifest.length} license/notice entries from JDT LS jars`)
  return manifest
}

function copyJavaLicenses(javaHome, licensesDir, metadata, log) {
  const root = join(licensesDir, 'azul-zulu-jre')
  mkdirSync(root, { recursive: true })
  const legalDir = join(javaHome, 'legal')
  if (existsSync(legalDir)) {
    cpSync(legalDir, join(root, 'legal'), { recursive: true })
  }
  for (const name of ['LICENSE', 'README', 'release']) {
    const source = join(javaHome, name)
    if (existsSync(source) && statSync(source).isFile()) {
      cpSync(source, join(root, name))
    }
  }
  writeFileSync(
    join(root, 'official-metadata.json'),
    `${JSON.stringify(metadata ?? { pinned: JAVA21_PIN }, null, 2)}\n`,
    'utf8'
  )
  log('copied Azul Zulu Java 21 runtime legal notices')
}

function writeNoticeFiles(licensesDir, provenance, jdtManifest, javaMetadata) {
  const lines = [
    'Orca Java Navigation Portable — Third-Party Notices',
    '',
    'Eclipse JDT Language Server',
    `  Release: ${JDTLS_PIN.release}`,
    `  Official source: ${JDTLS_PIN.url}`,
    `  SHA-256: ${JDTLS_PIN.sha256}`,
    '  License: Eclipse Public License 2.0 (EPL-2.0)',
    '  License files: eclipse-jdtls/EPL-2.0.txt, eclipse-jdtls/NOTICE.txt,',
    '  eclipse-jdtls/extracted/ (license/notice/about entries from bundled jars)',
    '',
    'Azul Zulu Community JRE 21',
    `  Version: ${JAVA21_PIN.version}`,
    `  Official source: ${JAVA21_PIN.url}`,
    `  Official metadata: ${JAVA21_PIN.metadataUrl}`,
    `  SHA-256: ${JAVA21_PIN.sha256}`,
    `  Official metadata SHA-256: ${javaMetadata?.sha256_hash ?? 'not available at build time (pinned hash verified)'}`,
    '  License: GNU General Public License v2 with Classpath Exception (GPLv2+CE)',
    '  License files: azul-zulu-jre/legal/ (copied from the official runtime)',
    '',
    'Orca application',
    '  See the top-level LICENSE file in the Orca source distribution;',
    '  Electron/Chromium licenses are retained in LICENSE.electron.txt and',
    '  LICENSES.chromium.html at the package root.',
    '',
    `Extracted JDT LS license/notice entries (${jdtManifest.length}):`,
    ...jdtManifest.map((entry) => `  ${entry}`),
    ''
  ]
  writeFileSync(join(licensesDir, 'THIRD-PARTY-NOTICES.txt'), lines.join('\r\n'), 'utf8')
  writeFileSync(
    join(licensesDir, 'provenance.json'),
    `${JSON.stringify(provenance, null, 2)}\n`,
    'utf8'
  )
}

function verifyStagedJavaNavigationRuntime(stageRoot) {
  const required = [
    join(stageRoot, JDTLS_SUBDIR, 'plugins'),
    join(stageRoot, JDTLS_SUBDIR, JDTLS_PIN.configDir, 'config.ini'),
    join(stageRoot, JDTLS_SUBDIR, 'plugins', JDTLS_PIN.coreJar),
    join(stageRoot, JAVA21_SUBDIR, 'bin', 'java.exe'),
    join(stageRoot, JAVA21_SUBDIR, 'release'),
    join(stageRoot, LICENSE_SUBDIR, 'THIRD-PARTY-NOTICES.txt'),
    join(stageRoot, LICENSE_SUBDIR, 'eclipse-jdtls', 'EPL-2.0.txt'),
    join(stageRoot, 'provenance.json')
  ]
  for (const filePath of required) {
    if (!existsSync(filePath)) {
      throw new Error(`Missing staged Java navigation asset: ${filePath}`)
    }
  }
  const launcher = readdirSync(join(stageRoot, JDTLS_SUBDIR, 'plugins')).find((name) =>
    JDTLS_PIN.launcherPattern.test(name)
  )
  if (!launcher) {
    throw new Error('Missing JDT LS Equinox launcher jar in staged plugins directory')
  }
  return { launcherJar: launcher }
}

async function prepareJavaNavigationRuntime(options = {}) {
  const projectRoot = options.projectRoot ?? resolve(__dirname, '../../../..')
  const paths = defaultRuntimePaths(projectRoot)
  const cacheDir = options.cacheDir ?? paths.cacheDir
  const stageRoot = options.stageRoot ?? paths.stageRoot
  const log = options.log ?? ((message) => console.log(`[java-navigation-runtime] ${message}`))

  const jdtArchive = await ensurePinnedArchive(JDTLS_PIN, cacheDir, log)
  const javaArchive = await ensurePinnedArchive(JAVA21_PIN, cacheDir, log)
  const javaMetadata = await fetchJsonOptional(JAVA21_PIN.metadataUrl, log)
  if (javaMetadata?.sha256_hash && javaMetadata.sha256_hash.toLowerCase() !== JAVA21_PIN.sha256) {
    throw new Error(
      `Azul official metadata sha256 mismatch: ${javaMetadata.sha256_hash} vs pinned ${JAVA21_PIN.sha256}`
    )
  }

  const workRoot = `${stageRoot}.work`
  rmSync(workRoot, { recursive: true, force: true })
  rmSync(stageRoot, { recursive: true, force: true })
  mkdirSync(workRoot, { recursive: true })
  mkdirSync(join(stageRoot, JDTLS_SUBDIR), { recursive: true })
  mkdirSync(join(stageRoot, LICENSE_SUBDIR), { recursive: true })

  log(`extracting ${JDTLS_PIN.archiveName}`)
  const jdtWork = join(workRoot, 'jdtls')
  mkdirSync(jdtWork, { recursive: true })
  runTar(['-xzf', jdtArchive.path, '-C', jdtWork], 'extract JDT LS')
  for (const entry of readdirSync(jdtWork)) {
    cpSync(join(jdtWork, entry), join(stageRoot, JDTLS_SUBDIR, entry), { recursive: true })
  }

  log(`extracting ${JAVA21_PIN.archiveName}`)
  const javaWork = join(workRoot, 'java21')
  mkdirSync(javaWork, { recursive: true })
  runTar(['-xf', javaArchive.path, '-C', javaWork], 'extract Azul Zulu JRE 21')
  const javaRoot = readdirSync(javaWork).find((entry) =>
    existsSync(join(javaWork, entry, 'bin', 'java.exe'))
  )
  if (!javaRoot) {
    throw new Error('Could not locate bin/java.exe in extracted Java 21 archive')
  }
  cpSync(join(javaWork, javaRoot), join(stageRoot, JAVA21_SUBDIR), { recursive: true })
  rmSync(workRoot, { recursive: true, force: true })

  const jdtPlugins = join(stageRoot, JDTLS_SUBDIR, 'plugins')
  if (!existsSync(join(jdtPlugins, JDTLS_PIN.coreJar))) {
    throw new Error(`JDT LS version check failed: missing ${JDTLS_PIN.coreJar}`)
  }
  if (!existsSync(join(stageRoot, JDTLS_SUBDIR, JDTLS_PIN.configDir, 'config.ini'))) {
    throw new Error(`JDT LS Windows config directory check failed: ${JDTLS_PIN.configDir}`)
  }
  const launcherJar = readdirSync(jdtPlugins).find((name) => JDTLS_PIN.launcherPattern.test(name))
  if (!launcherJar) {
    throw new Error('JDT LS launcher jar not found')
  }
  const javaProbe = verifyJavaRuntime(join(stageRoot, JAVA21_SUBDIR))
  const jdtManifest = extractJdtlsLicenses(
    join(stageRoot, JDTLS_SUBDIR),
    join(stageRoot, LICENSE_SUBDIR),
    log
  )
  copyJavaLicenses(
    join(stageRoot, JAVA21_SUBDIR),
    join(stageRoot, LICENSE_SUBDIR),
    javaMetadata,
    log
  )
  const provenance = {
    schemaVersion: 1,
    generatedBy: 'config/scripts/desktop-distribution/windows/prepare-java-navigation-runtime.mjs',
    jdtls: {
      release: JDTLS_PIN.release,
      version: JDTLS_PIN.version,
      url: JDTLS_PIN.url,
      sha256: JDTLS_PIN.sha256,
      bytes: jdtArchive.bytes,
      cachedAtBuild: jdtArchive.cached,
      coreJar: JDTLS_PIN.coreJar,
      launcherJar,
      configDir: JDTLS_PIN.configDir,
      license: 'EPL-2.0'
    },
    java: {
      vendor: JAVA21_PIN.vendor,
      version: JAVA21_PIN.version,
      url: JAVA21_PIN.url,
      sha256: JAVA21_PIN.sha256,
      bytes: javaArchive.bytes,
      cachedAtBuild: javaArchive.cached,
      metadataUrl: JAVA21_PIN.metadataUrl,
      officialMetadataSha256: javaMetadata?.sha256_hash ?? null,
      executable: 'bin/java.exe',
      releaseVersion: javaProbe.version,
      license: 'GPLv2+CE'
    },
    licenses: {
      notices: `${LICENSE_SUBDIR}/THIRD-PARTY-NOTICES.txt`,
      jdtlsEntries: jdtManifest.length,
      javaLegal: existsSync(join(stageRoot, JAVA21_SUBDIR, 'legal'))
    }
  }
  writeNoticeFiles(join(stageRoot, LICENSE_SUBDIR), provenance, jdtManifest, javaMetadata)
  writeFileSync(
    join(stageRoot, 'provenance.json'),
    `${JSON.stringify(provenance, null, 2)}\n`,
    'utf8'
  )
  verifyStagedJavaNavigationRuntime(stageRoot)
  log(`staged runtime at ${stageRoot}`)
  return provenance
}

function verifyPackagedJavaNavigationResources(resourcesDir) {
  const runtimeRoot = join(resourcesDir, RESOURCE_SUBDIR)
  const verified = verifyStagedJavaNavigationRuntime(runtimeRoot)
  const provenance = JSON.parse(readFileSync(join(runtimeRoot, 'provenance.json'), 'utf8'))
  if (provenance.jdtls?.coreJar !== JDTLS_PIN.coreJar) {
    throw new Error('Packaged JDT LS core version does not match the pinned runtime')
  }
  if (provenance.java?.version !== JAVA21_PIN.version) {
    throw new Error('Packaged Java runtime version does not match the pinned runtime')
  }
  if (!existsSync(join(resourcesDir, 'app.asar'))) {
    throw new Error(`Packaged resources missing app.asar: ${resourcesDir}`)
  }
  return { runtimeRoot, ...verified }
}

function portableDataRootName() {
  return 'Orca-Custom-Java'
}

function launcherScript() {
  return [
    '@echo off',
    'setlocal EnableExtensions',
    'set "APP_DIR=%~dp0"',
    'if "%APP_DIR:~-1%"=="\\" set "APP_DIR=%APP_DIR:~0,-1%"',
    'set "APP_EXE=%APP_DIR%\\Orca.exe"',
    'if not exist "%APP_EXE%" (',
    '  echo Unable to find Orca.exe next to this launcher: "%APP_EXE%"',
    '  pause',
    '  exit /b 1',
    ')',
    '',
    'rem Keep only an explicit background-launch flag; drop inherited Orca/runtime/profile pointers.',
    'set "KEEP_ORCA_BACKGROUND_LAUNCH=%ORCA_BACKGROUND_LAUNCH%"',
    'for /f "delims==" %%A in (\'set ORCA_ 2^>nul\') do set "%%A="',
    'set "ELECTRON_RUN_AS_NODE="',
    'set "ELECTRON_NO_ATTACH_CONSOLE="',
    'set "ELECTRON_ENABLE_LOGGING="',
    'set "NODE_REPL_EXTERNAL_MODULE="',
    'if defined KEEP_ORCA_BACKGROUND_LAUNCH set "ORCA_BACKGROUND_LAUNCH=%KEEP_ORCA_BACKGROUND_LAUNCH%"',
    '',
    'if not defined LOCALAPPDATA set "LOCALAPPDATA=%USERPROFILE%\\AppData\\Local"',
    `set "DATA_ROOT=%LOCALAPPDATA%\\${portableDataRootName()}"`,
    'set "USER_DATA=%DATA_ROOT%\\UserData"',
    'set "DAEMON_ROOT=%DATA_ROOT%\\DaemonHost"',
    'if not exist "%USER_DATA%" mkdir "%USER_DATA%" >nul 2>nul',
    'if not exist "%DAEMON_ROOT%" mkdir "%DAEMON_ROOT%" >nul 2>nul',
    '',
    'set "ORCA_CUSTOM_PORTABLE=1"',
    'set "ORCA_USER_DATA_PATH=%USER_DATA%"',
    'set "ORCA_CUSTOM_DAEMON_ROOT=%DAEMON_ROOT%"',
    'set "PATH=%APP_DIR%\\resources\\bin;%PATH%"',
    '',
    'rem The bundled Java 21 runtime and JDT LS are resolved by Orca from resources\\java-navigation.',
    'start "" "%APP_EXE%" "--user-data-dir=%USER_DATA%" %*',
    'exit /b 0',
    ''
  ].join('\r\n')
}

function readmeText(version, commit) {
  return [
    `Orca 定制版 ${version} — Windows x64 便携免安装版（内置 Java 21 运行时与 Eclipse JDT LS 1.58.0，短 SHA ${commit}）`,
    '',
    '使用方式',
    '1. 将整个压缩包解压到任意可写文件夹（支持含空格、中文的路径）。',
    '2. 双击顶层 Start-Orca-Java-Portable.cmd 启动；不要直接覆盖现有 Orca 安装目录或旧免安装包。',
    '3. 需要彻底移除时，退出程序后删除解压目录和独立配置目录即可。',
    '',
    '独立配置与隔离',
    `- 启动脚本固定使用独立配置：%LOCALAPPDATA%\\${portableDataRootName()}\\UserData（通过 --user-data-dir 传入）。`,
    `- 后台宿主/守护进程数据保存在 %LOCALAPPDATA%\\${portableDataRootName()}\\DaemonHost。`,
    '- 不会读取或修改现有 Orca 安装目录、默认用户数据、用户 PATH/JAVA_HOME 或注册表协议/快捷方式。',
    '- 启动脚本清理继承的 ORCA_* 环境变量（仅保留显式的 ORCA_BACKGROUND_LAUNCH），并把本目录 resources\\bin 放到进程 PATH 最前面。',
    '- 已禁用官方自动更新、orca:// 协议注册、全局 CLI/PATH 安装、托管 Agent Hook 安装/刷新及提示注入。',
    '',
    '内置 Java 语义导航与调用层级',
    '- resources\\java-navigation\\jdtls：Eclipse JDT Language Server 1.58.0-202604151538（Windows 配置目录 config_win）。',
    '- resources\\java-navigation\\java21：Azul Zulu Community JRE 21.0.13.1+2（Windows x64），仅用于运行语言服务器。',
    '- 发布模式从包内 resources\\java-navigation 解析 JDT LS 与 Java 21，不依赖本机 JDK、系统 JDT LS、源码目录或开发服务，也不会在线下载语言服务器。',
    '- 项目授权默认关闭：在状态栏点击“Java 语义：未启用 · 配置”，仅为可信本地工程显式启用；停用会立即撤销授权并停止对应 JDT LS 进程。',
    '- 语言服务器使用的 Java 21 与被分析工程的 JDK 分开；当前工程 JDK 沿用现有解析规则（ORCA_JAVA17_HOME / JAVA_HOME 中可找到的 Java 17），未配置时项目按内置 JavaSE-21 运行时导入。需要其他 JDK 时请在启动环境中配置对应 JAVA_HOME/ORCA_JAVA17_HOME（不要修改系统范围配置）。',
    '- Java 导航仅支持本地桌面工程（Windows x64）；Maven/Gradle 工程导入沿用工程自身构建配置（当前以离线方式导入），工程依赖和构建工具仍可能读取本机 Maven/Gradle 缓存或需要工程自身完成依赖准备，这与语言服务器运行时无关。',
    '- 第三方许可证与声明位于 resources\\java-navigation\\licenses（含 THIRD-PARTY-NOTICES.txt、provenance.json 及 JDT LS / Zulu JRE 许可证文件）。',
    '',
    '说明',
    '- 本包为未签名本地构建，Windows SmartScreen 可能提示未知发布者，请核对交付记录中的 SHA-256。',
    '- 仅支持 Windows x64；不包含 NSIS 安装程序，不写入卸载登记项。',
    ''
  ].join('\r\n')
}

function finalizePortableJavaApp(appOutDir, details = {}) {
  const resourcesDir = join(appOutDir, 'resources')
  verifyPackagedJavaNavigationResources(resourcesDir)
  const version = details.version ?? '1.4.321'
  const commit = details.commit ?? 'unknown'
  writeFileSync(join(appOutDir, 'Start-Orca-Java-Portable.cmd'), launcherScript(), 'utf8')
  writeFileSync(join(appOutDir, 'README-中文.txt'), readmeText(version, commit), 'utf8')
  if (existsSync(resolve(__dirname, '../../../../LICENSE'))) {
    cpSync(
      resolve(__dirname, '../../../../LICENSE'),
      join(resourcesDir, RESOURCE_SUBDIR, 'licenses', 'Orca-LICENSE.txt')
    )
  }
}

module.exports = {
  RESOURCE_SUBDIR,
  JDTLS_PIN,
  JAVA21_PIN,
  defaultBuildRoot,
  defaultRuntimePaths,
  prepareJavaNavigationRuntime,
  verifyStagedJavaNavigationRuntime,
  verifyPackagedJavaNavigationResources,
  finalizePortableJavaApp,
  portableDataRootName,
  launcherScript,
  readmeText
}
