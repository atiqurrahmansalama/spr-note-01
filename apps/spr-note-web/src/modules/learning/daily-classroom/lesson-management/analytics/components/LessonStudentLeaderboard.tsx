import React, { useState } from "react";
import { StudentPerformanceItem } from "../types";
import { AwardIcon, AlertCircleIcon, StarIcon, CheckIcon } from "@/components/ui/Icons";

interface LessonStudentLeaderboardProps {
  topPerformers: StudentPerformanceItem[];
  remedialStudents: StudentPerformanceItem[];
}

export const LessonStudentLeaderboard: React.FC<LessonStudentLeaderboardProps> = ({
  topPerformers,
  remedialStudents,
}) => {
  const [activeTab, setActiveTab] = useState<"top" | "remedial">("top");

  return (
    <div className="theme-bg-surface border-0 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 @container">
      {/* Header with Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl theme-bg-accent-soft theme-accent shrink-0">
            <AwardIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold theme-text-primary truncate">
              Student Performance & Action Spectrum
            </h3>
            <p className="text-[11px] theme-text-secondary truncate">
              Excellence recognitions and students requiring academic support
            </p>
          </div>
        </div>

        {/* Tab Toggle */}
        <div className="flex items-center p-1 rounded-xl theme-bg-app border-0 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab("top")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border-0 ${
              activeTab === "top"
                ? "theme-bg-accent theme-accent-text shadow-xs"
                : "theme-text-secondary hover:theme-text-primary"
            }`}
          >
            Excellence Board ({topPerformers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("remedial")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border-0 ${
              activeTab === "remedial"
                ? "theme-bg-danger text-white shadow-xs"
                : "theme-text-secondary hover:theme-text-primary"
            }`}
          >
            Attention Needed ({remedialStudents.length})
          </button>
        </div>
      </div>

      {/* Content */}
      {activeTab === "top" ? (
        topPerformers.length === 0 ? (
          <div className="py-8 text-center space-y-2 rounded-2xl theme-bg-app">
            <AwardIcon className="w-8 h-8 mx-auto theme-accent opacity-45" />
            <p className="text-xs theme-text-secondary">
              No top evaluations recorded yet for this session.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3 pt-1">
            {topPerformers.map((student, idx) => (
              <div
                key={student.studentId || idx}
                className="theme-bg-app border-0 rounded-2xl p-3.5 transition-all flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-7 h-7 rounded-lg theme-bg-accent-soft theme-accent border-0 font-bold font-mono text-xs flex items-center justify-center shrink-0">
                    #{idx + 1}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold theme-text-primary truncate">
                      {student.studentName}
                    </h4>
                    <span className="text-[10px] font-mono theme-text-secondary block truncate">
                      Roll: {student.rollNumber || "N/A"}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm font-bold font-mono theme-accent">
                    {student.score} / {student.maxScore}
                  </div>
                  <div className="flex items-center justify-end gap-1 text-[10px] theme-text-secondary font-mono">
                    <StarIcon className="w-3 h-3 text-amber-500 inline" />
                    <span>{student.fluencyRating}</span>
                    <span className="opacity-40">·</span>
                    <span>{student.totalMistakes} err</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : remedialStudents.length === 0 ? (
        <div className="py-8 text-center space-y-2 rounded-2xl theme-bg-app">
          <div className="w-8 h-8 mx-auto rounded-full theme-bg-accent-soft theme-accent flex items-center justify-center">
            <CheckIcon className="w-4 h-4" />
          </div>
          <p className="text-xs theme-accent font-semibold">
            All students are meeting or exceeding learning benchmarks!
          </p>
          <p className="text-[11px] theme-text-secondary">
            No students currently flagged for retakes or remedial review.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3 pt-1">
          {remedialStudents.map((student, idx) => (
            <div
              key={student.studentId || idx}
              className="theme-bg-app border-0 rounded-2xl p-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-7 h-7 rounded-lg theme-bg-danger-soft theme-danger border-0 flex items-center justify-center shrink-0">
                  <AlertCircleIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold theme-text-primary truncate">
                    {student.studentName}
                  </h4>
                  <div className="flex items-center gap-2 text-[10px] theme-text-secondary font-mono">
                    <span>Roll: {student.rollNumber || "N/A"}</span>
                    <span className="theme-danger font-semibold uppercase">
                      {student.status.replace("_", " ")}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-sm font-bold font-mono theme-danger">
                  {student.score} / {student.maxScore}
                </div>
                <div className="text-[10px] theme-text-secondary font-mono">
                  {student.totalMistakes} M · {student.totalStucks} S
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
