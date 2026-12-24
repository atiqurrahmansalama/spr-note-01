const en = {
  title: 'Notification Timing & Policies',
  subtitle:
    'Control how long notifications wait after an event trigger, quiet hours, duplicate protection, and automatic retry behavior.',
  saving: 'Saving...',
  saved: 'Saved',
  resetDefaults: 'Reset Defaults',
  resetToast: 'Default notification policies restored',
  minutesUnit: 'min',
  retriesUnit: 'tries',

  delaySectionTitle: 'Trigger Dispatch Delay',
  delaySectionDesc:
    'Set a grace window after an automated trigger fires before dispatching notifications. Helps avoid premature alerts while teachers or admins finish editing.',
  delayInputLabel: 'Dispatch Delay After Trigger',
  delayInputPlaceholder: '0',
  presetInstant: 'Instant',
  presetMinutes: '{{count}}m',
  delayStatusInstant: 'Notifications dispatch immediately when a trigger fires.',
  delayStatusDelayed:
    'Notifications wait {{count}} minute(s) after a trigger fires before dispatching.',

  quietHoursTitle: 'Quiet Hours & Delivery Window',
  quietHoursDesc:
    'Pause non-urgent outbound alerts during late-night or rest periods to respect families and staff.',
  quietHoursToggleTitle: 'Enable Quiet Hours (Do Not Disturb)',
  quietHoursToggleDesc:
    'Hold outbound SMS, WhatsApp, and email alerts until the quiet window ends.',
  quietStartLabel: 'Start Time',
  quietEndLabel: 'End Time',

  reliabilityTitle: 'Duplicate Protection & Retry Rules',
  reliabilityDesc:
    'Prevent repeated alerts for the same event and control recovery attempts for failed gateway deliveries.',
  duplicateWindowLabel: 'Duplicate Suppression Window',
  duplicateWindowPlaceholder: '5',
  maxRetriesLabel: 'Max Retry Attempts',
  maxRetriesPlaceholder: '2',
  autoRetryTitle: 'Auto-Retry Failed Dispatches',
  autoRetryDesc:
    'Automatically re-attempt failed SMS, WhatsApp, or email sends up to the configured limit.',
  digestTitle: 'Digest Mode for Low-Priority Alerts',
  digestDesc:
    'Bundle informational notifications instead of firing separate alerts for each event.',

  localPolicyNote:
    'These policies are stored locally per campus. Server-side delayed dispatch queueing requires connecting these values to the backend scheduled notification worker.',
};

export default en;
