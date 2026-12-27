import type {
  JavaCallHierarchyPrepareState,
  JavaCallHierarchyState
} from './java-call-hierarchy-types'
import type { JavaNavigationStatus } from '../../../../../shared/java-navigation/java-navigation-contract'
import { translate } from '@/i18n/i18n'

export type JavaCallHierarchyFailure = {
  state: JavaCallHierarchyPrepareState
  message: string
  reason?: string
}

export function javaCallHierarchyStatusFailure(
  status: JavaNavigationStatus | undefined,
  error?: string
): JavaCallHierarchyFailure | null {
  if (!status) {
    return error ? { state: 'unavailable', message: error } : null
  }
  if (status.state === 'disabled' || status.authorized === false) {
    if (status.reason === 'untrusted-workspace') {
      return {
        state: 'unavailable',
        message: translate(
          'components.javaCallHierarchy.status.untrusted',
          '当前工程已关闭或不受信任，调用层级不可用。'
        ),
        reason: status.reason
      }
    }
    if (status.state === 'disabled') {
      return {
        state: 'disabled',
        message: translate(
          'components.javaCallHierarchy.status.disabled',
          '此工程未启用 Java 语义导航，请先在状态栏启用后再运行调用层级。'
        ),
        reason: status.reason
      }
    }
    return {
      state: 'unavailable',
      message: translate(
        'components.javaCallHierarchy.status.unavailable',
        'Java 语义导航不可用（{{detail}}）。',
        { detail: status.reason ?? status.state }
      ),
      reason: status.reason
    }
  }
  if (status.state === 'unavailable') {
    return {
      state: 'unavailable',
      message:
        status.reason === 'untrusted-workspace'
          ? translate(
              'components.javaCallHierarchy.status.untrusted',
              '当前工程已关闭或不受信任，调用层级不可用。'
            )
          : translate(
              'components.javaCallHierarchy.status.unavailable',
              'Java 语义导航不可用（{{detail}}）。',
              { detail: status.reason ?? status.state }
            ),
      reason: status.reason
    }
  }
  if (status.state !== 'ready') {
    return {
      state: 'unavailable',
      message:
        status.reason === 'stopped'
          ? translate(
              'components.javaCallHierarchy.status.stopped',
              '工程会话已停止，调用层级不可用。'
            )
          : translate(
              'components.javaCallHierarchy.status.notReady',
              'Java 语义服务尚未就绪（{{detail}}）。',
              {
                detail: `${status.state}${status.reason ? ` / ${status.reason}` : ''}`
              }
            ),
      reason: status.reason
    }
  }
  return error ? { state: 'unavailable', message: error } : null
}

export function javaCallHierarchyNavigationStatusChanged(
  ui: { key: string | null; status: JavaNavigationStatus | null },
  snapshot: JavaCallHierarchyState
): 'unchanged' | 'invalidate' | 'close' {
  if (!snapshot.open || !snapshot.sessionKey) {
    return 'unchanged'
  }
  if (ui.key && ui.key !== snapshot.sessionKey) {
    return 'close'
  }
  if (ui.status && ui.key === snapshot.sessionKey) {
    if (javaCallHierarchyStatusFailure(ui.status)) {
      return 'invalidate'
    }
    if (snapshot.prepareState === 'disabled' || snapshot.prepareState === 'unavailable') {
      return 'close'
    }
  }
  return 'unchanged'
}
