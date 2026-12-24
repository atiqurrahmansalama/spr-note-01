import React, { useState, useMemo, useEffect } from 'react';
import QRCode from 'qrcode';
import { QRCodeSVG } from 'qrcode.react';
import { DrawerContainer } from '@repo/ui';
import CustomButton from '@/components/ui/CustomButton';
import { CustomInput } from '@/components/ui/custom-input';
import ActionMenu from '@/components/ui/ActionMenu';
import EmptyState from '@/components/ui/EmptyState';
import SegmentedSwitch from '@/components/ui/SegmentedSwitch';
import { issueEntityQrToken } from '@/api/qrAttendance';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/i18n';
import {
  QrCodeIcon,
  RefreshIcon,
  SearchIcon,
  DownloadIcon,
  CopyIcon,
} from '@/components/ui/Icons';
import type { QrRosterSnapshot } from '../types';

export interface IdCardQrSheetDrawerProps {
  roster: QrRosterSnapshot | null;
  onRosterRefresh: () => void;
  t: (key: string, fallback: string, params?: Record<string, any>) => string;
  defaultTab?: 'STUDENT' | 'STAFF';
  entityScope?: 'STUDENT' | 'STAFF' | 'ALL';
  allowedEntityIds?: string[] | null;
  entityRollMap?: Record<string, string | number> | null;
  scopeLabel?: string;
  embedded?: boolean;
}

/**
 * Generates and downloads a high-resolution (640x820) digital QR ID card PNG
 * directly via qrcode.toCanvas (immune to SVG Image serialization blanks).
 */
async function downloadQrCardAsPng(
  signedQr: string,
  displayName: string,
  identifier: string,
  subtitle: string,
  filename: string
) {
  if (!signedQr || typeof document === 'undefined') return false;

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, signedQr, {
    width: 420,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  const width = 640;
  const height = 820;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Crisp white card background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Top dark accent band
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, width, 16);

  // Soft inner QR frame
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(70, 68, 500, 500, 32);
  } else {
    ctx.rect(70, 68, 500, 500);
  }
  ctx.fill();

  // Draw crisp generated QR canvas directly (synchronous, 100% reliable)
  ctx.drawImage(qrCanvas, 110, 108, 420, 420);

  // Draw Person Name
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(displayName.slice(0, 32), width / 2, 642);

  // Draw Institutional Identifier
  ctx.fillStyle = '#2563EB';
  ctx.font = 'bold 26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(identifier.slice(0, 32), width / 2, 692);

  // Draw Attendance Roll & Class / Designation Subtitle
  if (subtitle) {
    ctx.fillStyle = '#64748B';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(subtitle.slice(0, 44), width / 2, 740);
  }

  const pngUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = pngUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}

/**
 * Displays institution-isolated cryptographically signed Student or Staff QR ID Card Badges
 * sorted strictly by Attendance Roll with scope headline and filter synchronization.
 */
