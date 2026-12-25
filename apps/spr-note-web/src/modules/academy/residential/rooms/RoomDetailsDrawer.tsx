import React, { useState } from 'react';
import CustomButton from '@/components/ui/CustomButton';
import { EditIcon, ChecklistIcon, TeacherIcon, SparklesIcon, CheckIcon } from '@/components/ui/Icons';
import { DrawerContainer } from '@/components/layout';
import { getBranchDisplayName } from '@/utils/localStore';
import { BedAllocationModal } from '../beds';
import { useResidentialTranslation } from '../locales';
import { getBedStatusTone } from '../utils';
import type { DormitoryRoom, BedAllocation } from '@/types/residential';

export interface RoomDetailsDrawerProps {
  room?: DormitoryRoom | null;
  beds?: BedAllocation[];
  onRefresh?: () => void;
  onEditRoom?: (room: DormitoryRoom) => void;
  onClose?: () => void;
}

export default function RoomDetailsDrawer({
  room,
  beds: propBeds = [],
  onRefresh,
  onEditRoom,
}: RoomDetailsDrawerProps) {
  const { t, formatNumber } = useResidentialTranslation();
  const [selectedBedToAssign, setSelectedBedToAssign] = useState<BedAllocation | null>(null);

  if (!room) return null;

  const beds = propBeds.length > 0 ? propBeds : Array.isArray(room.beds) ? room.beds : [];
  const totalCapacity = Number(room.max_capacity) || beds.length || 1;
  const occupiedCount = beds.filter((b) => b.status === 'OCCUPIED').length;
  const vacantCount = Math.max(0, totalCapacity - occupiedCount);
  const occupancyPct = Math.min(100, Math.round((occupiedCount / totalCapacity) * 100));

  return (
    <DrawerContainer padding="none" spacing="normal">
      <div className="space-y-6 text-start pt-2 @container">
        {/* 1. Header Overview */}
        <div className="p-4 rounded-3xl theme-bg-app space-y-3 border-0">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-base font-bold theme-text-primary">
                  {t('labels.roomLabelPrefix', 'Room {{num}}', { num: room.room_number })}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[var(--accent-main)]/15 theme-accent border-0">
                  {t(`roomTypes.${room.room_type}`, room.room_type ? room.room_type.replace(/_/g, ' ') : 'STUDENT DORM')}
                </span>
              </div>
              {room.room_name && (
                <p className="text-xs font-semibold theme-text-secondary truncate">{room.room_name}</p>
              )}
              <p className="hidden @[420px]:block text-[11px] theme-text-secondary">
                {room.building_name || t('labels.mainHall', 'Main Hall')} •{' '}
                {t('labels.floorShort', 'Floor {{num}}', { num: formatNumber(room.floor_number || 1) })} •{' '}
                {getBranchDisplayName(room.branch_name || room.branch) || t('labels.mainCampus', 'Main Campus')}
              </p>
            </div>

            {onEditRoom && (
              <CustomButton
                type="button"
                variant="sub"
                size="icon-sm"
                icon={EditIcon}
                onClick={() => onEditRoom(room)}
                title={t('actions.editRoom', 'Edit Room')}
              />
            )}
          </div>

          <div className="space-y-1.5 pt-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="theme-text-secondary">
                {t('labels.occupancyStatus', 'Occupancy Status')}
              </span>
              <span className="theme-text-primary">
                {t('labels.bedsCount', '{{occ}}/{{cap}} Beds', {
                  occ: formatNumber(occupiedCount),
                  cap: formatNumber(totalCapacity),
                })}{' '}
                ({formatNumber(occupancyPct)}%)
              </span>
            </div>
            <div className="w-full h-2 rounded-full theme-bg-surface overflow-hidden">
              <div
                className="h-full theme-bg-accent rounded-full transition-all duration-300"
                style={{ width: `${occupancyPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] theme-text-secondary">
              <span>{t('labels.vacantCountLabel', '{{count}} Vacant', { count: formatNumber(vacantCount) })}</span>
              <span>{t('labels.occupiedCountLabel', '{{count}} Occupied', { count: formatNumber(occupiedCount) })}</span>
            </div>
          </div>
        </div>

        {/* 2. Key Personnel */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-1">
            <TeacherIcon className="w-4 h-4 theme-accent shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
              {t('labels.supervisorsMentors', 'Supervisors & Mentors')}
            </h4>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-2xl theme-bg-app space-y-1 border-0">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                {t('labels.supervisor', 'Supervisor')}
              </span>
              <span className="text-xs font-bold theme-text-primary block truncate">
                {room.supervisor_name || t('labels.notAssigned', 'Not Assigned')}
              </span>
            </div>
            <div className="p-3 rounded-2xl theme-bg-app space-y-1 border-0">
              <span className="text-[10px] font-bold uppercase tracking-wider theme-text-secondary block">
                {t('labels.prefect', 'Prefect')}
              </span>
              <span className="text-xs font-bold theme-text-primary block truncate">
                {room.prefect_name || t('labels.notAssigned', 'Not Assigned')}
              </span>
            </div>
          </div>
        </div>

        {/* 3. Bed Allocation Matrix */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-1">
            <ChecklistIcon className="w-4 h-4 theme-accent shrink-0" />
            <div className="min-w-0">
              <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
                {t('labels.bedMatrixTitle', 'Bed & Seat Matrix ({{count}})', {
                  count: formatNumber(beds.length),
                })}
              </h4>
              <p className="hidden @[480px]:block text-[11px] theme-text-secondary">
                {t('labels.bedMatrixSubtitle', 'Real-time occupant assignment and bed availability.')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-2.5">
            {beds.map((bed) => {
              const isOccupied = bed.status === 'OCCUPIED';
              return (
                <div
                  key={bed.id}
                  onClick={() => setSelectedBedToAssign(bed)}
                  className={`p-3 rounded-2xl transition cursor-pointer flex items-center justify-between gap-2 select-none border-0 ${
                    isOccupied
                      ? 'bg-[var(--accent-main)]/10 hover:bg-[var(--accent-main)]/15'
                      : 'theme-bg-app hover:theme-bg-elevated/40'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-mono font-bold theme-text-primary">
                        {bed.bed_number}
                      </span>
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded-full border-0 ${getBedStatusTone(
                          bed.status
                        )}`}
                      >
                        {t(`bedStatuses.${bed.status}`, bed.status)}
                      </span>
                    </div>

                    <p className="text-[11px] font-medium theme-text-secondary truncate">
                      {isOccupied
                        ? bed.student_name
                          ? `${bed.student_name}${bed.student_class_name ? ` (${bed.student_class_name})` : ''}`
                          : bed.staff_name || '—'
                        : t('labels.clickToAssign', 'Click to assign occupant')}
                    </p>
                  </div>

                  <CustomButton
                    type="button"
                    variant="sub"
                    size="xs"
                    onClick={(e: React.MouseEvent) => {
                      e.stopPropagation();
                      setSelectedBedToAssign(bed);
                    }}
                  >
                    {isOccupied
                      ? t('actions.manage', 'Manage')
                      : t('actions.assign', 'Assign')}
                  </CustomButton>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. Amenities */}
        {room.amenities && room.amenities.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-1">
              <SparklesIcon className="w-4 h-4 theme-accent shrink-0" />
              <h4 className="text-xs font-bold uppercase tracking-wider theme-text-secondary">
                {t('labels.amenitiesTitle', 'Room Amenities & Facilities')}
              </h4>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {room.amenities.map((a) => (
                <span
                  key={a}
                  className="px-2.5 py-1 rounded-xl text-[11px] font-medium theme-bg-app theme-text-primary inline-flex items-center gap-1 border-0"
                >
                  <CheckIcon className="w-3 h-3 theme-accent shrink-0" />
                  <span>{a}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {selectedBedToAssign && (
          <BedAllocationModal
            isOpen={Boolean(selectedBedToAssign)}
            onClose={() => setSelectedBedToAssign(null)}
            bed={selectedBedToAssign}
            onSaveSuccess={() => {
              onRefresh?.();
            }}
          />
        )}
      </div>
    </DrawerContainer>
  );
}
