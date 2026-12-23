import React from "react";
import { PeriodSlotRoutineItem } from "../types";
import { ClockIcon, CheckCircleIcon } from "@/components/ui/Icons";

interface PeriodRoutineMatrixProps {
  periodRoutines: PeriodSlotRoutineItem[];
}

export const PeriodRoutineMatrix: React.FC<PeriodRoutineMatrixProps> = ({
  periodRoutines,
}) => {
  return (
    <div className="theme-bg-surface border-0 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 @container">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl theme-bg-accent-soft theme-accent shrink-0">
            <ClockIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold theme-text-primary truncate">
              Period Routine & Delivery Matrix
            </h3>
            <p className="text-[11px] theme-text-secondary truncate">
              Slot-by-slot status of teacher delivery and classroom evaluation
            </p>
          </div>
        </div>
      </div>

      {/* Routine Slots Grid */}
      <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[840px]:grid-cols-4 gap-3 pt-1">
        {periodRoutines.map((slot) => (
          <div
            key={slot.periodSlot}
            className={`rounded-2xl p-3.5 border-0 transition-all space-y-2.5 flex flex-col justify-between ${
              slot.isAssigned
                ? "theme-bg-app shadow-2xs"
                : "theme-bg-app/60 opacity-75"
            }`}
          >
            {/* Top: Slot name and badge */}
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-xs font-bold font-mono theme-text-primary truncate">
                {slot.periodName}
              </span>
              {slot.isAssigned ? (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border-0 flex items-center gap-1 shrink-0">
                  <CheckCircleIcon className="w-3 h-3" />
                  Assigned
                </span>
              ) : (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full theme-bg-surface theme-text-secondary border-0 shrink-0">
                  Unscheduled
                </span>
              )}
            </div>

            {/* Time */}
            <span className="text-[10px] font-mono theme-text-secondary block">
              {slot.timeRange}
            </span>

            {/* Middle: Content details */}
            <div className="pt-1.5 space-y-1">
              {slot.isAssigned ? (
                <>
                  <div className="text-xs font-semibold theme-text-primary truncate">
                    {slot.bookName || slot.subjectName || slot.lessonTitle || "Lesson Covered"}
                  </div>
                  <div className="text-[10px] theme-text-secondary truncate">
                    Teacher: {slot.teacherName || "Assigned Faculty"}
                  </div>
                </>
              ) : (
                <div className="text-xs theme-text-muted italic py-0.5">
                  No lesson planned
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