export const IdCardQrSheetDrawer: React.FC<IdCardQrSheetDrawerProps> = ({
  roster,
  onRosterRefresh,
  t,
  defaultTab = 'STUDENT',
  entityScope = 'ALL',
  allowedEntityIds = null,
  entityRollMap = null,
  scopeLabel = '',
  embedded = false,
}) => {
  const { showToast } = useToast() as any;
  const { language } = useTranslation('qrAttendance');

  const lockedTab: 'STUDENT' | 'STAFF' | null =
    entityScope === 'STUDENT' ? 'STUDENT' : entityScope === 'STAFF' ? 'STAFF' : null;

  const [activeTab, setActiveTab] = useState<'STUDENT' | 'STAFF'>(
    lockedTab || defaultTab
  );
  const [query, setQuery] = useState('');
  const [rotatingId, setRotatingId] = useState<string | null>(null);

  useEffect(() => {
    if (lockedTab && activeTab !== lockedTab) {
      setActiveTab(lockedTab);
    }
  }, [lockedTab, activeTab]);

  const effectiveTab = lockedTab || activeTab;

  const allowedSet = useMemo(() => {
    if (!allowedEntityIds) return null;
    return new Set(allowedEntityIds.map((id) => String(id)));
  }, [allowedEntityIds]);

  const resolveEntityRoll = useMemo(() => {
    return (item: any): number => {
      const raw =
        entityRollMap?.[String(item.id)] ??
        entityRollMap?.[String(item.identifier)] ??
        item.roll_number;
      if (raw === undefined || raw === null || raw === '') return Number.MAX_SAFE_INTEGER;
      const num = Number(raw);
      return Number.isFinite(num) ? num : Number.MAX_SAFE_INTEGER;
    };
  }, [entityRollMap]);

  const scopedList = useMemo(() => {
    const rawList =
      effectiveTab === 'STUDENT' ? roster?.students || [] : roster?.staff || [];

    const filtered = !allowedSet
      ? [...rawList]
      : rawList.filter((item) => {
          const idStr = String(item.id || '');
          const identStr = String(item.identifier || '').toLowerCase();
          const cardStr = String((item as any).student_id_card_number || '').toLowerCase();
          return (
            (idStr && allowedSet.has(idStr)) ||
            (identStr && allowedSet.has(identStr)) ||
            (cardStr && allowedSet.has(cardStr)) ||
            (item.identifier && allowedSet.has(String(item.identifier)))
          );
        });

    // Sort badges strictly ascending by Attendance Roll number, then alphabetically
    return filtered.sort((a, b) => {
      const rollA = resolveEntityRoll(a);
      const rollB = resolveEntityRoll(b);
      if (rollA !== rollB) return rollA - rollB;
      const nameA = String(a.name_i18n?.[language] || a.name_i18n?.en || a.name || '');
      const nameB = String(b.name_i18n?.[language] || b.name_i18n?.en || b.name || '');
      return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: 'base' });
    });
  }, [effectiveTab, roster, allowedSet, resolveEntityRoll, language]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return scopedList.slice(0, 80);
    return scopedList
      .filter((item) => {
        const displayName = String(
          item.name_i18n?.[language] || item.name_i18n?.en || item.name || ''
        ).toLowerCase();
        const classLabel = String((item as any).class_name || '').toLowerCase();
        const sectionLabel = String((item as any).section_name || '').toLowerCase();
        const desigLabel = String((item as any).designation || '').toLowerCase();
        return (
          displayName.includes(q) ||
          item.identifier.toLowerCase().includes(q) ||
          classLabel.includes(q) ||
          sectionLabel.includes(q) ||
          desigLabel.includes(q) ||
          (effectiveTab === 'STUDENT' &&
            String((item as any).roll_number || '').includes(q))
        );
      })
      .slice(0, 80);
  }, [effectiveTab, query, scopedList, language]);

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

  const handleCopyText = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      showToast(t('copiedToast', 'Copied to clipboard.'), 'success');
    } catch {
      showToast('Clipboard copy failed.', 'error');
    }
  };

  const audienceHeadline =
    effectiveTab === 'STUDENT'
      ? t('badgesHeadlineStudents', 'Student QR ID Badges')
      : effectiveTab === 'STAFF'
      ? t('badgesHeadlineStaff', 'Staff QR ID Badges')
      : t('badgesHeadlineAll', 'Institutional QR ID Badges');

  const body = (
    <div className="@container space-y-4">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="min-w-0">
          <h3 className="text-sm font-bold theme-text-primary truncate">
            {audienceHeadline}
          </h3>
          {scopeLabel && (
            <p className="text-[11px] font-medium theme-text-secondary truncate mt-0.5">
              {scopeLabel}
            </p>
          )}
        </div>
        <span className="px-2.5 py-0.5 rounded-full theme-bg-surface text-[11px] font-bold theme-accent tabular-nums shrink-0 shadow-2xs">
          {items.length}
        </span>
      </div>

      {!lockedTab && (
        <SegmentedSwitch<'STUDENT' | 'STAFF'>
          size="sm"
          fullWidth
          value={effectiveTab}
          onChange={setActiveTab}
          options={[
            {
              value: 'STUDENT',
              label: `${t('studentsTab', 'Students')} (${roster?.students.length || 0})`,
            },
            {
              value: 'STAFF',
              label: `${t('staffTab', 'Staff')} (${roster?.staff.length || 0})`,
            },
          ]}
        />
      )}

      <CustomInput
        value={query}
        onChange={(val: string) => setQuery(val)}
        placeholder={t('searchBadges', 'Search by name, roll, or ID...')}
        icon={SearchIcon}
        size="sm"
        variant="elevated"
        clearable
        fullWidth
      />

      {items.length === 0 ? (
        <EmptyState
          variant="minimal"
          size="sm"
          icon={QrCodeIcon}
          title={t('badgeSheetTitle', 'Institutional QR ID Badges')}
          description={
            allowedSet
              ? t(
                  'badgeCardEmptyFilter',
                  'No ID badges match the active FilterBox selection.'
                )
              : t(
                  'badgeSheetSubtitle',
                  'Cryptographically signed QR badges isolated per tenant for offline & online verification'
                )
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-2.5 @[420px]:gap-3.5">
          {items.map((item) => {
            const displayName =
              item.name_i18n?.[language] || item.name_i18n?.en || item.name;
            const rotateKey = `${item.entity_type}-${item.id}`;
            const resolvedRoll =
              entityRollMap?.[String(item.id)] ??
              entityRollMap?.[String(item.identifier)] ??
              (item as any).roll_number;
            const rollText =
              resolvedRoll !== undefined && resolvedRoll !== null && String(resolvedRoll) !== ''
                ? `${t('rollNumberLabel', 'Roll')} ${resolvedRoll}`
                : '';
            const primarySub =
              item.entity_type === 'STUDENT'
                ? String((item as any).class_name || '').trim()
                : String((item as any).designation || '').trim();
            const exportSubtitle = [rollText, primarySub].filter(Boolean).join(' • ');
            const cardDomId = `qr-badge-card-${rotateKey}`;

            return (
              <div
                id={cardDomId}
                key={rotateKey}
                className="relative p-2.5 @[420px]:p-4 rounded-2xl @[420px]:rounded-3xl theme-bg-surface border-0 shadow-sm flex flex-col items-center text-center gap-2 @[420px]:gap-3 min-w-0"
              >
                {/* Top-End 3-Dot Action Menu */}
                <div className="absolute top-1.5 end-1.5 @[420px]:top-2.5 @[420px]:end-2.5 z-10 print:hidden">
                  <ActionMenu
                    size="xs"
                    items={[
                      {
                        label: t('downloadQrPng', 'Download QR Image'),
                        icon: DownloadIcon,
                        onClick: () =>
                          downloadQrCardAsPng(
                            item.signed_qr,
                            displayName,
                            item.identifier,
                            exportSubtitle,
                            `${item.identifier || rotateKey}-qr-card.png`
                          ),
                      },
                      {
                        label: t('copyIdCode', 'Copy ID Number'),
                        icon: CopyIcon,
                        onClick: () => handleCopyText(item.identifier),
                      },
                      {
                        label: t('copyQrToken', 'Copy Signed Token'),
                        icon: CopyIcon,
                        onClick: () => handleCopyText(item.signed_qr),
                      },
                      {
                        divider: true,
                        label: `${t('rotateBadge', 'Revoke & Re-issue')} v${
                          item.qr_token_version || 1
                        }`,
                        icon: RefreshIcon,
                        disabled: rotatingId === rotateKey,
                        onClick: () => handleRotateToken(item.entity_type, item.id),
                      },
                    ]}
                  />
                </div>

                <div className="p-1.5 @[420px]:p-2.5 rounded-xl @[420px]:rounded-2xl bg-white shadow-2xs mt-4 @[420px]:mt-1">
                  <QRCodeSVG
                    value={item.signed_qr}
                    size={112}
                    level="M"
                    includeMargin={false}
                    bgColor="#FFFFFF"
                    fgColor="#0F172A"
                    className="w-24 h-24 @[420px]:w-28 @[420px]:h-28"
                  />
                </div>

                <div className="w-full min-w-0 space-y-0.5 px-0.5 @[420px]:px-1">
                  <div className="text-[11px] @[420px]:text-xs font-bold theme-text-primary truncate">
                    {displayName}
                  </div>
                  <div className="text-[10px] @[420px]:text-[11px] font-mono font-semibold theme-accent truncate">
                    {item.identifier}
                  </div>
                  {(rollText || primarySub) && (
                    <div className="flex items-center justify-center gap-1 @[420px]:gap-1.5 flex-wrap pt-0.5">
                      {rollText && (
                        <span className="inline-flex items-center px-1.5 @[420px]:px-2 py-0.5 rounded-full theme-bg-app text-[9px] @[420px]:text-[10px] font-bold theme-text-primary tabular-nums">
                          {rollText}
                        </span>
                      )}
                      {primarySub && (
                        <span className="text-[9px] @[420px]:text-[10px] theme-text-secondary truncate max-w-full">
                          {primarySub}
                        </span>
                      )}
                    </div>
                  )}
                </div>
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
