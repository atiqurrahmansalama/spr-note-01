import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchWithAuth } from '@/utils/authService';
import { auth as authStore } from '@/utils/localStore';
import { useTenant } from '@/context/TenantContext';
import { useTranslation } from '@/i18n';
import { PageContainer } from '@/components/layout';
import RouteLoadingFallback from '@/components/ui/RouteLoadingFallback';
import EmptyState from '@/components/ui/EmptyState';
import TabSwitcher from '@/components/ui/TabSwitcher';
import {
  AcademicCapIcon,
  ChevronLeftIcon,
  StudentIcon,
  TeacherIcon,
} from '@/components/ui/Icons';
import StaffProfileHubView from '@/modules/staff-management/profile/StaffProfileHubView';
import StudentProfileHubView from '@/modules/student-management/directory/StudentProfileHubView';
import type { LinkedStudentSummary, UserProfile } from './types';
import './locales';

type ProfileSelection =
  | { kind: 'staff'; id: string }
  | { kind: 'student'; id: string };

/**
 * MyAcademicProfileView
 * =====================
 * Resolves the currently authenticated user's linked academic profile
 * (StaffProfile or Student record) and reuses StaffProfileHubView /
 * StudentProfileHubView cleanly without duplicating dossier UI.
 */
export const MyAcademicProfileView: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation('profile');
  const { activeTenantId } = useTenant();

  const [user, setUser] = useState<UserProfile | null>(() => authStore.getUser());
  const [loading, setLoading] = useState<boolean>(true);
  const [selected, setSelected] = useState<ProfileSelection | null>(null);

  useEffect(() => {
    let active = true;
    const loadProfileContext = async () => {
      setLoading(true);
      try {
        let res = await fetchWithAuth('/api/v1/auth/profile/');
        if (!res.ok && res.status === 404) {
          res = await fetchWithAuth('/api/v1/user/profile/');
        }
        if (res.ok && active) {
          const data: UserProfile = await res.json();
          setUser(data);
        }
      } catch (err) {
        console.warn('[MyAcademicProfileView] Failed to refresh profile context:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProfileContext();
    return () => {
      active = false;
    };
  }, [activeTenantId]);

  const staffId = useMemo(() => {
    const raw = user?.staff_id ?? user?.staff_profile?.id;
    return raw ? String(raw) : null;
  }, [user?.staff_id, user?.staff_profile?.id]);

  const linkedStudents = useMemo<LinkedStudentSummary[]>(() => {
    if (Array.isArray(user?.linked_students) && user.linked_students.length > 0) {
      return user.linked_students;
    }
    if (user?.student_profile?.id) {
      return [user.student_profile];
    }
    if (user?.student_id) {
      return [{ id: String(user.student_id), name: user.name || '' }];
    }
    return [];
  }, [user?.linked_students, user?.student_profile, user?.student_id, user?.name]);

  // Synchronize default target selection once profile metadata resolves
  useEffect(() => {
    if (staffId && linkedStudents.length === 0) {
      setSelected({ kind: 'staff', id: staffId });
    } else if (!staffId && linkedStudents.length > 0) {
      setSelected({ kind: 'student', id: String(linkedStudents[0].id) });
    } else if (staffId && linkedStudents.length > 0) {
      setSelected((prev) => prev || { kind: 'staff', id: staffId });
    } else {
      setSelected(null);
    }
  }, [staffId, linkedStudents]);

  const switcherTabs = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [];

    if (staffId) {
      items.push({
        id: `staff:${staffId}`,
        label: user?.staff_profile?.designation
          ? `${t('staffAcademicProfileTab', 'Staff Profile')} (${user.staff_profile.designation})`
          : t('staffAcademicProfileTab', 'Staff Profile'),
        icon: TeacherIcon,
      });
    }

    linkedStudents.forEach((stu) => {
      const displayName = stu.name || stu.student_id_card_number || stu.uniq_id || String(stu.id);
      items.push({
        id: `student:${String(stu.id)}`,
        label:
          linkedStudents.length > 1 || staffId
            ? `${t('studentAcademicProfileTab', 'Student Profile')} - ${displayName}`
            : t('studentAcademicProfileTab', 'Student Profile'),
        icon: StudentIcon,
      });
    });

    return items;
  }, [staffId, linkedStudents, user?.staff_profile?.designation, t]);

  if (loading && !staffId && linkedStudents.length === 0) {
    return (
      <RouteLoadingFallback
        title={t('loadingMyAcademicProfileTitle', 'Loading Academic Profile...')}
        subtitle={t('loadingMyAcademicProfileSubtitle', 'Resolving your linked staff or student record')}
      />
    );
  }

  if (!selected) {
    return (
      <PageContainer maxWidth="4xl">
        <div className="py-8">
          <EmptyState
            variant="flat"
            size="lg"
            icon={AcademicCapIcon}
            iconVariant="accent"
            title={t('myProfileNoAcademicTitle', 'No Linked Academic Profile Yet')}
            description={t(
              'myProfileNoAcademicDesc',
              'Your account is not linked to a Staff Roster or Student Record in the active academic workspace yet.'
            )}
            className="theme-bg-surface rounded-3xl shadow-xs border-0"
            action={{
              label: t('backToProfileSettings', 'Back to Profile Settings'),
              icon: ChevronLeftIcon,
              variant: 'secondary',
              onClick: () => navigate('/profile-settings'),
            }}
          />
        </div>
      </PageContainer>
    );
  }

  const activeTabKey = `${selected.kind}:${selected.id}`;

  return (
    <div className="space-y-4">
      {switcherTabs.length > 1 && (
        <PageContainer maxWidth="6xl">
          <TabSwitcher
            tabs={switcherTabs}
            activeTab={activeTabKey}
            onChange={(nextKey) => {
              const [kind, ...rest] = nextKey.split(':');
              const targetId = rest.join(':');
              if (kind === 'staff' || kind === 'student') {
                setSelected({ kind, id: targetId });
              }
            }}
          />
        </PageContainer>
      )}

      {selected.kind === 'staff' ? (
        <StaffProfileHubView
          key={`self-staff-${selected.id}`}
          profileIdOverride={selected.id}
          isSelfProfile={true}
        />
      ) : (
        <StudentProfileHubView
          key={`self-student-${selected.id}`}
          profileIdOverride={selected.id}
          isSelfProfile={true}
        />
      )}
    </div>
  );
};

export default MyAcademicProfileView;
