import { useState } from 'react'
import { Braces } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { setJavaNavigationAuthorizationForUi } from '@/lib/editor/navigation/java-navigation-activation'
import {
  javaNavigationKindLabel,
  javaNavigationStateLabel,
  useJavaNavigationUiState
} from '@/lib/editor/navigation/java-navigation-status'

type ToggleAuthorizationArgs = {
  key: string
  worktreeId: string
  projectRoot: string
  enabled: boolean
  setBusy: (busy: boolean) => void
}

async function toggleJavaNavigationAuthorization({
  key,
  worktreeId,
  projectRoot,
  enabled,
  setBusy
}: ToggleAuthorizationArgs): Promise<void> {
  setBusy(true)
  try {
    const next = await setJavaNavigationAuthorizationForUi({
      key,
      worktreeId,
      projectRoot,
      enabled
    })
    toast(
      next.authorized
        ? translate(
            'components.javaNavigation.enabledToast',
            '已为此工程启用 Java 语义导航；仅对当前本地工程生效。'
          )
        : translate(
            'components.javaNavigation.disabledToast',
            '已停用此工程的 Java 语义导航，已停止服务并回退到语法搜索。'
          ),
      { id: 'java-navigation-authorization', duration: 3200 }
    )
  } catch (error) {
    toast.error(
      translate('components.javaNavigation.toggleFailed', 'Java 语义导航授权操作失败：{{detail}}', {
        detail:
          error instanceof Error
            ? error.message
            : translate('components.javaNavigation.unknownError', 'unknown')
      }),
      { id: 'java-navigation-authorization' }
    )
  } finally {
    setBusy(false)
  }
}

