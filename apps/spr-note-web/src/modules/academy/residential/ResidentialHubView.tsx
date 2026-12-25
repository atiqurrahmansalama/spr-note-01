import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import TabSwitcher from '@/components/ui/TabSwitcher';
import CustomButton from '@/components/ui/CustomButton';
import { PageContainer } from '@/components/layout';
import DeleteImpactModal from '@/components/common/DeleteImpactModal';
import {
  HomeIcon,
  BuildingOfficeIcon,
  ChecklistIcon,
  TeacherIcon,
  PlusIcon,
} from '@/components/ui/Icons';
import {
  getResidentialBuildings,
  getDormitoryRooms,
  getBedAllocations,
  deleteResidentialBuilding,
  deleteDormitoryRoom,
} from '@/api/residential';
import { useTenant } from '@/context/TenantContext';
import { useToast } from '@/context/ToastContext';
import { useRightSidebar, useDrawerRegistration } from '@/context/RightSidebarContext';
import { useFeatureControl } from '@/context/FeatureControlContext';
import { useGlobalRefreshListener } from '@/hooks/useGlobalRefresh';
import { useResidentialTranslation } from './locales';
import {
  unwrapApiList,
  readResidentialCache,
  writeResidentialCache,
} from './utils';
import {
  ResidentialBuildingsTab,
  ResidentialBuildingDrawer,
} from './buildings';
import {
  DormitoryRoomsTab,
  DormitoryRoomDrawer,
  RoomDetailsDrawer,
} from './rooms';
import {
  BedAllocationsTab,
  BedAllocationModal,
} from './beds';
import {
  SupervisorsWardensTab,
} from './supervisors';
import type {
  ResidentialBuilding,
  DormitoryRoom,
  BedAllocation,
} from '@/types/residential';

interface DeletingItem {
  id: string;
  name: string;
  type: 'ROOM' | 'BUILDING';
}

/**
 * ResidentialHubView — Full-Stack Orchestrator
 * Removes the legacy collapsible page header, uses compact borderless TabSwitcher
 * with inline quick-add button, and syncs all 4 tabs directly with the Django REST API.
 */
