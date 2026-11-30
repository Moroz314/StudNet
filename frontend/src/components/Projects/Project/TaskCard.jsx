import React from 'react';
import { FiClock, FiMessageSquare, FiEdit2, FiTrash2, FiCheckSquare, FiAlertCircle, FiBookmark, FiCheckCircle } from 'react-icons/fi';

const PRIORITY_META = {
  low: { label: 'Низкий', badge: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20', bar: 'bg-zinc-400' },
  medium: { label: 'Средний', badge: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20', bar: 'bg-blue-500' },
  high: { label: 'Высокий', badge: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20', bar: 'bg-amber-500' },
  urgent: { label: 'Срочный', badge: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20', bar: 'bg-red-500' },
};

const TaskCard = ({
  task,
  participantsMap = {},
  columns = [],
  onClick,
  onEdit,
  onDelete,
  onStatusChange,
  onDragStart,
}) => {
  const priority = PRIORITY_META[task.priority] || PRIORITY_META.medium;
  const isClosed = task.status === 'done' || task.status === 'cancelled';
  const isOverdue = !isClosed && (task.is_overdue || (task.deadline && new Date(task.deadline) < new Date()));

  const checklist = Array.isArray(task.checklist) ? task.checklist : [];
  const checklistDone = checklist.filter((item) => item?.done).length;
  const commentsCount = task.comments_count ?? task.comments?.length ?? 0;
  const tags = Array.isArray(task.tags) ? task.tags : [];
  const assignees = Array.isArray(task.assignees) ? task.assignees : [];

  const getTypeIcon = () => {
    if (task.task_type === 'idea') return <FiBookmark className="w-3.5 h-3.5 text-blue-500 shrink-0" />;
    if (task.task_type === 'urgent_task') return <FiAlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />;
    return <FiCheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
  };

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', String(task.id));
        e.dataTransfer.effectAllowed = 'move';
        onDragStart?.(task);
      }}
      onClick={onClick}
      className={`relative overflow-hidden bg-white dark:bg-[#111114] rounded-xl border p-3.5 hover:border-violet-500/60 transition-colors cursor-pointer md:cursor-grab md:active:cursor-grabbing group ${
        isOverdue ? 'border-red-500/50 dark:border-red-500/40' : 'border-zinc-200 dark:border-zinc-800'
      }`}
    >
      {/* Left priority indicator */}
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${priority.bar}`} />

      {/* Top Row: Type + Priority + Quick Actions */}
      <div className="flex items-center justify-between gap-2 mb-2 pl-1">
        <div className="flex items-center gap-1.5">
          {getTypeIcon()}
          <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${priority.badge}`}>
            {priority.label}
          </span>
        </div>

        <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
          {onEdit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(task);
              }}
              className="p-1.5 rounded-md text-zinc-400 hover:text-violet-600 dark:hover:text-violet-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              title="Редактировать"
            >
              <FiEdit2 size={13} />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(task);
              }}
              className="p-1.5 rounded-md text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              title="Удалить"
            >
              <FiTrash2 size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Title & Description */}
      <h4
        className={`font-semibold text-sm mb-1.5 pl-1 line-clamp-2 ${
          task.status === 'done'
            ? 'line-through text-zinc-400 dark:text-zinc-500'
            : 'text-zinc-900 dark:text-zinc-100'
        }`}
      >
        {task.title}
      </h4>

      {task.description && (
        <p className="text-zinc-500 dark:text-zinc-400 text-xs mb-2.5 pl-1 line-clamp-2">{task.description}</p>
      )}

      {/* Tags */}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2.5 pl-1">
          {tags.slice(0, 3).map((tag, idx) => (
            <span
              key={idx}
              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#18181b] text-zinc-600 dark:text-zinc-400"
            >
              #{tag}
            </span>
          ))}
          {tags.length > 3 && <span className="text-[10px] text-zinc-400">+{tags.length - 3}</span>}
        </div>
      )}

      {/* Checklist mini progress */}
      {checklist.length > 0 && (
        <div className="mb-2.5 pl-1">
          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 mb-1 tabular-nums">
            <span className="flex items-center gap-1">
              <FiCheckSquare size={11} className={checklistDone === checklist.length ? 'text-emerald-500' : ''} />
              Подзадачи
            </span>
            <span className="font-mono">
              {checklistDone}/{checklist.length}
            </span>
          </div>
          <div className="h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all"
              style={{ width: `${Math.round((checklistDone / checklist.length) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Mobile One-Tap Status Switcher (replaces HTML5 Drag-and-Drop on touch screens) */}
      {onStatusChange && columns.length > 0 && (
        <div className="md:hidden mb-2.5 pl-1" onClick={(e) => e.stopPropagation()}>
          <label className="sr-only">Переместить статус</label>
          <select
            value={task.status}
            onChange={(e) => onStatusChange(task, e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 outline-none focus:border-violet-500"
          >
            {columns.map((c) => (
              <option key={c.id} value={c.id}>
                Статус: {c.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Footer: Deadline, Hours, Comments, Assignees */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800 pl-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
        <div className="flex items-center gap-2.5 flex-wrap">
          {task.deadline && (
            <span
              className={`flex items-center gap-1 font-mono text-[10px] ${
                isOverdue ? 'text-red-500 font-semibold' : ''
              }`}
              title={isOverdue ? 'Дедлайн просрочен' : 'Дедлайн'}
            >
              <FiClock size={10} />
              {new Date(task.deadline).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}
            </span>
          )}
          {(task.estimated_hours > 0 || task.actual_hours > 0) && (
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#18181b]">
              {task.actual_hours || 0}/{task.estimated_hours || 0}ч
            </span>
          )}
          {commentsCount > 0 && (
            <span className="flex items-center gap-1 font-mono text-[10px]">
              <FiMessageSquare size={10} />
              {commentsCount}
            </span>
          )}
        </div>

        {/* Assignees Avatar Stack */}
        {assignees.length > 0 && (
          <div className="flex items-center -space-x-1.5 shrink-0">
            {assignees.slice(0, 3).map((uid) => {
              const p = participantsMap[uid];
              const label = p
                ? [p.name, p.lastname].filter(Boolean).join(' ') || p.username
                : `ID ${uid}`;
              const initials = label.slice(0, 2).toUpperCase();
              return (
                <div
                  key={uid}
                  title={label}
                  className="w-6 h-6 rounded-full bg-zinc-900 dark:bg-violet-600/30 text-white dark:text-violet-200 text-[9px] font-semibold flex items-center justify-center ring-2 ring-white dark:ring-[#111114] overflow-hidden"
                >
                  {p?.avatar_url ? (
                    <img src={p.avatar_url} alt={label} className="w-full h-full object-cover" />
                  ) : (
                    initials
                  )}
                </div>
              );
            })}
            {assignees.length > 3 && (
              <div className="w-6 h-6 rounded-full bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-[9px] font-semibold flex items-center justify-center ring-2 ring-white dark:ring-[#111114]">
                +{assignees.length - 3}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default TaskCard;
