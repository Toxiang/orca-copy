import { existsSync } from 'node:fs'
import path from 'node:path'
import type {
  JavaCallHierarchyPrepareRequest,
  JavaNavigationQueryRequest,
  JavaNavigationStatus
} from '../../shared/java-navigation/java-navigation-contract'
import type { JavaNavigationAuthorizationStore } from './java-navigation-authorization-store'
import type {
  ParsedJavaCallHierarchyPrepare,
  ParsedJavaNavigationQuery,
  ParsedSession
} from './java-navigation-request'
import {
  canonicalizeExistingDirectory,
  canonicalizeExistingFile,
  isStrictlyInsideCanonicalRoot,
  isTrustedLocalWorkspace,
  type JavaNavigationWorkspaceCatalog
} from './java-navigation-workspace'

export type JavaNavigationAccessDeps = {
  authorizations: JavaNavigationAuthorizationStore
  workspaces: JavaNavigationWorkspaceCatalog
}

export type JavaNavigationAccess =
  | {
      usable: true
      parsed: ParsedSession
      canonicalRoot: string
      authorized: true
    }
  | {
      usable: false
      parsed: ParsedSession
      canonicalRoot?: string
      authorized: boolean
      status: JavaNavigationStatus
    }

export type JavaNavigationAccessDenied = JavaNavigationAccess & { usable: false }

export function withAuthorization(
  status: JavaNavigationStatus,
  authorized: boolean
): JavaNavigationStatus {
  return { ...status, authorized }
}

function deny(
  parsed: ParsedSession,
  status: JavaNavigationStatus,
  canonicalRoot?: string,
  authorized = false
): JavaNavigationAccessDenied {
  return {
    usable: false,
    parsed,
    ...(canonicalRoot ? { canonicalRoot } : {}),
    authorized,
    status: withAuthorization(status, authorized)
  }
}

export function resolveCanonicalDirectory(
  parsed: ParsedSession,
  deps: Pick<JavaNavigationAccessDeps, 'workspaces'>,
  options: { requireTrustedWorkspace: boolean }
): { canonicalRoot: string } | { access: JavaNavigationAccessDenied } {
  if (!parsed.hostSupported) {
    return {
      access: deny(parsed, {
        state: 'unavailable',
        reason: 'unsupported-host',
        projectRoot: parsed.normalizedRoot
      })
    }
  }
  if (!existsSync(parsed.normalizedRoot)) {
    return {
      access: deny(parsed, {
        state: 'unavailable',
        reason: 'invalid-project-root',
        projectRoot: parsed.normalizedRoot
      })
    }
  }
  const canonicalRoot = canonicalizeExistingDirectory(parsed.normalizedRoot)
  if (!canonicalRoot) {
    return {
      access: deny(parsed, {
        state: 'unavailable',
        reason: 'invalid-project-root',
        projectRoot: parsed.normalizedRoot
      })
    }
  }
  if (
    options.requireTrustedWorkspace &&
    !isTrustedLocalWorkspace(deps.workspaces, parsed.worktreeId, canonicalRoot)
  ) {
    return {
      access: deny(
        parsed,
        {
          state: 'unavailable',
          reason: 'untrusted-workspace',
          projectRoot: canonicalRoot
        },
        canonicalRoot
      )
    }
  }
  return { canonicalRoot }
}

export function resolveJavaNavigationAccess(
  parsed: ParsedSession,
  deps: JavaNavigationAccessDeps
): JavaNavigationAccess {
  const resolved = resolveCanonicalDirectory(parsed, deps, { requireTrustedWorkspace: true })
  if ('access' in resolved) {
    return resolved.access
  }
  const { canonicalRoot } = resolved
  if (!deps.authorizations.isAuthorized(canonicalRoot)) {
    return {
      usable: false,
      parsed,
      canonicalRoot,
      authorized: false,
      status: {
        state: 'disabled',
        reason: 'not-authorized',
        projectRoot: canonicalRoot,
        authorized: false
      }
    }
  }
  return { usable: true, parsed, canonicalRoot, authorized: true }
}

export function buildAuthorizedQuery(
  draft: ParsedJavaNavigationQuery,
  access: Extract<JavaNavigationAccess, { usable: true }>
): { request: JavaNavigationQueryRequest } | { status: JavaNavigationStatus } {
  const canonicalFile = canonicalizeExistingFile(draft.filePath) ?? path.resolve(draft.filePath)
  if (!isStrictlyInsideCanonicalRoot(access.canonicalRoot, canonicalFile)) {
    return {
      status: {
        state: 'unavailable',
        reason: 'file-outside-root',
        projectRoot: access.canonicalRoot,
        authorized: true
      }
    }
  }
  return {
    request: {
      worktreeId: access.parsed.worktreeId,
      projectRoot: access.canonicalRoot,
      executionHostId: 'local',
      runtimeEnvironmentId: null,
      requestId: draft.requestId,
      filePath: canonicalFile,
      relativePath: draft.relativePath,
      languageId: draft.languageId,
      documentText: draft.documentText,
      documentVersion: draft.documentVersion,
      position: draft.position,
      kind: draft.kind,
      includeDeclaration: draft.includeDeclaration
    }
  }
}

export function buildAuthorizedCallHierarchyPrepare(
  draft: ParsedJavaCallHierarchyPrepare,
  access: Extract<JavaNavigationAccess, { usable: true }>
): { request: JavaCallHierarchyPrepareRequest } | { status: JavaNavigationStatus } {
  const canonicalFile = canonicalizeExistingFile(draft.filePath) ?? path.resolve(draft.filePath)
  if (!isStrictlyInsideCanonicalRoot(access.canonicalRoot, canonicalFile)) {
    return {
      status: {
        state: 'unavailable',
        reason: 'file-outside-root',
        projectRoot: access.canonicalRoot,
        authorized: true
      }
    }
  }
  return {
    request: {
      worktreeId: access.parsed.worktreeId,
      projectRoot: access.canonicalRoot,
      executionHostId: 'local',
      runtimeEnvironmentId: null,
      requestId: draft.requestId,
      filePath: canonicalFile,
      relativePath: draft.relativePath,
      languageId: draft.languageId,
      documentText: draft.documentText,
      documentVersion: draft.documentVersion,
      position: draft.position
    }
  }
}
