import './locales';

export { default as NotificationBellDropdown } from './components/NotificationBellDropdown';
export { default as NotificationCenterDrawer } from './drawers/NotificationCenterDrawer';
export type { NotificationCenterDrawerProps } from './drawers/NotificationCenterDrawer';
export { default as NotificationDetailDrawer } from './drawers/NotificationDetailDrawer';
export type { NotificationDetailDrawerProps } from './drawers/NotificationDetailDrawer';

export { QuickNotificationModal } from './admin/quick-send';
export type { QuickNotificationModalProps } from './admin/quick-send';

export { useUnreadNotifications } from './hooks/useUnreadNotifications';

export * from './services/notificationApi';
export * from './services/notificationSoundService';
export * from './utils/notificationUiUtils';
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

export * from './types';
