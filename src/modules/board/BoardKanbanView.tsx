import React from 'react';
import { BoardStoryCard } from './BoardStoryCard';
import { KANBAN_PIPELINE_COLUMNS, resolveStoryPipelineStage } from './boardFormatters';
import { Story } from '../../types';

interface BoardKanbanViewProps {
  stories: Story[];
  onStoryClick: (story: Story) => void;
}

export const BoardKanbanView: React.FC<BoardKanbanViewProps> = ({ stories, onStoryClick }) => {
  return (
    <div data-container="board-kanban" className="overflow-x-auto pb-4">
      <div className="grid grid-cols-7 min-w-[1680px] gap-3 items-start">
        {KANBAN_PIPELINE_COLUMNS.map((col) => {
          const colStories = stories.filter((s) => resolveStoryPipelineStage(s) === col.id);

          return (
            <div
              key={col.id}
              data-container={col.containerName}
              className={`flex flex-col rounded-xl p-3 min-h-[500px] border ${col.columnBgClass}`}
            >
              {/* Column Header */}
              <div className={`flex items-center justify-between pb-2.5 mb-3 border-b-2 ${col.borderClass}`}>
                <div className="flex items-center gap-1.5 min-w-0">
                  {col.dotClass && (
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${col.dotClass}`} />
                  )}
                  <span className="text-xs font-bold uppercase text-slate-700 tracking-wider truncate">
                    {col.label}
                  </span>
                </div>
                <span
                  className={`flex h-5 min-w-[20px] px-1.5 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${col.countBadgeClass}`}
                >
                  {colStories.length}
                </span>
              </div>

              {/* Stories Cards */}
              <div className="space-y-3 overflow-y-auto">
                {colStories.map((story) => (
                  <BoardStoryCard
                    key={story.id}
                    story={story}
                    onClick={() => onStoryClick(story)}
                  />
                ))}

                {colStories.length === 0 && (
                  <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg bg-white/40">
                    Sin historias
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