export default function ResidentialHubView() {
  const { t } = useResidentialTranslation();
  const { activeTenantId } = useTenant();
  const { showToast } = useToast();
  const { openDrawer, closeDrawer } = useRightSidebar();
  const { isSectionEnabled } = useFeatureControl();
  const [searchParams, setSearchParams] = useSearchParams();

  const isBuildingsEnabled = isSectionEnabled('residential_tab_buildings');
  const isRoomsEnabled = isSectionEnabled('residential_tab_rooms');
  const isBedsEnabled = isSectionEnabled('residential_tab_beds');
  const isSupervisorsEnabled = isSectionEnabled('residential_tab_supervisors');

  const visibleTabs = useMemo(() => {
    const list = [];
    if (isBuildingsEnabled) {
      list.push({ id: 'BUILDINGS', label: t('tabs.buildings', 'Residential Buildings'), icon: BuildingOfficeIcon });
    }
    if (isRoomsEnabled) {
      list.push({ id: 'ROOMS', label: t('tabs.rooms', 'Rooms & Quarters'), icon: HomeIcon });
    }
    if (isBedsEnabled) {
      list.push({ id: 'BEDS', label: t('tabs.beds', 'Bed Allocations'), icon: ChecklistIcon });
    }
    if (isSupervisorsEnabled) {
      list.push({ id: 'SUPERVISORS', label: t('tabs.supervisors', 'Supervisors & Wardens'), icon: TeacherIcon });
    }
    return list.length > 0
      ? list
      : [{ id: 'BUILDINGS', label: t('tabs.buildings', 'Residential Buildings'), icon: BuildingOfficeIcon }];
  }, [isBuildingsEnabled, isRoomsEnabled, isBedsEnabled, isSupervisorsEnabled, t]);

  const rawTab = searchParams.get('tab') || 'BUILDINGS';
  const activeTab = visibleTabs.some((tab) => tab.id === rawTab)
    ? rawTab
    : visibleTabs[0]?.id || 'BUILDINGS';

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

  // Initial state hydrates instantaneously from tenant-scoped offline cache
  const initialCache = useMemo(() => readResidentialCache(activeTenantId), [activeTenantId]);
  const [rooms, setRooms] = useState<DormitoryRoom[]>(initialCache?.rooms || []);
  const [buildings, setBuildings] = useState<ResidentialBuilding[]>(initialCache?.buildings || []);
  const [beds, setBeds] = useState<BedAllocation[]>(initialCache?.beds || []);
  const [loading, setLoading] = useState<boolean>(!initialCache);

  const [deletingItem, setDeletingItem] = useState<DeletingItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [editingBed, setEditingBed] = useState<BedAllocation | null>(null);

  const loadData = useCallback(async () => {
    setLoading((prev) => prev || (buildings.length === 0 && rooms.length === 0 && beds.length === 0));
    try {
      const [bldRes, roomRes, bedRes] = await Promise.all([
        getResidentialBuildings(),
        getDormitoryRooms(),
        getBedAllocations(),
      ]);

      const nextBuildings = unwrapApiList<ResidentialBuilding>(bldRes);
      const nextRooms = unwrapApiList<DormitoryRoom>(roomRes);
      const nextBeds = unwrapApiList<BedAllocation>(bedRes);

      setBuildings(nextBuildings);
      setRooms(nextRooms);
      setBeds(nextBeds);

      writeResidentialCache(activeTenantId, {
        buildings: nextBuildings,
        rooms: nextRooms,
        beds: nextBeds,
      });
    } catch {
      const cached = readResidentialCache(activeTenantId);
      if (cached) {
        setBuildings(cached.buildings);
        setRooms(cached.rooms);
        setBeds(cached.beds);
        showToast(t('toasts.offlineCacheNotice', 'Showing cached residential data while offline.'), 'info');
      } else {
        showToast(t('toasts.loadFailed', 'Failed to load residential records.'), 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, showToast, t]);

  useEffect(() => {
    const cached = readResidentialCache(activeTenantId);
    if (cached) {
      setBuildings(cached.buildings);
      setRooms(cached.rooms);
      setBeds(cached.beds);
    }
    void loadData();

    const handleUpdate = () => {
      void loadData();
    };
    window.addEventListener('spr_tenant_changed', handleUpdate);
    window.addEventListener('spr_residential_updated', handleUpdate);
    return () => {
      window.removeEventListener('spr_tenant_changed', handleUpdate);
      window.removeEventListener('spr_residential_updated', handleUpdate);
    };
  }, [activeTenantId, loadData]);

  useGlobalRefreshListener(() => {
    void loadData();
  });

  const handleOpenRoomDrawer = (roomObj: DormitoryRoom | null = null) => {
    openDrawer('dormitory_room', {
      mode: roomObj ? 'edit' : 'add',
      id: roomObj?.id || '',
    });
  };

  const handleOpenBuildingDrawer = (bldObj: ResidentialBuilding | null = null) => {
    openDrawer('residential_building', {
      mode: bldObj ? 'edit' : 'add',
      id: bldObj?.id || '',
    });
  };

  const handleOpenRoomDetails = (roomObj: DormitoryRoom) => {
    openDrawer('room_details', {
      id: roomObj.id,
    });
  };

  useDrawerRegistration(
    'dormitory_room',
    (params: URLSearchParams) => {
      const mode = params.get('mode') || 'add';
      const roomId = params.get('id');
      const found = roomId ? rooms.find((r) => String(r.id) === String(roomId)) : null;

      return {
        title:
          mode === 'add'
            ? t('labels.createRoomDrawer', 'Create Dormitory Room')
            : t('labels.editRoomDrawer', 'Edit: Room {{num}}', { num: found?.room_number || '' }),
        category: t('hubTitle', 'Residential & Quarters'),
        size: 'lg',
        content: (
          <DormitoryRoomDrawer
            key={`dorm_room_${mode}_${roomId || 'new'}`}
            room={found}
            buildings={buildings}
            onSaveSuccess={() => {
              closeDrawer();
              void loadData();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [rooms, buildings, closeDrawer, loadData, t]
  );

  useDrawerRegistration(
    'residential_building',
    (params: URLSearchParams) => {
      const mode = params.get('mode') || 'add';
      const bldId = params.get('id');
      const found = bldId ? buildings.find((b) => String(b.id) === String(bldId)) : null;

      return {
        title:
          mode === 'add'
            ? t('labels.createBuildingDrawer', 'Create Residential Building')
            : t('labels.editBuildingDrawer', 'Edit: {{name}}', { name: found?.name || '' }),
        category: t('hubTitle', 'Residential & Quarters'),
        size: 'md',
        content: (
          <ResidentialBuildingDrawer
            key={`res_building_${mode}_${bldId || 'new'}`}
            building={found}
            onSaveSuccess={() => {
              closeDrawer();
              void loadData();
            }}
            onCancel={closeDrawer}
          />
        ),
      };
    },
    [buildings, closeDrawer, loadData, t]
  );

  useDrawerRegistration(
    'room_details',
    (params: URLSearchParams) => {
      const roomId = params.get('id');
      const found = roomId ? rooms.find((r) => String(r.id) === String(roomId)) : null;

      return {
        title: t('labels.roomDetailsDrawer', 'Room {{num}} Details & Bed Matrix', {
          num: found?.room_number || '',
        }),
        category: t('hubTitle', 'Residential & Quarters'),
        size: 'lg',
        content: (
          <RoomDetailsDrawer
            key={`room_details_${roomId || 'new'}`}
            room={found}
            beds={beds.filter((b) => String(b.room) === String(found?.id))}
            onRefresh={() => {
              void loadData();
            }}
            onEditRoom={(r) => {
              closeDrawer();
              handleOpenRoomDrawer(r);
            }}
            onClose={closeDrawer}
          />
        ),
      };
    },
    [rooms, beds, closeDrawer, loadData, t]
  );

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setIsDeleting(true);
    try {
      if (deletingItem.type === 'ROOM') {
        await deleteDormitoryRoom(deletingItem.id);
        showToast(t('toasts.roomDeleted', 'Room "{{name}}" removed.', { name: deletingItem.name }), 'success');
      } else if (deletingItem.type === 'BUILDING') {
        await deleteResidentialBuilding(deletingItem.id);
        showToast(t('toasts.buildingDeleted', 'Building "{{name}}" removed.', { name: deletingItem.name }), 'success');
      }
      setDeletingItem(null);
      window.dispatchEvent(new CustomEvent('spr_residential_updated'));
      await loadData();
    } catch {
      showToast(t('toasts.deleteFailed', 'Failed to delete item.'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <PageContainer>
      {/* Compact Borderless Tab Switcher Bar (Collapsible big header removed) */}
      <div className="print:hidden flex flex-col @[580px]:flex-row @[580px]:items-center justify-between gap-3 @container">
        <div className="min-w-0 flex-1 overflow-x-auto no-scrollbar">
          <TabSwitcher
            tabs={visibleTabs}
            activeTab={activeTab}
            onChange={setActiveTab}
          />
        </div>

        {(activeTab === 'ROOMS' || activeTab === 'BUILDINGS') && (
          <div className="shrink-0 flex justify-end">
            {activeTab === 'ROOMS' ? (
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={PlusIcon}
                onClick={() => handleOpenRoomDrawer()}
              >
                {t('actions.addRoom', 'Add Room')}
              </CustomButton>
            ) : (
              <CustomButton
                type="button"
                variant="primary"
                size="sm"
                icon={PlusIcon}
                onClick={() => handleOpenBuildingDrawer()}
              >
                {t('actions.addBuilding', 'Add Building')}
              </CustomButton>
            )}
          </div>
        )}
      </div>

      {/* Dynamic Tab Workspaces */}
      {activeTab === 'BUILDINGS' && (
        <ResidentialBuildingsTab
          buildings={buildings}
          rooms={rooms}
          beds={beds}
          loading={loading}
          onOpenBuildingDrawer={handleOpenBuildingDrawer}
          onDeleteBuilding={(b) =>
            setDeletingItem({
              id: b.id,
              name: b.name,
              type: 'BUILDING',
            })
          }
        />
      )}

      {activeTab === 'ROOMS' && (
        <DormitoryRoomsTab
          buildings={buildings}
          rooms={rooms}
          beds={beds}
          loading={loading}
          onOpenRoomDrawer={handleOpenRoomDrawer}
          onOpenRoomDetails={handleOpenRoomDetails}
          onDeleteRoom={(r) =>
            setDeletingItem({
              id: r.id,
              name: t('labels.roomLabelPrefix', 'Room {{num}}', { num: r.room_number }),
              type: 'ROOM',
            })
          }
        />
      )}

      {activeTab === 'BEDS' && (
        <BedAllocationsTab
          beds={beds}
          loading={loading}
          onEditBed={(b) => setEditingBed(b)}
        />
      )}

      {activeTab === 'SUPERVISORS' && (
        <SupervisorsWardensTab
          buildings={buildings}
          rooms={rooms}
          loading={loading}
          onOpenRoomDetails={handleOpenRoomDetails}
          onOpenBuildingDrawer={handleOpenBuildingDrawer}
        />
      )}

      <DeleteImpactModal
        isOpen={Boolean(deletingItem)}
        onClose={() => !isDeleting && setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
        onDirectDelete={handleConfirmDelete}
        title={
          deletingItem?.type === 'ROOM'
            ? t('deleteModal.removeRoomTitle', 'Remove Room')
            : t('deleteModal.removeBuildingTitle', 'Remove Building')
        }
        subtitle={t('deleteModal.subtitle', 'You are about to remove "{{name}}".', {
          name: deletingItem?.name || '',
        })}
        entityName={deletingItem?.name || ''}
        itemName={deletingItem?.name || ''}
        entityType={
          deletingItem?.type === 'ROOM'
            ? t('deleteModal.roomType', 'Dormitory Room')
            : t('deleteModal.buildingType', 'Residential Building')
        }
        itemType={
          deletingItem?.type === 'ROOM'
            ? t('deleteModal.roomType', 'Dormitory Room')
            : t('deleteModal.buildingType', 'Residential Building')
        }
        impactData={null}
        onMigrate={undefined}
        onMigrateOpen={undefined}
        requireAck={false}
        requireNameMatch={false}
        isDeleting={isDeleting}
        confirmButtonText={t('actions.confirmRemoval', 'Confirm Removal')}
        warningMessage={t(
          'deleteModal.warning',
          'Removing this record will unassign all associated bed slots and placements.'
        )}
      />

      {editingBed && (
        <BedAllocationModal
          isOpen={Boolean(editingBed)}
          onClose={() => setEditingBed(null)}
          bed={editingBed}
          onSaveSuccess={() => {
            void loadData();
          }}
        />
      )}
    </PageContainer>
  );
}
