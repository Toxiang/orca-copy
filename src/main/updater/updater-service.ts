import { isJavaPortableBuild } from '../startup/profile-startup/java-portable-build'
import { app, type BrowserWindow } from 'electron'
import type {
  InstallReadiness,
  LinuxPackageInstallInstructions,
  QuitAndInstallAdmission,
  UpdateCheckOptions,
  UpdateStatus
} from '../../shared/updater/update-status-types'
import type {
  RemoteServerUpdateInstallOptions,
  RemoteServerUpdateInstallResult,
  RemoteServerUpdaterSnapshot,
  RemoteServerUpdateSupport
} from '../../shared/remote-runtime/host-catalog/remote-server-update'
import type { ReleaseBuild, ReleaseChannel } from '../../shared/updater/release-channel'
import type { ReleaseBuildListOptions } from './releases/updater-release-build-cache'
import { UpdaterSetup, type UpdaterSetupOptions } from './lifecycle/updater-setup'
import type { UpdateInstallMode } from './lifecycle/updater-state'
import { setDesktopReportUpdateStatus } from '../orca-profiles/cloud-auth/desktop-client-report'
import { registerUpdaterService } from './updater-service-slot'

const portableStatus: UpdateStatus = { state: 'idle' }
const portableSupport: RemoteServerUpdateSupport = {
  installMode: 'interactive',
  automatic: false,
  reason: 'updater-unavailable'
}

function portableSnapshot(runtimeId: string): RemoteServerUpdaterSnapshot {
  return {
    appVersion: app.getVersion(),
    runtimeId,
    support: portableSupport,
    status: portableStatus
  }
}

function unsupportedPortableUpdate(): never {
  throw new Error('Updates are disabled in this portable build.')
}

const portableUpdater = {
  resolveUpdateInstallMode: (isServeMode: boolean): UpdateInstallMode =>
    isServeMode ? 'unsupported-headless-serve' : 'interactive',
  getUpdateStatus: () => portableStatus,
  getRemoteServerUpdateSupport: () => portableSupport,
  getRemoteServerUpdaterSnapshot: portableSnapshot,
  checkForRemoteServerUpdate: portableSnapshot,
  downloadRemoteServerUpdate: portableSnapshot,
  installRemoteServerUpdate: unsupportedPortableUpdate,
  checkForUpdates: () => {},
  checkForUpdatesFromMenu: () => {},
  applyAutomaticUpdatesSetting: () => {},
  downloadUpdate: () => {},
  quitAndInstall: (): QuitAndInstallAdmission => ({
    accepted: false,
    reason: 'unsupported-install'
  }),
  getInstallReadiness: (): InstallReadiness => ({ ok: false, reason: 'unsupported-install' }),
  snoozeRequiredUpdate: () => Promise.resolve(),
  isQuittingForUpdate: () => false,
  isNativeUpdateInstallUnderWay: () => false,
  applyTeamPolicyBeforeQuit: () => {},
  getLinuxPackageInstallInstructions: unsupportedPortableUpdate,
  showLinuxPackage: () => Promise.resolve(),
  listAvailableReleaseBuilds: () => Promise.resolve([]),
  dismissNudge: () => {},
  dismissAvailableUpdate: () => {},
  setupAutoUpdater: () => {}
}

const updater = isJavaPortableBuild() ? portableUpdater : new UpdaterSetup()
setDesktopReportUpdateStatus(() => updater.getUpdateStatus())
registerUpdaterService({
  getUpdateStatus: () => updater.getUpdateStatus(),
  isQuittingForUpdate: () => updater.isQuittingForUpdate(),
  isNativeUpdateInstallUnderWay: () => updater.isNativeUpdateInstallUnderWay(),
  applyTeamPolicyBeforeQuit: () => updater.applyTeamPolicyBeforeQuit(),
  applyAutomaticUpdatesSetting: () => updater.applyAutomaticUpdatesSetting()
})

export function resolveUpdateInstallMode(isServeMode: boolean): UpdateInstallMode {
  return updater.resolveUpdateInstallMode(isServeMode)
}

export function getUpdateStatus(): UpdateStatus {
  return updater.getUpdateStatus()
}

export function getRemoteServerUpdateSupport(): RemoteServerUpdateSupport {
  return updater.getRemoteServerUpdateSupport()
}

export function getRemoteServerUpdaterSnapshot(runtimeId: string): RemoteServerUpdaterSnapshot {
  return updater.getRemoteServerUpdaterSnapshot(runtimeId)
}

export function checkForRemoteServerUpdate(
  runtimeId: string,
  options?: UpdateCheckOptions
): RemoteServerUpdaterSnapshot {
  return updater.checkForRemoteServerUpdate(runtimeId, options)
}

export function downloadRemoteServerUpdate(runtimeId: string): RemoteServerUpdaterSnapshot {
  return updater.downloadRemoteServerUpdate(runtimeId)
}

export function installRemoteServerUpdate(
  runtimeId: string,
  options?: RemoteServerUpdateInstallOptions
): RemoteServerUpdateInstallResult {
  return updater.installRemoteServerUpdate(runtimeId, options)
}

export function checkForUpdates(): void {
  updater.checkForUpdates()
}

export function checkForUpdatesFromMenu(options?: UpdateCheckOptions): void {
  updater.checkForUpdatesFromMenu(options)
}

export function applyAutomaticUpdatesSetting(): void {
  updater.applyAutomaticUpdatesSetting()
}

export function downloadUpdate(): void {
  updater.downloadUpdate()
}

export function quitAndInstall(): QuitAndInstallAdmission {
  return updater.quitAndInstall('manual')
}

export function getInstallReadiness(expectedVersion?: string): InstallReadiness {
  return updater.getInstallReadiness(expectedVersion)
}

export function snoozeRequiredUpdate(): Promise<void> {
  return updater.snoozeRequiredUpdate()
}

export function isQuittingForUpdate(): boolean {
  return updater.isQuittingForUpdate()
}

export function isNativeUpdateInstallUnderWay(): boolean {
  return updater.isNativeUpdateInstallUnderWay()
}

export function applyTeamPolicyBeforeQuit(): void {
  updater.applyTeamPolicyBeforeQuit()
}

export async function getLinuxPackageInstallInstructions(): Promise<LinuxPackageInstallInstructions> {
  return updater.getLinuxPackageInstallInstructions()
}

export async function showLinuxPackage(): Promise<void> {
  return updater.showLinuxPackage()
}

export async function listAvailableReleaseBuilds(
  channel: ReleaseChannel,
  options?: ReleaseBuildListOptions
): Promise<ReleaseBuild[]> {
  return updater.listAvailableReleaseBuilds(channel, options)
}

export function dismissNudge(): void {
  updater.dismissNudge()
}

export function dismissAvailableUpdate(): void {
  updater.dismissAvailableUpdate()
}

export function setupAutoUpdater(
  mainWindow: BrowserWindow | null,
  opts?: UpdaterSetupOptions
): void {
  updater.setupAutoUpdater(mainWindow, opts)
}
