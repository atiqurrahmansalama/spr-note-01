import React, { useCallback } from 'react';
import { PageContainer } from '@/components/layout';
import PageHeader from '@/components/ui/PageHeader';
import CustomButton from '@/components/ui/CustomButton';
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import AccessDeniedView from '@/components/common/AccessDeniedView';
import { ChecklistIcon, PlusIcon } from '@/components/ui/Icons';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useToast } from '@/context/ToastContext';
import { fetchWithAuth } from '@/utils/authService';
import {
  MyTasksHubView,
  OfficialDutyDrawerForm,
} from '@/modules/academy/calendar-events/components';
import { useCalendarTranslation } from '@/modules/academy/calendar-events/locales';

/**
 * StaffOfficialDutiesView
 * =======================
 * Dedicated Staff Management module for assigning, delegating, monitoring,
 * and tracking official institutional staff duties.
 */
export default function StaffOfficialDutiesView() {
  const { t } = useCalendarTranslation();
  const { showToast } = useToast();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { isSectionEnabled } = useFeatureControl();

  const canViewOfficialDuties =
    isSectionEnabled('staff_official_duties') &&
    isSectionEnabled('calendar_view_official_duties');
  const canManageOfficialDuties =
    canViewOfficialDuties && isSectionEnabled('calendar_manage_official_duties');

  useDrawerRegistration(
    'official-duty',
    (params: any) => {
      if (!canViewOfficialDuties && !canManageOfficialDuties) {
        return {
          title: t('tasksRestricted', 'Duty Access Restricted'),
          category: t('officialDuties', 'Official Duties'),
          size: 'md' as const,
          content: (
            <AccessDeniedView
              variant="drawer"
              title={t('tasksLockedTitle', 'Duty Access Restricted')}
              message={t(
                'tasksLockedDesc',
                'You do not have permission to view or manage official duties. Please contact your institution administrator.'
              )}
              sectionKey={['staff_official_duties', 'calendar_view_official_duties']}
              onClose={closeDrawer}
            />
          ),
        };
      }

      const targetDate =
        (params?.get ? params.get('date') : params?.date) ||
        new Date().toISOString().split('T')[0];

      let targetDuty: any = null;
      if (params?.duty && typeof params.duty === 'object' && params.duty.id) {
        targetDuty = params.duty;
      }

      const isExisting = Boolean(targetDuty?.id);

      if (!isExisting && !canManageOfficialDuties) {
        return {
          title: t('tasksRestricted', 'Duty Assignment Restricted'),
          category: t('officialDuties', 'Official Duties'),
          size: 'md' as const,
          content: (
            <AccessDeniedView
              variant="drawer"
              title={t('tasksLockedTitle', 'Duty Assignment Restricted')}
              message={t(
                'tasksLockedDesc',
                'You do not have permission to assign new official duties. Please contact your institution administrator.'
              )}
              sectionKey={['staff_official_duties', 'calendar_manage_official_duties']}
              onClose={closeDrawer}
            />
          ),
        };
      }

      return {
        title: isExisting
          ? t('officialDutyDetails', 'Duty Details')
          : t('assignDuty', 'Assign Duty'),
        category: t('officialDuties', 'Official Duties'),
        size: 'md' as const,
        content: (
          <OfficialDutyDrawerForm
            key={`staff-duty-form-${targetDuty?.id || 'new'}-${targetDate}`}
            duty={targetDuty}
            initialDate={targetDate}
            canEdit={canManageOfficialDuties}
            onSave={async (savedDuty) => {
              try {
                const isEdit = Boolean(savedDuty.id);
                const url = isEdit
                  ? `/api/v1/institutional-tasks/${savedDuty.id}/`
                  : '/api/v1/institutional-tasks/';
                const method = isEdit ? 'PATCH' : 'POST';
                const res = await fetchWithAuth(url, {
                  method,
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(savedDuty),
                });
                if (res.ok) {
                  showToast(
                    isEdit
                      ? 'Official duty updated successfully!'
                      : 'Official duty assigned successfully!',
                    'success'
                  );
                  window.dispatchEvent(
                    new CustomEvent('spr_institutional_duties_updated', { detail: { reload: true } })
                  );
                  closeDrawer();
                } else {
                  const errPayload = await res.json().catch(() => ({}));
                  const errMsg =
                    errPayload?.detail ||
                    errPayload?.error ||
                    errPayload?.message ||
                    (typeof errPayload === 'object'
                      ? Object.values(errPayload).flat().filter(Boolean)[0]
                      : null) ||
                    'Failed to save official duty.';
                  showToast(String(errMsg), 'error');
                }
              } catch {
                showToast('Error saving official duty.', 'error');
              }
            }}
            onQuickUpdate={async (updated) => {
              try {
                await fetchWithAuth(`/api/v1/institutional-tasks/${updated.id}/`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(updated),
                });
                window.dispatchEvent(new CustomEvent('spr_institutional_duties_updated'));
              } catch {
                // non-blocking
              }
            }}
            onDelete={async (deletedId) => {
              try {
                const res = await fetchWithAuth(`/api/v1/institutional-tasks/${deletedId}/`, {
                  method: 'DELETE',
                });
                if (res.ok) {
                  showToast('Official duty removed successfully.', 'info');
                  window.dispatchEvent(new CustomEvent('spr_institutional_duties_updated'));
                  closeDrawer();
                } else {
                  showToast('Failed to delete official duty.', 'error');
                }
              } catch {
                showToast('Error deleting official duty.', 'error');
              }
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [canViewOfficialDuties, canManageOfficialDuties, closeDrawer, showToast, t]
  );

  const handleOpenOfficialDutyDrawer = useCallback(
    (duty?: any | null, date?: string) => {
      openDrawer('official-duty', {
        duty: duty?.id ? duty : null,
        date: date || duty?.due_date || new Date().toISOString().split('T')[0],
      });
    },
    [openDrawer]
  );

  if (!canViewOfficialDuties) {
    return (
      <ErrorBoundary>
        <PageContainer>
          <AccessDeniedView
            title={t('tasksLockedTitle', 'Official Duties Access Restricted')}
            sectionKey={['staff_official_duties', 'calendar_view_official_duties']}
          />
        </PageContainer>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <PageContainer className="space-y-4">
        <PageHeader
          title={t('officialDuties', 'Official Duties')}
          subtitle={t(
            'officialDutiesSubtitle',
            'Assign, delegate, and track institutional staff responsibilities across departments.'
          )}
          icon={ChecklistIcon}
          actions={
            canManageOfficialDuties ? (
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={PlusIcon}
                onClick={() => handleOpenOfficialDutyDrawer(null)}
              >
                {t('assignDuty', 'Assign Duty')}
              </CustomButton>
            ) : undefined
          }
        />

        <div className="w-full min-w-0 flex-1 flex flex-col min-h-[calc(100vh-220px)]">
          <MyTasksHubView
            onOpenTaskDrawer={() => {}}
            onOpenDutyDrawer={handleOpenOfficialDutyDrawer}
            canAddTasks={canManageOfficialDuties}
            canViewPersonalTasks={false}
            canAddPersonalTasks={false}
            canViewOfficialDuties={canViewOfficialDuties}
            canManageOfficialDuties={canManageOfficialDuties}
            viewScope="duties"
          />
        </div>
      </PageContainer>
    </ErrorBoundary>
  );
}
