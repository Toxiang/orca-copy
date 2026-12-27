import { ipcRenderer } from 'electron'
import {
  JAVA_NAVIGATION_CHANNELS,
  type JavaCallHierarchyExpandRequest,
  type JavaCallHierarchyExpandResult,
  type JavaCallHierarchyPrepareRequest,
  type JavaCallHierarchyPrepareResult,
  type JavaNavigationAuthorizationRequest,
  type JavaNavigationCancelRequest,
  type JavaNavigationQueryRequest,
  type JavaNavigationQueryResult,
  type JavaNavigationSessionArgs,
  type JavaNavigationStatus
} from '../../../shared/java-navigation/java-navigation-contract'
import type { PreloadApi } from '../../api-types'

export const javaNavigationApi = {
  ensure: (args: JavaNavigationSessionArgs): Promise<JavaNavigationStatus> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.ensure, args),
  status: (args: JavaNavigationSessionArgs): Promise<JavaNavigationStatus> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.status, args),
  query: (args: JavaNavigationQueryRequest): Promise<JavaNavigationQueryResult> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.query, args),
  cancel: (args: JavaNavigationCancelRequest): Promise<void> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.cancel, args),
  stop: (args: JavaNavigationSessionArgs): Promise<JavaNavigationStatus> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.stop, args),
  setAuthorization: (args: JavaNavigationAuthorizationRequest): Promise<JavaNavigationStatus> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.setAuthorization, args),
  prepareCallHierarchy: (
    args: JavaCallHierarchyPrepareRequest
  ): Promise<JavaCallHierarchyPrepareResult> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.prepareCallHierarchy, args),
  expandCallHierarchy: (
    args: JavaCallHierarchyExpandRequest
  ): Promise<JavaCallHierarchyExpandResult> =>
    ipcRenderer.invoke(JAVA_NAVIGATION_CHANNELS.expandCallHierarchy, args)
} satisfies PreloadApi['javaNavigation']