export function JavaNavigationStatusSegment(): React.JSX.Element | null {
  const t = useTranslate()
  const ui = useJavaNavigationUiState()
  const [busy, setBusy] = useState(false)
  if (!ui.status) {
    return null
  }
  const status = ui.status
  const authorized = status.authorized === true
  const stateLabel = javaNavigationStateLabel(status.state)
  let querySummary = ''
  if (ui.query) {
    const kind = javaNavigationKindLabel(ui.query.kind)
    if (ui.query.source === 'semantic') {
      querySummary = t(
        'components.javaNavigation.querySummary.semantic',
        ' · 语义{{kind}} {{count}}',
        {
          kind,
          count: ui.query.count
        }
      )
    } else if (ui.query.source === 'syntax') {
      querySummary = t(
        'components.javaNavigation.querySummary.syntax',
        ' · 语法回退{{kind}} {{count}}',
        { kind, count: ui.query.count }
      )
    } else {
      querySummary = t('components.javaNavigation.querySummary.unavailable', ' · {{kind}}不可用', {
        kind
      })
    }
  }
  let blockedReason: string | null = null
  if (!ui.worktreeId) {
    blockedReason = t(
      'components.javaNavigation.blocked.noWorkspace',
      '当前编辑器未关联本地工作区。'
    )
  } else if (status.reason === 'untrusted-workspace') {
    blockedReason = t(
      'components.javaNavigation.blocked.untrustedWorkspace',
      '当前工程不在 Orca 的本地工作区列表中，无法启用 Java 语义导航。'
    )
  } else if (status.reason === 'unsupported-host') {
    blockedReason = t(
      'components.javaNavigation.blocked.unsupportedHost',
      'Java 语义导航仅支持本地工作区，远程主机暂未支持。'
    )
  } else if (status.reason === 'invalid-project-root') {
    blockedReason = t('components.javaNavigation.blocked.invalidRoot', '工程目录不存在或无法访问。')
  }
  const canToggle = Boolean(
    ui.worktreeId && ui.key && status.projectRoot && (authorized || !blockedReason)
  )
  const triggerText =
    status.state === 'disabled' && !authorized
      ? t('components.javaNavigation.trigger.disabled', 'Java 语义：{{state}} · 配置', {
          state: stateLabel
        })
      : t('components.javaNavigation.trigger.active', 'Java 语义：{{state}}{{summary}}', {
          state: stateLabel,
          summary: querySummary
        })
  const authorizationLabel = authorized
    ? t('components.javaNavigation.authorized', '此工程已授权')
    : t('components.javaNavigation.defaultClosed', '默认关闭')
  const ariaAuthorization = authorized
    ? t('components.javaNavigation.authorized', '此工程已授权')
    : t('components.javaNavigation.configureHint', '默认关闭，点击配置')
  const statusLabel =
    status.authorized === false
      ? t('components.javaNavigation.currentStatusUnauthorized', '当前状态：{{state}}（未授权）', {
          state: stateLabel
        })
      : t('components.javaNavigation.currentStatus', '当前状态：{{state}}', { state: stateLabel })

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost-muted"
          size="xs-compact"
          data-testid="java-navigation-status"
          data-java-state={status.state}
          data-java-authorized={String(authorized)}
          data-query-source={ui.query?.source ?? ''}
          aria-label={t(
            'components.javaNavigation.ariaLabel',
            'Java 语义导航：{{state}}，{{authorization}}',
            { state: stateLabel, authorization: ariaAuthorization }
          )}
          title={t('components.javaNavigation.settingsTitle', 'Java 语义导航设置')}
          className="min-w-0"
        >
          <Braces className="size-3 shrink-0" />
          <span className="max-w-64 truncate">{triggerText}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={6} className="w-96">
        <div className="flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">
              {t('components.javaNavigation.title', 'Java 语义导航')}
            </span>
            <span className="text-muted-foreground">{authorizationLabel}</span>
          </div>
          <div className="flex flex-col gap-0.5 text-muted-foreground">
            <span>{statusLabel}</span>
            {status.reason ? (
              <span>
                {t('components.javaNavigation.reason', '原因：{{reason}}', {
                  reason: status.reason
                })}
              </span>
            ) : null}
            {status.serviceVersion ? (
              <span>
                {t('components.javaNavigation.jdtlsVersion', 'JDT LS {{version}}', {
                  version: status.serviceVersion
                })}
              </span>
            ) : null}
            {status.javaVersion ? (
              <span>
                {t('components.javaNavigation.serviceJdk', '服务 JDK {{version}}', {
                  version: status.javaVersion
                })}
              </span>
            ) : null}
            {status.detail ? <span className="break-words">{status.detail}</span> : null}
          </div>
          <p className="leading-relaxed text-muted-foreground">
            {t(
              'components.javaNavigation.description',
              '启用后，Orca 会为此本地工程启动 Eclipse JDT LS，并可能导入或执行工程构建配置（Maven / Gradle、编译与索引）。授权只保存在当前 Orca 配置（profile）中，不写入项目文件； 停用会立即停止该工程的服务，并回退到语法搜索。'
            )}
          </p>
          {status.projectRoot ? (
            <div className="break-all rounded-md bg-muted px-2 py-1 text-muted-foreground">
              {t('components.javaNavigation.projectRoot', '工程：{{root}}', {
                root: status.projectRoot
              })}
            </div>
          ) : null}
          {blockedReason ? (
            <div className="text-muted-foreground">{blockedReason}</div>
          ) : canToggle ? (
            <Button
              type="button"
              size="xs"
              variant={authorized ? 'outline' : 'default'}
              data-testid="java-navigation-authorization-toggle"
              disabled={busy}
              onClick={() => {
                if (!ui.key || !ui.worktreeId || !status.projectRoot || busy) {
                  return
                }
                void toggleJavaNavigationAuthorization({
                  key: ui.key,
                  worktreeId: ui.worktreeId,
                  projectRoot: status.projectRoot,
                  enabled: !authorized,
                  setBusy
                })
              }}
            >
              {busy
                ? t('components.javaNavigation.processing', '处理中…')
                : authorized
                  ? t('components.javaNavigation.disableAction', '停用此工程的 Java 语义')
                  : t('components.javaNavigation.enableAction', '为此工程启用 Java 语义')}
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}
