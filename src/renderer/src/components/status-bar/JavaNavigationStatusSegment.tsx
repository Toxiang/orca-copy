import { useState } from 'react'
import { Braces } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { setJavaNavigationAuthorizationForUi } from '@/lib/editor/navigation/java-navigation-activation'
import {
  javaNavigationKindLabel,
  javaNavigationStateLabel,
  useJavaNavigationUiState
} from '@/lib/editor/navigation/java-navigation-status'

export function JavaNavigationStatusSegment(): React.JSX.Element | null {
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
      querySummary = ` · 语义${kind} ${ui.query.count}`
    } else if (ui.query.source === 'syntax') {
      querySummary = ` · 语法回退${kind} ${ui.query.count}`
    } else {
      querySummary = ` · ${kind}不可用`
    }
  }
  let blockedReason: string | null = null
  if (!ui.worktreeId) {
    blockedReason = '当前编辑器未关联本地工作区。'
  } else if (status.reason === 'untrusted-workspace') {
    blockedReason = '当前工程不在 Orca 的本地工作区列表中，无法启用 Java 语义导航。'
  } else if (status.reason === 'unsupported-host') {
    blockedReason = 'Java 语义导航仅支持本地工作区，远程主机暂未支持。'
  } else if (status.reason === 'invalid-project-root') {
    blockedReason = '工程目录不存在或无法访问。'
  }
  const canToggle = Boolean(
    ui.worktreeId && ui.key && status.projectRoot && (authorized || !blockedReason)
  )
  const triggerText =
    status.state === 'disabled' && !authorized
      ? `Java 语义：${stateLabel} · 配置`
      : `Java 语义：${stateLabel}${querySummary}`

  const handleToggle = async (): Promise<void> => {
    if (!ui.key || !ui.worktreeId || !status.projectRoot || busy) {
      return
    }
    setBusy(true)
    try {
      const next = await setJavaNavigationAuthorizationForUi({
        key: ui.key,
        worktreeId: ui.worktreeId,
        projectRoot: status.projectRoot,
        enabled: !authorized
      })
      toast(
        next.authorized
          ? '已为此工程启用 Java 语义导航；仅对当前本地工程生效。'
          : '已停用此工程的 Java 语义导航，已停止服务并回退到语法搜索。',
        { id: 'java-navigation-authorization', duration: 3200 }
      )
    } catch (error) {
      toast.error(
        `Java 语义导航授权操作失败：${error instanceof Error ? error.message : 'unknown'}`,
        { id: 'java-navigation-authorization' }
      )
    } finally {
      setBusy(false)
    }
  }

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
          aria-label={`Java 语义导航：${stateLabel}，${authorized ? '此工程已授权' : '默认关闭，点击配置'}`}
          title="Java 语义导航设置"
          className="min-w-0 px-1 py-0.5 text-[11px] font-medium text-muted-foreground"
        >
          <Braces className="size-3 shrink-0" />
          <span className="max-w-64 truncate">{triggerText}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={6} className="w-96 p-4">
        <div className="flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">Java 语义导航</span>
            <span className="text-muted-foreground">
              {authorized ? '此工程已授权' : '默认关闭'}
            </span>
          </div>
          <div className="flex flex-col gap-0.5 text-muted-foreground">
            <span>{`当前状态：${stateLabel}${status.authorized === false ? '（未授权）' : ''}`}</span>
            {status.reason ? <span>{`原因：${status.reason}`}</span> : null}
            {status.serviceVersion ? <span>{`JDT LS ${status.serviceVersion}`}</span> : null}
            {status.javaVersion ? <span>{`服务 JDK ${status.javaVersion}`}</span> : null}
            {status.detail ? <span className="break-words">{status.detail}</span> : null}
          </div>
          <p className="leading-relaxed text-muted-foreground">
            启用后，Orca 会为此本地工程启动 Eclipse JDT LS，并可能导入或执行工程构建配置（Maven /
            Gradle、编译与索引）。授权只保存在当前 Orca 配置（profile）中，不写入项目文件；
            停用会立即停止该工程的服务，并回退到语法搜索。
          </p>
          {status.projectRoot ? (
            <div className="break-all rounded-md bg-muted px-2 py-1 text-muted-foreground">
              {`工程：${status.projectRoot}`}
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
              onClick={() => void handleToggle()}
            >
              {busy ? '处理中…' : authorized ? '停用此工程的 Java 语义' : '为此工程启用 Java 语义'}
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}
