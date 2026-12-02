export { default as NotificationManagementView } from './NotificationManagementView';
export { QuickNotificationModal } from './quick-send';
export type { QuickNotificationModalProps } from './quick-send';
export {
  NOTIFICATION_SCOPE_BLUEPRINTS,
  SAMPLE_PREVIEW_CONTEXT,
  resolveNotificationScopeByEvent,
  getKeysForNotificationScope,
  getAllGroupedNotificationKeys,
} from './utils/notificationScopeRegistry';
export {
  mergeNotificationTemplate,
  computeSmsMetrics,
} from './utils/templateMergeAdapter';
