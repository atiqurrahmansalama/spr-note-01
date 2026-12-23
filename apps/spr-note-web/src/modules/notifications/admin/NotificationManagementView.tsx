import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageHeader from '@/components/ui/PageHeader';
import TabSwitcher from '@/components/ui/TabSwitcher';
import CustomButton from '@/components/ui/CustomButton';
import { PageContainer } from '@/components/layout';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import {
  RadioTowerIcon,
  SignalIcon,
  MailIcon,
  SparklesIcon,
  TemplateIcon,
  MessageSquareIcon,
  PlusIcon,
} from '@/components/ui/Icons';
import { useAuth } from '@/context/AuthContext';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { isUserSuperAdmin } from '@/utils/roleUtils';
import { EmailTemplatesPreviewPanel } from '@/modules/settings/institution-settings/EmailTemplatesPreviewPanel';
import { useNotificationsAdminTranslation } from '../locales';
import {
  GatewaysTab,
  GatewayConfigDrawer,
  GatewayPingModal,
} from './gateways';
import {
  TriggerRulesTab,
} from './triggers';
import {
  TemplateStudioTab,
  TemplateEditorDrawer,
} from './templates';
import {
  DeliveryLogsTab,
  LogDetailDrawer,
} from './logs';
import {
  getGateways,
  deleteGateway,
  getTemplates,
  deleteTemplate,
  sendTemplateQuickTestToSelf,
  getDeliveryLogs,
  getDeliveryLogAnalytics,
  retryDeliveryLog,
} from '../services/notificationApi';
import type {
  NotificationGateway,
  NotificationTemplate,
  NotificationDispatchLog,
  DeliveryLogAnalytics,
  DeliveryLogFilterParams,
} from '../types';

interface DeletingItem {
  id: string;
  name: string;
  type: 'GATEWAY' | 'TEMPLATE';
}

/**
 * NotificationManagementView â€” Master Console Orchestrator
 * ========================================================
 * High-performance enterprise hub for multi-channel messaging, DocLab smart templates,
 * automated trigger rules, broadcast desk, quick notifications, and delivery audit logs.
 */
