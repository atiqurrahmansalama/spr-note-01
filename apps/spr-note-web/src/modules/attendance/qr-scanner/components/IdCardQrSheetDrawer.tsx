import React, { useState, useMemo } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { DrawerContainer } from '@repo/ui';
import CustomButton from '@/components/ui/CustomButton';
import EmptyState from '@/components/ui/EmptyState';
import { issueEntityQrToken } from '@/api/qrAttendance';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import { QrCodeIcon, RefreshIcon, PrinterIcon, SearchIcon } from '@/components/ui/Icons';
import type { QrRosterSnapshot } from '../types';

export interface IdCardQrSheetDrawerProps {
  roster: QrRosterSnapshot | null;
  onRosterRefresh: () => void;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  defaultTab?: 'STUDENT' | 'STAFF';
  embedded?: boolean;
}

/**
 * Right Sidebar Drawer displaying institution-isolated cryptographically signed
 * Student & Staff QR Badges with revocation/rotation and print support.
 */
export const IdCardQrSheetDrawer: React.FC<IdCardQrSheetDrawerProps> = ({
  roster,
  onRosterRefresh,
  t,
  defaultTab = 'STUDENT',
  embedded = false,
}) => {
  const { showToast } = useToast() as any;
  const { language } = useTranslation('qrAttendance');
  const [activeTab, setActiveTab] = useState<'STUDENT' | 'STAFF'>(defaultTab);
  const [query, setQuery] = useState('');
  const [rotatingId, setRotatingId] = useState<string | null>(null);

  const items = useMemo(() => {
    const rawList =
      activeTab === 'STUDENT' ? roster?.students || [] : roster?.staff || [];
    const q = query.trim().toLowerCase();
    if (!q) return rawList.slice(0, 60);
    return rawList
      .filter((item) => {
        const displayName = String(
          item.name_i18n?.[language] || item.name_i18n?.en || item.name || ''
        ).toLowerCase();
        return (
          displayName.includes(q) ||
          item.identifier.toLowerCase().includes(q) ||
          (activeTab === 'STUDENT' &&
            String((item as any).roll_number || '').includes(q))
        );
      })
      .slice(0, 60);
  }, [activeTab, query, roster, language]);

  const handleRotateToken = async (entityType: 'STUDENT' | 'STAFF', id: string | number) => {
    const key = `${entityType}-${id}`;
    setRotatingId(key);
    try {
      await issueEntityQrToken({ entity_type: entityType, entity_id: id, rotate: true });
      showToast('QR badge revoked and rotated.', 'success');
      onRosterRefresh();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Failed to rotate badge.', 'error');
    } finally {
      setRotatingId(null);
    }
  };

  const body = (
    <div className="@container space-y-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('STUDENT')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border-0 cursor-pointer transition ${
              activeTab === 'STUDENT'
                ? 'theme-bg-accent theme-accent-text'
                : 'theme-bg-app theme-text-secondary hover:theme-text-primary'
            }`}
          >
            {t('studentsTab', 'Students')} ({roster?.students.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('STAFF')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border-0 cursor-pointer transition ${
              activeTab === 'STAFF'
                ? 'theme-bg-accent theme-accent-text'
                : 'theme-bg-app theme-text-secondary hover:theme-text-primary'
            }`}
          >
            {t('staffTab', 'Staff')} ({roster?.staff.length || 0})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <SearchIcon className="w-3.5 h-3.5 theme-text-muted absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchBadges', 'Search by name, roll, or ID...')}
              className="w-full h-9 ps-9 pe-3 rounded-xl theme-bg-app border-0 text-xs theme-text-primary focus:outline-none"
            />
          </div>
          <CustomButton
            variant="ghost"
            size="sm"
            icon={PrinterIcon}
            onClick={() => window.print()}
          >
            {t('printBadges', 'Print Selected')}
          </CustomButton>
        </div>

        {items.length === 0 ? (
          <EmptyState
            variant="minimal"
            size="sm"
            icon={QrCodeIcon}
            title={t('badgeSheetTitle', 'Institutional QR ID Badges')}
            description={t(
              'badgeSheetSubtitle',
              'Cryptographically signed QR badges isolated per tenant for offline & online verification'
            )}
          />
        ) : (
          <div className="grid grid-cols-1 @[460px]:grid-cols-2 gap-3">
            {items.map((item) => {
              const displayName =
                item.name_i18n?.[language] || item.name_i18n?.en || item.name;
              const rotateKey = `${item.entity_type}-${item.id}`;
              return (
                <div
                  key={rotateKey}
                  className="p-3.5 rounded-2xl theme-bg-app border-0 flex flex-col items-center text-center gap-2.5"
                >
                  <div className="p-2 rounded-xl bg-white shadow-2xs">
                    <QRCodeSVG
                      value={item.signed_qr}
                      size={104}
                      level="M"
                      includeMargin={false}
                      bgColor="#FFFFFF"
                      fgColor="#0F172A"
                    />
                  </div>
                  <div className="w-full min-w-0 space-y-0.5">
                    <div className="text-xs font-bold theme-text-primary truncate">
                      {displayName}
                    </div>
                    <div className="text-[11px] font-mono theme-accent truncate">
                      {item.identifier}
                    </div>
                    <div className="text-[10px] theme-text-secondary truncate">
                      {item.entity_type === 'STUDENT'
                        ? `${(item as any).class_name || ''}${(item as any).roll_number ? ` • #${(item as any).roll_number}` : ''}`
                        : (item as any).designation || ''}
                    </div>
                  </div>
                  <CustomButton
                    variant="ghost"
                    size="xs"
                    icon={RefreshIcon}
                    disabled={rotatingId === rotateKey}
                    onClick={() => handleRotateToken(item.entity_type, item.id)}
                  >
                    {t('rotateBadge', 'Revoke & Re-issue')} v{item.qr_token_version || 1}
                  </CustomButton>
                </div>
              );
            })}
          </div>
        )}
    </div>
  );

  if (embedded) {
    return body;
  }

  return (
    <DrawerContainer padding="none" spacing="normal">
      {body}
    </DrawerContainer>
  );
};
