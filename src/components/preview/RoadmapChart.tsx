import React from 'react';
import { Calendar } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { parseScheduleToGroupedTasks } from '../../lib/roadmapScheduleSerializer';

export const RoadmapChart = ({
  schedule = '',
  compact = false,
}: {
  schedule?: string;
  compact?: boolean;
}) => {
  const { t, pick } = useLanguage();
  const months = (t('month_names') || '1월,2월,3월,4월,5월,6월,7월,8월,9월,10월,11월,12월')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  const categories = parseScheduleToGroupedTasks(schedule);
  const categoryNames = Object.keys(categories);

  return (
    <div
      className={`w-full ${
        compact ? 'mt-3' : 'mt-8'
      } bg-[var(--theme-elevated)] rounded-[2px] border border-[var(--theme-border-hairline)] overflow-hidden text-[var(--theme-ink-primary)] font-sans`}
    >
      <div
        className={`${
          compact ? 'px-3.5 py-2.5' : 'p-4 sm:p-5'
        } border-b border-[var(--theme-border-hairline)] flex items-center justify-between gap-2 bg-[var(--theme-stage)]`}
      >
        <h4
          className={`${
            compact ? 'text-xs' : 'text-sm'
          } font-sans font-semibold text-[var(--theme-ink-strong)] tracking-tight flex items-center gap-2`}
        >
          <Calendar size={compact ? 14 : 16} className="text-[var(--theme-seal)] shrink-0" />
          <span>
            {pick({
              ko: '영역별 월간 개발 일정표 (Workstream Gantt)',
              en: 'Workstream Development Timeline (Gantt)',
              ja: '領域別開発スケジュール表 (Gantt)',
              id: 'Linimasa Pengembangan per Alur Kerja (Gantt)',
            })}
          </span>
        </h4>
        <div className="px-2 py-0.5 bg-[var(--theme-canvas)] border border-[var(--theme-border-hairline)] text-[var(--theme-ink-secondary)] rounded-[2px] text-[10px] font-mono font-semibold uppercase tracking-wider shrink-0 tabular-nums">
          {categoryNames.length}{' '}
          {pick({ ko: '영역', en: 'STREAMS', ja: '領域', id: 'ALUR' })}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[var(--theme-stage)]">
              <th
                className={`${
                  compact ? 'px-3 py-2 min-w-[160px]' : 'px-4 py-3 min-w-[200px]'
                } border-b border-r border-[var(--theme-border-hairline)] text-[11px] font-sans font-semibold uppercase tracking-wider text-[var(--theme-ink-secondary)]`}
              >
                {pick({
                  ko: '영역 · 태스크 (담당)',
                  en: 'WORKSTREAM · TASK (DRI)',
                  ja: '領域・タスク (担当)',
                  id: 'ALUR · TUGAS (DRI)',
                })}
              </th>
              {months.map((m, i) => (
                <th
                  key={i}
                  className={`${
                    compact ? 'px-1 py-2 text-[9px]' : 'px-2 py-3 text-[10px]'
                  } border-b border-r border-[var(--theme-border-hairline)] font-mono font-semibold uppercase tracking-wider text-[var(--theme-ink-secondary)] text-center tabular-nums`}
                >
                  {m}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {categoryNames.length === 0 ? (
              <tr>
                <td
                  colSpan={months.length + 1}
                  className={`${
                    compact ? 'p-5' : 'p-8'
                  } text-center text-xs text-[var(--theme-ink-secondary)] font-sans`}
                >
                  {pick({
                    ko: '기획서에 등록된 영역별 개발 일정 데이터가 없습니다.',
                    en: 'No workstream schedule data found in the specification.',
                    ja: '仕様書に登録された開発スケジュールデータがありません。',
                    id: 'Tidak ada data jadwal alur kerja dalam spesifikasi.',
                  })}
                </td>
              </tr>
            ) : (
              categoryNames.map((cat, catIdx) => {
                const tasks = categories[cat];
                return (
                  <React.Fragment key={`cat-${catIdx}`}>
                    <tr className="bg-[var(--theme-stage)]/70 border-b border-[var(--theme-border-hairline)]">
                      <td
                        colSpan={months.length + 1}
                        className={`${
                          compact ? 'px-3 py-1.5 text-[11px]' : 'px-4 py-2 text-xs'
                        } font-bold text-[var(--theme-ink-strong)] tracking-tight`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span>{cat}</span>
                          <span className="font-mono text-[10px] font-normal text-[var(--theme-ink-muted)] tabular-nums">
                            {tasks.length}{' '}
                            {pick({ ko: '항목', en: 'items', ja: '項目', id: 'item' })}
                          </span>
                        </div>
                      </td>
                    </tr>
                    {tasks.map((task, taskIdx) => (
                      <tr
                        key={`${catIdx}-${taskIdx}`}
                        className="border-b border-[var(--theme-border-hairline)] hover:bg-[var(--theme-stage)]/50 transition-colors"
                      >
                        <td
                          className={`${
                            compact ? 'px-3 py-2' : 'px-4 py-2.5'
                          } border-r border-[var(--theme-border-hairline)]`}
                        >
                          <div
                            className={`font-sans font-semibold ${
                              compact ? 'text-[11px] max-w-[165px]' : 'text-xs max-w-[205px]'
                            } text-[var(--theme-ink-strong)] truncate`}
                            title={task.name}
                          >
                            {task.name}
                          </div>
                          <div className="text-[10px] font-mono text-[var(--theme-ink-secondary)] mt-0.5 truncate">
                            DRI: {task.owner}
                          </div>
                        </td>
                        {months.map((_, mIdx) => {
                          const isActive = mIdx >= task.startMonth && mIdx <= task.endMonth;
                          const isStart = mIdx === task.startMonth;
                          const isEnd = mIdx === task.endMonth;
                          return (
                            <td
                              key={mIdx}
                              className="p-1 border-r border-[var(--theme-border-hairline)]/60 text-center relative"
                            >
                              {isActive && (
                                <div
                                  className={`${
                                    compact ? 'h-4' : 'h-5'
                                  } flex items-center justify-center text-[9px] font-sans font-medium transition-all ${
                                    isStart ? 'rounded-l-[2px]' : ''
                                  } ${isEnd ? 'rounded-r-[2px]' : ''} ${
                                    catIdx % 2 === 0
                                      ? 'bg-[var(--theme-active-bg)] text-[var(--theme-active-text)] font-semibold'
                                      : 'bg-[var(--theme-subtle)] text-[var(--theme-ink-strong)] border border-[var(--theme-border-strong)]'
                                  }`}
                                  title={`${cat}: ${task.name} (${task.startMonth + 1}월–${task.endMonth + 1}월 · ${task.owner})`}
                                >
                                  {isStart && (
                                    <span className="truncate px-1 text-[9px]">{task.name}</span>
                                  )}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default RoadmapChart;
