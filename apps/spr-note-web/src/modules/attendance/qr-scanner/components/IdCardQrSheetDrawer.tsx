import React, { useState, useMemo, useEffect } from 'react';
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
  PrinterIcon,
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
  embedded?: boolean;
}

/**
 * Generates and downloads a high-resolution (640x820) digital QR ID card PNG
 * containing the QR matrix, full name, institutional ID, and class/designation metadata.
 */
function downloadQrCardAsPng(
  cardEl: HTMLElement | null,
  displayName: string,
  identifier: string,
  subtitle: string,
  filename: string
) {
  if (!cardEl) return false;
  const svgEl = cardEl.querySelector('svg');
  if (!svgEl) return false;

  const clonedSvg = svgEl.cloneNode(true) as SVGSVGElement;
  clonedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clonedSvg.setAttribute('width', '420');
  clonedSvg.setAttribute('height', '420');

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clonedSvg);
  const svgBase64 = `data:image/svg+xml;base64,${window.btoa(
    unescape(encodeURIComponent(svgStr))
  )}`;

  const img = new Image();
  img.onload = () => {
    const width = 640;
    const height = 820;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Crisp white card background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      // Subtle top accent band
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

      // Draw crisp QR vector centered
      ctx.drawImage(img, 110, 108, 420, 420);

      // Draw Person Name
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(displayName.slice(0, 32), width / 2, 642);

      // Draw Institutional Identifier
      ctx.fillStyle = '#2563EB';
      ctx.font = 'bold 26px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(identifier.slice(0, 32), width / 2, 692);

      // Draw Class / Roll / Designation Subtitle
      if (subtitle) {
        ctx.fillStyle = '#64748B';
        ctx.font = '600 22px system-ui, -apple-system, sans-serif';
        ctx.fillText(subtitle.slice(0, 40), width / 2, 740);
      }

      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };
  img.src = svgBase64;
  return true;
}

/**
 * Prints a single QR ID card badge cleanly via an isolated hidden iframe.
 */
function printSingleQrBadge(
  cardEl: HTMLElement | null,
  displayName: string,
  identifier: string,
  subtitle: string
) {
  if (!cardEl || typeof document === 'undefined') return;
  const svgEl = cardEl.querySelector('svg');
  if (!svgEl) return;

  const svgMarkup = new XMLSerializer().serializeToString(svgEl);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(`<!DOCTYPE html>
<html>
<head>
<title>${identifier}</title>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #fff; }
  .badge { width: 260px; padding: 24px; border-radius: 20px; border: 1px solid #e2e8f0; text-align: center; }
  .qr { display: inline-flex; padding: 12px; background: #fff; border-radius: 12px; }
  .name { margin-top: 12px; font-size: 16px; font-weight: 700; color: #0f172a; }
  .id { margin-top: 4px; font-size: 13px; font-family: monospace; color: #2563eb; font-weight: 600; }
  .sub { margin-top: 4px; font-size: 12px; color: #64748b; }
</style>
</head>
<body>
  <div class="badge">
    <div class="qr">${svgMarkup}</div>
    <div class="name">${displayName.replace(/</g, '&lt;')}</div>
    <div class="id">${identifier.replace(/</g, '&lt;')}</div>
    <div class="sub">${subtitle.replace(/</g, '&lt;')}</div>
  </div>
</body>
</html>`);
  doc.close();

  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 800);
  }, 150);
}

/**
 * Displays institution-isolated cryptographically signed Student or Staff QR ID Card Badges
 * scoped automatically to the active Attendance sheet & FilterBox criteria.
 */
export const IdCardQrSheetDrawer: React.FC<IdCardQrSheetDrawerProps> = ({
  roster,
  onRosterRefresh,
  t,
  defaultTab = 'STUDENT',
  entityScope = 'ALL',
  allowedEntityIds = null,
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

  const scopedList = useMemo(() => {
    const rawList =
      effectiveTab === 'STUDENT' ? roster?.students || [] : roster?.staff || [];

    if (!allowedSet) return rawList;
    return rawList.filter((item) => {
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
  }, [effectiveTab, roster, allowedSet]);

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

  const body = (
    <div className="@container space-y-4">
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
        <div className="grid grid-cols-1 @[420px]:grid-cols-2 gap-3.5">
          {items.map((item) => {
            const displayName =
              item.name_i18n?.[language] || item.name_i18n?.en || item.name;
            const rotateKey = `${item.entity_type}-${item.id}`;
            const subLine =
              item.entity_type === 'STUDENT'
                ? String((item as any).class_name || '').trim()
                : String((item as any).designation || '').trim();
            const cardDomId = `qr-badge-card-${rotateKey}`;

            return (
              <div
                id={cardDomId}
                key={rotateKey}
                className="relative p-4 rounded-3xl theme-bg-surface border-0 shadow-sm flex flex-col items-center text-center gap-3"
              >
                {/* Top-End 3-Dot Action Menu */}
                <div className="absolute top-2.5 end-2.5 z-10 print:hidden">
                  <ActionMenu
                    size="xs"
                    items={[
                      {
                        label: t('downloadQrPng', 'Download QR Image'),
                        icon: DownloadIcon,
                        onClick: () =>
                          downloadQrCardAsPng(
                            document.getElementById(cardDomId),
                            displayName,
                            item.identifier,
                            subLine,
                            `${item.identifier || rotateKey}-qr-card.png`
                          ),
                      },
                      {
                        label: t('printSingleBadge', 'Print Card'),
                        icon: PrinterIcon,
                        onClick: () =>
                          printSingleQrBadge(
                            document.getElementById(cardDomId),
                            displayName,
                            item.identifier,
                            subLine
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

                <div className="p-2.5 rounded-2xl bg-white shadow-2xs mt-1">
                  <QRCodeSVG
                    value={item.signed_qr}
                    size={112}
                    level="M"
                    includeMargin={false}
                    bgColor="#FFFFFF"
                    fgColor="#0F172A"
                  />
                </div>

                <div className="w-full min-w-0 space-y-0.5 px-1">
                  <div className="text-xs font-bold theme-text-primary truncate">
                    {displayName}
                  </div>
                  <div className="text-[11px] font-mono font-semibold theme-accent truncate">
                    {item.identifier}
                  </div>
                  {subLine && (
                    <div className="text-[10px] theme-text-secondary truncate">
                      {subLine}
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