export default function NotificationManagementView() {
  const { user } = useAuth();
  const { isMultiTenantAdmin } = useTenant();
  const isSuperAdmin = isUserSuperAdmin(user, isMultiTenantAdmin);
  const { showToast } = useToast();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { t, language } = useNotificationsAdminTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabs = useMemo(
    () => [
      { id: 'gateways', label: t('hub.tabs.pushSmsGateways', 'Push & SMS Gateways'), icon: SignalIcon },
      ...(isSuperAdmin
        ? [{ id: 'email-mailer', label: t('hub.tabs.emailMailer', 'Email Templates & Mailer'), icon: MailIcon }]
        : []),
      { id: 'triggers', label: t('hub.tabs.triggers', 'Trigger Rules'), icon: SparklesIcon },
      { id: 'templates', label: t('hub.tabs.templates', 'Template Studio'), icon: TemplateIcon },
      { id: 'logs', label: t('hub.tabs.logs', 'Delivery Logs'), icon: MessageSquareIcon },
    ],
    [isSuperAdmin, t]
  );

  const rawTab = searchParams.get('tab') || 'gateways';
  const activeTab = tabs.some((tab) => tab.id === rawTab) ? rawTab : 'gateways';

  const setActiveTab = (tabId: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', tabId);
        return next;
      },
      { replace: true }
    );
  };

  // â”€â”€â”€ Data States â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [gateways, setGateways] = useState<NotificationGateway[]>([]);
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [logs, setLogs] = useState<NotificationDispatchLog[]>([]);
  const [logAnalytics, setLogAnalytics] = useState<DeliveryLogAnalytics>({
    total_dispatched: 0,
    delivered: 0,
    failed: 0,
    simulated: 0,
    queued: 0,
    channel_counts: {},
  });
  const [logFilters, setLogFilters] = useState<DeliveryLogFilterParams>({});
  const [loading, setLoading] = useState<boolean>(true);

  // Modals & self-test state
  const [pingingGateway, setPingingGateway] = useState<NotificationGateway | null>(null);
  const [deletingItem, setDeletingItem] = useState<DeletingItem | null>(null);
  const [testingTemplateId, setTestingTemplateId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const handleQuickTestToSelf = useCallback(
    async (tpl: NotificationTemplate) => {
      if (!tpl?.id || testingTemplateId) return;
      setTestingTemplateId(tpl.id);
      try {
        const res = await sendTemplateQuickTestToSelf(tpl.id, undefined, language);
        window.dispatchEvent(new CustomEvent('spr_notification_refresh'));
        const chList = Array.isArray(res?.channels) ? res.channels.join(', ') : 'IN_APP';
        showToast(
          t(
            'templates.quickTestSuccess',
            'Test notification sent to you ({{channels}}). Check your bell icon.',
            { channels: chList }
          ),
          'success'
        );
      } catch (err: any) {
        showToast(
          err?.message || t('templates.quickTestFailed', 'Failed to send test notification to you'),
          'error'
        );
      } finally {
        setTestingTemplateId(null);
      }
    },
    [testingTemplateId, showToast, t, language]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'gateways') {
        const gwData = await getGateways();
        setGateways(gwData);
      } else if (activeTab === 'templates') {
        const tplData = await getTemplates();
        setTemplates(tplData);
      } else if (activeTab === 'logs') {
        const [logsData, analytics] = await Promise.all([
          getDeliveryLogs(logFilters),
          getDeliveryLogAnalytics(),
        ]);
        setLogs(logsData);
        setLogAnalytics(analytics);
      }
    } catch {
      showToast(t('hub.toasts.loadFailed', 'Failed to load notification records'), 'error');
    } finally {
      setLoading(false);
    }
  }, [activeTab, logFilters, showToast, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // â”€â”€â”€ Drawer Handlers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleOpenGatewayDrawer = (gwObj: NotificationGateway | null = null) => {
    openDrawer('gateway_config', {
      mode: gwObj ? 'edit' : 'add',
      id: gwObj?.id || '',
    });
  };

  const handleOpenTemplateDrawer = (tplObj: NotificationTemplate | null = null) => {
    openDrawer('template_editor', {
      mode: tplObj ? 'edit' : 'add',
      id: tplObj?.id || '',
    });
  };

  const handleOpenLogDetails = (logObj: NotificationDispatchLog) => {
    openDrawer('log_detail', {
      id: logObj.id,
    });
  };

  // â”€â”€â”€ Drawer Registrations â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useDrawerRegistration('gateway_config', (params: URLSearchParams) => {
    const mode = params.get('mode') || 'add';
    const gwId = params.get('id');
    const found = gwId ? gateways.find((g) => String(g.id) === String(gwId)) : null;

    return {
      title:
        mode === 'add'
          ? t('hub.drawers.addGateway', 'Configure Gateway Provider')
          : `${t('hub.drawers.editGateway', 'Edit Gateway')}: ${
              found?.provider_name.replace(/_/g, ' ') || ''
            }`,
      category: t('hub.drawers.category', 'Notification Ecosystem'),
      size: 'md',
      content: (
        <GatewayConfigDrawer
          key={`gw_config_${mode}_${gwId || 'new'}`}
          gateway={found}
          onSaveSuccess={() => {
            closeDrawer();
            loadData();
          }}
          onCancel={closeDrawer}
        />
      ),
    };
  });

  useDrawerRegistration('template_editor', (params: URLSearchParams) => {
    const mode = params.get('mode') || 'add';
    const tplId = params.get('id');
    const found = tplId ? templates.find((tItem) => String(tItem.id) === String(tplId)) : null;

    return {
      title:
        mode === 'add'
          ? t('hub.drawers.createTemplate', 'Create Smart Message Template')
          : `${t('hub.drawers.editTemplate', 'Edit Template')}: ${found?.name || ''}`,
      category: t('hub.drawers.category', 'Notification Ecosystem'),
      size: 'lg',
      content: (
        <TemplateEditorDrawer
          key={`tpl_editor_${mode}_${tplId || 'new'}`}
          template={found}
          isSuperAdmin={isSuperAdmin}
          onSaveSuccess={() => {
            closeDrawer();
            loadData();
          }}
          onCancel={closeDrawer}
        />
      ),
    };
  });

  useDrawerRegistration('log_detail', (params: URLSearchParams) => {
    const logId = params.get('id');
    const found = logId ? logs.find((l) => String(l.id) === String(logId)) : null;

    return {
      title: `${t('hub.drawers.logDetail', 'Dispatch Audit Log')}: ${found?.channel || ''}`,
      category: t('hub.drawers.category', 'Notification Ecosystem'),
      size: 'md',
      content: (
        <LogDetailDrawer
          key={`log_detail_${logId || 'new'}`}
          log={found}
          onRetry={async (logItem) => {
            try {
              const res = await retryDeliveryLog(logItem.id);
              showToast(res.message || t('hub.toasts.retrySuccess', 'Retry dispatched'), 'success');
              closeDrawer();
              loadData();
            } catch (err: any) {
              showToast(err.message || t('hub.toasts.retryFailed', 'Retry failed'), 'error');
            }
          }}
          onClose={closeDrawer}
        />
      ),
    };
  });

  // â”€â”€â”€ Delete Handlers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setIsDeleting(true);
    try {
      if (deletingItem.type === 'GATEWAY') {
        await deleteGateway(deletingItem.id);
        showToast(
          t('hub.toasts.gatewayRemoved', 'Gateway {{name}} removed', { name: deletingItem.name }),
          'success'
        );
      } else if (deletingItem.type === 'TEMPLATE') {
        await deleteTemplate(deletingItem.id);
        showToast(
          t('hub.toasts.templateRemoved', 'Template {{name}} removed', { name: deletingItem.name }),
          'success'
        );
      }
      setDeletingItem(null);
      loadData();
    } catch {
      showToast(t('hub.toasts.deleteFailed', 'Failed to delete record'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <PageContainer>
      {/* â”€â”€â”€ 1. Header Overview â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="print:hidden">
        <PageHeader
          icon={RadioTowerIcon}
          title={t('hub.consoleTitle', 'Messaging Console')}
          subtitle={t(
            'hub.subtitle',
            'Enterprise console for multi-channel gateways, DocLab-powered smart templates, automated trigger rules, broadcasts, and delivery audit logs.'
          )}
        />
      </div>

      {/* â”€â”€â”€ 2. Top Tab Switcher with Quick Action â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="print:hidden">
        <TabSwitcher
          tabs={tabs}
          activeTab={activeTab}
          onChange={setActiveTab}
          rightContent={
            activeTab === 'gateways' ? (
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={PlusIcon}
                onClick={() => handleOpenGatewayDrawer(null)}
              >
                <span className="hidden sm:inline">{t('hub.actions.addGateway', 'Add Gateway')}</span>
              </CustomButton>
            ) : activeTab === 'templates' ? (
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={PlusIcon}
                onClick={() => handleOpenTemplateDrawer(null)}
              >
                <span className="hidden sm:inline">
                  {t('hub.actions.createTemplate', 'Create Template')}
                </span>
              </CustomButton>
            ) : null
          }
        />
      </div>

      {/* â”€â”€â”€ 3. Dynamic Tab Workspaces â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {activeTab === 'gateways' && (
        <GatewaysTab
          gateways={gateways}
          loading={loading}
          onOpenGatewayDrawer={handleOpenGatewayDrawer}
          onOpenPingModal={(gw) => setPingingGateway(gw)}
          onDeleteGateway={(gw) =>
            setDeletingItem({
              id: gw.id,
              name: gw.provider_name.replace(/_/g, ' '),
              type: 'GATEWAY',
            })
          }
          onRefreshData={loadData}
        />
      )}

      {activeTab === 'email-mailer' && isSuperAdmin && <EmailTemplatesPreviewPanel />}

      {activeTab === 'triggers' && <TriggerRulesTab />}

      {activeTab === 'templates' && (
        <TemplateStudioTab
          templates={templates}
          loading={loading}
          isSuperAdmin={isSuperAdmin}
          testingTemplateId={testingTemplateId}
          onOpenTemplateDrawer={handleOpenTemplateDrawer}
          onQuickTestTemplate={handleQuickTestToSelf}
          onDeleteTemplate={(tpl) =>
            setDeletingItem({
              id: tpl.id,
              name: tpl.name,
              type: 'TEMPLATE',
            })
          }
          onRefreshData={loadData}
        />
      )}

      {activeTab === 'logs' && (
        <DeliveryLogsTab
          logs={logs}
          analytics={logAnalytics}
          loading={loading}
          onFilterChange={(newFilters) => {
            setLogFilters(newFilters);
          }}
          onOpenLogDetails={handleOpenLogDetails}
          onRetryLog={async (logItem) => {
            try {
              const res = await retryDeliveryLog(logItem.id);
              showToast(res.message || t('hub.toasts.retrySuccess', 'Retry dispatched'), 'success');
              loadData();
            } catch (err: any) {
              showToast(err.message || t('hub.toasts.retryFailed', 'Retry failed'), 'error');
            }
          }}
        />
      )}

      {/* Gateway Ping Test Modal */}
      {pingingGateway && (
        <GatewayPingModal
          isOpen={Boolean(pingingGateway)}
          onClose={() => setPingingGateway(null)}
          gateway={pingingGateway}
          onSuccess={loadData}
        />
      )}

      {/* â”€â”€â”€ Delete Impact Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <DeleteImpactModal
        isOpen={Boolean(deletingItem)}
        onClose={() => !isDeleting && setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
        onDirectDelete={handleConfirmDelete}
        title={
          deletingItem?.type === 'GATEWAY'
            ? t('hub.deleteModal.gatewayTitle', 'Remove Gateway Provider')
            : t('hub.deleteModal.templateTitle', 'Remove Message Template')
        }
        subtitle={t('hub.deleteModal.subtitle', 'You are about to remove "{{name}}".', {
          name: deletingItem?.name || '',
        })}
        entityName={deletingItem?.name || ''}
        itemName={deletingItem?.name || ''}
        entityType={deletingItem?.type === 'GATEWAY' ? 'Notification Gateway' : 'Message Template'}
        itemType={deletingItem?.type === 'GATEWAY' ? 'Notification Gateway' : 'Message Template'}
        impactData={null}
        onMigrate={undefined}
        onMigrateOpen={undefined}
        requireAck={false}
        requireNameMatch={false}
        isDeleting={isDeleting}
        confirmButtonText={t('hub.deleteModal.confirm', 'Confirm Removal')}
        warningMessage={t(
          'hub.deleteModal.warning',
          'Removing this record may affect automated or quick notifications dispatched through this configuration.'
        )}
      />
    </PageContainer>
  );
}
