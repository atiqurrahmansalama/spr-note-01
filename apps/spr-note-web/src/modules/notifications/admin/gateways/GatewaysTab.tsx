import React, { useState } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import ActionMenu from '@/components/ui/ActionMenu';
import {
  SignalIcon,
  PlusIcon,
  EditIcon,
  TrashIcon,
  SendIcon,
  RefreshIcon,
} from '@/components/ui/Icons';
import { getGatewayBalance } from '../../services/notificationApi';
import { useToast } from '@/context/ToastContext';
import type { NotificationGateway } from '../../types';

export interface GatewaysTabProps {
  gateways: NotificationGateway[];
  loading?: boolean;
  onOpenGatewayDrawer: (gateway?: NotificationGateway | null) => void;
  onOpenPingModal: (gateway: NotificationGateway) => void;
  onDeleteGateway: (gateway: NotificationGateway) => void;
  onRefreshData?: () => void;
}

export default function GatewaysTab({
  gateways,
  loading = false,
  onOpenGatewayDrawer,
  onOpenPingModal,
  onDeleteGateway,
  onRefreshData,
}: GatewaysTabProps) {
  const { showToast } = useToast();
  const [refreshingId, setRefreshingId] = useState<string | null>(null);

  const handleRefreshBalance = async (gw: NotificationGateway) => {
    setRefreshingId(gw.id);
    try {
      const res = await getGatewayBalance(gw.id);
      showToast(`Balance updated: ${res.balance} ${res.currency || ''}`, 'success');
      onRefreshData?.();
    } catch (err: any) {
      showToast(err.message || 'Failed to fetch gateway balance', 'error');
    } finally {
      setRefreshingId(null);
    }
  };

  return (
    <div className="@container space-y-4 animate-fade-in text-start">
      {loading ? (
        <div className="grid grid-cols-1 @[640px]:grid-cols-2 @[1024px]:grid-cols-3 gap-4">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="p-5 rounded-3xl theme-bg-surface shadow-xs space-y-4 animate-pulse border-0"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl theme-bg-app shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-4 w-2/3 rounded-lg theme-bg-app" />
                  <div className="h-3 w-1/3 rounded-lg theme-bg-app" />
                </div>
              </div>
              <div className="h-16 rounded-2xl theme-bg-app" />
            </div>
          ))}
        </div>
      ) : gateways.length === 0 ? (
        <div className="py-14 px-6 rounded-3xl theme-bg-surface shadow-xs border-0 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl theme-bg-app flex items-center justify-center mx-auto theme-accent">
            <SignalIcon className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold theme-text-primary">No Gateways Configured</h4>
          <p className="text-xs theme-text-secondary max-w-md mx-auto">
            In-app bell notifications work out of the box. Add SMS, WhatsApp, Email, or Telegram credentials to unlock automated delivery channels in Trigger Rules.
          </p>
          <CustomButton
            type="button"
            variant="primary"
            size="sm"
            icon={PlusIcon}
            onClick={() => onOpenGatewayDrawer(null)}
          >
            Configure First Gateway
          </CustomButton>
        </div>
      ) : (
        <div className="grid grid-cols-1 @[640px]:grid-cols-2 @[1024px]:grid-cols-3 gap-4">
          {gateways.map((gw) => {
            const actionItems = [
              {
                label: 'Test Ping',
                icon: SendIcon,
                onClick: () => onOpenPingModal(gw),
              },
              {
                label: 'Edit Configuration',
                icon: EditIcon,
                onClick: () => onOpenGatewayDrawer(gw),
              },
              {
                label: 'Remove Gateway',
                icon: TrashIcon,
                isDanger: true,
                onClick: () => onDeleteGateway(gw),
              },
            ];

            return (
              <article
                key={gw.id}
                className="p-5 rounded-3xl theme-bg-surface hover:theme-bg-elevated/30 border-0 ring-0 transition-colors shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                          gw.is_active
                            ? 'bg-[var(--accent-main)]/15 theme-accent'
                            : 'theme-bg-app theme-text-secondary'
                        }`}
                      >
                        <SignalIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold theme-text-primary truncate leading-tight">
                          {gw.provider_name.replace(/_/g, ' ')}
                        </h4>
                        <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary">
                          {gw.gateway_type.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border-0 ${
                          gw.is_active
                            ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                            : 'theme-bg-app theme-text-secondary'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            gw.is_active ? 'bg-emerald-500' : 'bg-current opacity-50'
                          }`}
                        />
                        {gw.is_active ? 'Active' : 'Paused'}
                      </span>
                      <ActionMenu items={actionItems} />
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl theme-bg-app border-0 space-y-2 text-xs">
                    {gw.sender_id_or_phone && (
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="theme-text-secondary">Sender ID</span>
                        <span className="font-mono font-bold theme-text-primary truncate">
                          {gw.sender_id_or_phone}
                        </span>
                      </div>
                    )}
                    {gw.balance_cache !== undefined && gw.balance_cache !== null && (
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="theme-text-secondary">Balance</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold theme-text-primary">
                            {gw.balance_cache}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRefreshBalance(gw)}
                            disabled={refreshingId === gw.id}
                            className="p-1 rounded-full hover:theme-bg-surface theme-accent cursor-pointer bg-transparent border-0"
                            title="Refresh Balance"
                            aria-label="Refresh Balance"
                          >
                            <RefreshIcon
                              className={`w-3 h-3 ${refreshingId === gw.id ? 'animate-spin' : ''}`}
                            />
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="theme-text-secondary">Last Ping</span>
                      <span
                        className={`font-bold ${
                          gw.last_ping_status === 'SUCCESS' || gw.last_ping_status === 'SIMULATED'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : gw.last_ping_status === 'FAILED'
                            ? 'text-rose-500'
                            : 'theme-text-secondary'
                        }`}
                      >
                        {gw.last_ping_status || 'Never tested'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <CustomButton
                    type="button"
                    variant="sub"
                    size="xs"
                    icon={SendIcon}
                    onClick={() => onOpenPingModal(gw)}
                  >
                    Test Ping
                  </CustomButton>

                  <CustomButton
                    type="button"
                    variant="ghost"
                    size="xs"
                    icon={EditIcon}
                    onClick={() => onOpenGatewayDrawer(gw)}
                  >
                    Configure
                  </CustomButton>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
