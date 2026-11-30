import React from 'react';
import { FaClock, FaComment, FaEdit, FaTrash, FaCheckSquare, FaFire } from 'react-icons/fa';
import { MdCheckCircle, MdPriorityHigh, MdLightbulbOutline } from 'react-icons/md';

const PRIORITY_META = {
  low: { label: 'Низкий', badge: 'bg-slate-500/15 text-slate-600 dark:text-slate-300', bar: 'bg-slate-400' },
  medium: { label: 'Средний', badge: 'bg-blue-500/15 text-blue-600 dark:text-blue-300', bar: 'bg-blue-500' },
  high: { label: 'Высокий', badge: 'bg-orange-500/15 text-orange-600 dark:text-orange-300', bar: 'bg-orange-500' },
  urgent: { label: 'Срочный', badge: 'bg-red-500/15 text-red-600 dark:text-red-300', bar: 'bg-red-500' },
};

const TaskCard = ({ task, participantsMap = {}, onClick, onEdit, onDelete, onDragStart }) => {
  const priority = PRIORITY_META[task.priority] || PRIORITY_META.medium;
  const isClosed = task.status === 'done' || task.status === 'cancelled';
  const isOverdue = !isClosed && (task.is_overdue || (task.deadline && new Date(task.deadline) < new Date()));

  const checklist = Array.isArray(task.checklist) ? task.checklist : [];
  const checklistDone = checklist.filter((item) => item?.done).length;
  const commentsCount = task.comments_count ?? task.comments?.length ?? 0;
  const tags = Array.isArray(task.tags) ? task.tags : [];
  const assignees = Array.isArray(task.assignees) ? task.assignees : [];

  const getTypeIcon = () => {
    if (task.task_type === 'idea') return <MdLightbulbOutline className="w-4 h-4 text-blue-500 shrink-0" />;
    if (task.task_type === 'urgent_task') return <MdPriorityHigh className="w-4 h-4 text-red-500 shrink-0" />;
    return <MdCheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />;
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
      className={`relative overflow-hidden bg-white dark:bg-[#141828] rounded-xl border p-3.5 hover:border-purple-500/70 hover:shadow-md transition-all cursor-grab active:cursor-grabbing group ${
        isOverdue
          ? 'border-red-500/50 dark:border-red-500/40'
          : 'border-gray-200 dark:border-gray-800'
      }`}
    >
      {/* Left priority indicator */}
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${priority.bar}`} />

      {/* Top Row: Type + Priority + Quick Actions */}
      <div className="flex items-center justify-between gap-2 mb-2 pl-1">
        <div className="flex items-center gap-1.5">
          {getTypeIcon()}
          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 ${priority.badge}`}>
            {task.priority === 'urgent' && <FaFire size={9} />}
            {priority.label}
          </span>
        </div>

        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {onEdit && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onEdit(task);
              }}
              className="p-1 rounded-lg text-gray-400 hover:text-purple-500 hover:bg-gray-100 dark:hover:bg-gray-800"
              title="Редактировать"
            >
              <FaEdit size={12} />
            </button>
          )}
          {onDelete && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(task);
              }}
              className="p-1 rounded-lg text-gray-400 hover:text-red-500 hover:bg-gray-100 dark:hover:bg-gray-800"
              title="Удалить"
            >
              <FaTrash size={11} />
            </button>
          )}
        </div>
      </div>

      {/* Title & Description */}
      <h4
        className={`font-semibold text-sm mb-1.5 pl-1 line-clamp-2 ${
          task.status === 'done'
            ? 'line-through text-gray-400 dark:text-gray-500'
            : 'text-gray-900 dark:text-white'
        }`}
      >
        {task.title}
      </h4>

      {task.description && (
        <p className="text-gray-500 dark:text-gray-400 text-xs mb-2.5 pl-1 line-clamp-2">{task.description}</p>
      )}

      {/* Tags */}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2.5 pl-1">
          {tags.slice(0, 3).map((tag, idx) => (
            <span
              key={idx}
              className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-300"
            >
              #{tag}
            </span>
          ))}
          {tags.length > 3 && <span className="text-[10px] text-gray-400">+{tags.length - 3}</span>}
        </div>
      )}

      {/* Checklist mini progress */}
      {checklist.length > 0 && (
        <div className="mb-2.5 pl-1">
          <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 mb-1">
            <span className="flex items-center gap-1">
              <FaCheckSquare size={10} className={checklistDone === checklist.length ? 'text-emerald-500' : ''} />
              Подзадачи
            </span>
            <span>
              {checklistDone}/{checklist.length}
            </span>
          </div>
          <div className="h-1.5 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all"
              style={{ width: `${Math.round((checklistDone / checklist.length) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Footer: Deadline, Hours, Comments, Assignees */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-800/80 pl-1 text-[11px] text-gray-500 dark:text-gray-400">
        <div className="flex items-center gap-2.5 flex-wrap">
          {task.deadline && (
            <span
              className={`flex items-center gap-1 font-medium ${
                isOverdue ? 'text-red-500 font-semibold' : ''
              }`}
              title={isOverdue ? 'Дедлайн просрочен' : 'Дедлайн'}
            >
              <FaClock size={10} />
              {new Date(task.deadline).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}
            </span>
          )}
          {(task.estimated_hours > 0 || task.actual_hours > 0) && (
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800">
              {task.actual_hours || 0}/{task.estimated_hours || 0}ч
            </span>
          )}
          {commentsCount > 0 && (
            <span className="flex items-center gap-1">
              <FaComment size={10} />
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
                  className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#141828] overflow-hidden"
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
              <div className="w-6 h-6 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-[9px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#141828]">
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
