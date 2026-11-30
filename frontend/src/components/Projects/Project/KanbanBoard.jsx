import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  FaPlus,
  FaPaperclip,
  FaTrash,
  FaEdit,
  FaCheck,
  FaSearch,
  FaTable,
  FaColumns,
  FaPlay,
  FaPause,
  FaClock,
  FaCheckSquare,
  FaRegSquare,
  FaDownload,
  FaUserCheck,
  FaExclamationCircle,
} from 'react-icons/fa';
import { FiX } from 'react-icons/fi';
import TaskCard from './TaskCard';
import {
  createTask,
  updateTask,
  deleteTask,
  fetchTasks,
  fetchTask,
  fetchTaskComments,
  addTaskComment,
  updateTaskComment,
  deleteTaskComment,
  clearTaskComments,
} from '../../../store/slices/projects';
import { filesAPI, normalizeAssetUrl, formatApiError } from '../../../services/api';

const COLUMNS = [
  { id: 'idea', title: 'Идеи', dot: 'bg-blue-500', bg: 'bg-blue-500/5 border-blue-500/20' },
  { id: 'todo', title: 'К выполнению', dot: 'bg-amber-500', bg: 'bg-amber-500/5 border-amber-500/20' },
  { id: 'in_progress', title: 'В работе', dot: 'bg-purple-500', bg: 'bg-purple-500/5 border-purple-500/20' },
  { id: 'review', title: 'На проверке', dot: 'bg-orange-500', bg: 'bg-orange-500/5 border-orange-500/20' },
  { id: 'done', title: 'Готово', dot: 'bg-emerald-500', bg: 'bg-emerald-500/5 border-emerald-500/20' },
  { id: 'cancelled', title: 'Отменено', dot: 'bg-red-500', bg: 'bg-red-500/5 border-red-500/20' },
];

const PRIORITY_LABELS = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
  urgent: 'Срочный',
};

function toLocalDatetimeInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const KanbanBoard = ({ tasks = [], workspaceId, projectId, participants = [] }) => {
  const dispatch = useDispatch();
  const { currentTask, taskComments, taskCommentsLoading } = useSelector((state) => state.projects);
  const { profile } = useSelector((state) => state.profile);
  const myUserId = profile?.user_id || profile?.id;

  const [viewMode, setViewMode] = useState('kanban'); // kanban | table
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [showCancelledCol, setShowCancelledCol] = useState(false);

  // Drag-and-drop state
  const [draggingTaskId, setDraggingTaskId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [savingTask, setSavingTask] = useState(false);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    id: null,
    title: '',
    description: '',
    task_type: 'task',
    priority: 'medium',
    status: 'todo',
    deadline: '',
    estimated_hours: '',
    actual_hours: '',
    assignees: [],
    tagsText: '',
    checklist: [],
  });
  const [newSubtaskInput, setNewSubtaskInput] = useState('');

  // Detail modal state
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [detailNewCheckItem, setDetailNewCheckItem] = useState('');
  const [commentText, setCommentText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);

  // Live Task Timer
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    if (timerRunning) {
      timerRef.current = setInterval(() => setTimerSeconds((s) => s + 1), 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timerRunning]);

  const participantsMap = useMemo(() => {
    const map = {};
    (participants || []).forEach((p) => {
      if (p?.user_id != null) map[p.user_id] = p;
    });
    return map;
  }, [participants]);

  const getParticipantName = (uid) => {
    const p = participantsMap[uid];
    if (!p) return `Участник #${uid}`;
    return [p.name, p.lastname].filter(Boolean).join(' ') || p.username || `ID ${uid}`;
  };

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (tasks || []).filter((t) => {
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (assigneeFilter === 'me' && !(t.assignees || []).includes(myUserId)) return false;
      if (assigneeFilter !== 'all' && assigneeFilter !== 'me' && !(t.assignees || []).includes(Number(assigneeFilter)))
        return false;
      if (onlyOverdue) {
        const closed = t.status === 'done' || t.status === 'cancelled';
        const over = !closed && (t.is_overdue || (t.deadline && new Date(t.deadline) < new Date()));
        if (!over) return false;
      }
      if (q) {
        const hit =
          (t.title || '').toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          (t.tags || []).some((tg) => tg.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [tasks, search, priorityFilter, assigneeFilter, onlyOverdue, myUserId]);

  const visibleColumns = useMemo(
    () => (showCancelledCol ? COLUMNS : COLUMNS.filter((c) => c.id !== 'cancelled')),
    [showCancelledCol]
  );

  const selectedTask = useMemo(() => {
    if (!selectedTaskId) return null;
    if (currentTask && String(currentTask.id) === String(selectedTaskId)) return currentTask;
    return tasks.find((t) => String(t.id) === String(selectedTaskId)) || null;
  }, [selectedTaskId, currentTask, tasks]);

  // Open create form
  const openCreateModal = (defaultStatus = 'todo') => {
    setFormError('');
    setNewSubtaskInput('');
    setFormData({
      id: null,
      title: '',
      description: '',
      task_type: defaultStatus === 'idea' ? 'idea' : 'task',
      priority: 'medium',
      status: defaultStatus,
      deadline: '',
      estimated_hours: '',
      actual_hours: '',
      assignees: [],
      tagsText: '',
      checklist: [],
    });
    setIsFormOpen(true);
  };

  const openEditModal = (task) => {
    setFormError('');
    setNewSubtaskInput('');
    setFormData({
      id: task.id,
      title: task.title || '',
      description: task.description || '',
      task_type: task.task_type || 'task',
      priority: task.priority || 'medium',
      status: task.status || 'todo',
      deadline: toLocalDatetimeInput(task.deadline),
      estimated_hours: task.estimated_hours ?? '',
      actual_hours: task.actual_hours ?? '',
      assignees: Array.isArray(task.assignees) ? [...task.assignees] : [],
      tagsText: Array.isArray(task.tags) ? task.tags.join(', ') : '',
      checklist: Array.isArray(task.checklist) ? task.checklist.map((c) => ({ ...c })) : [],
    });
    setIsFormOpen(true);
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    if (!formData.title.trim() || savingTask) return;
    if (formData.task_type === 'urgent_task' && !formData.deadline) {
      setFormError('Для срочной задачи обязательно укажите дедлайн');
      return;
    }

    setSavingTask(true);
    setFormError('');

    const tags = formData.tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      title: formData.title.trim(),
      description: formData.description.trim() || null,
      task_type: formData.task_type,
      priority: formData.priority,
      status: formData.status,
      deadline: formData.deadline ? new Date(formData.deadline).toISOString() : null,
      estimated_hours: formData.estimated_hours !== '' ? Number(formData.estimated_hours) : null,
      assignees: formData.assignees,
      tags,
      checklist: formData.checklist,
    };
    if (formData.id && formData.actual_hours !== '') {
      payload.actual_hours = Number(formData.actual_hours);
    }

    try {
      if (formData.id) {
        await dispatch(
          updateTask({ projectId, workspaceId, taskId: formData.id, taskData: payload })
        ).unwrap();
      } else {
        await dispatch(createTask({ projectId, workspaceId, taskData: payload })).unwrap();
      }
      dispatch(fetchTasks({ projectId, workspaceId, params: {} }));
      setIsFormOpen(false);
    } catch (err) {
      setFormError(formatApiError(err));
    } finally {
      setSavingTask(false);
    }
  };

  const handleDeleteTask = async (task) => {
    if (!task?.id || !window.confirm(`Удалить задачу «${task.title}»?`)) return;
    try {
      await dispatch(deleteTask({ projectId, workspaceId, taskId: task.id })).unwrap();
      if (String(selectedTaskId) === String(task.id)) {
        setSelectedTaskId(null);
      }
    } catch (err) {
      console.error('Delete task failed:', err);
    }
  };

  // Drag & Drop handlers
  const handleDropOnColumn = async (e, targetStatus) => {
    e.preventDefault();
    setDragOverCol(null);
    const taskId = e.dataTransfer.getData('text/plain') || draggingTaskId;
    setDraggingTaskId(null);
    if (!taskId) return;
    const task = tasks.find((t) => String(t.id) === String(taskId));
    if (!task || task.status === targetStatus) return;

    try {
      await dispatch(
        updateTask({
          projectId,
          workspaceId,
          taskId: task.id,
          taskData: { status: targetStatus },
        })
      ).unwrap();
    } catch (err) {
      console.error('Move task failed:', err);
    }
  };

  // Open Detail Modal
  const handleOpenTaskDetail = async (task) => {
    setSelectedTaskId(task.id);
    setCommentText('');
    setAttachedFiles([]);
    setEditingCommentId(null);
    setTimerRunning(false);
    setTimerSeconds(0);
    dispatch(clearTaskComments());
    try {
      await dispatch(fetchTask({ projectId, workspaceId, taskId: task.id }));
      await dispatch(fetchTaskComments({ projectId, workspaceId, taskId: task.id, limit: 50, offset: 0 }));
    } catch (err) {
      console.error(err);
    }
  };

  // Live Checklist toggle/add/delete in Detail view
  const handleUpdateChecklist = async (nextChecklist) => {
    if (!selectedTask) return;
    try {
      await dispatch(
        updateTask({
          projectId,
          workspaceId,
          taskId: selectedTask.id,
          taskData: { checklist: nextChecklist },
        })
      ).unwrap();
    } catch (err) {
      console.error('Checklist update failed:', err);
    }
  };

  const handleLogTimer = async () => {
    if (!selectedTask || timerSeconds < 60) return;
    const addHours = Math.max(1, Math.round(timerSeconds / 3600));
    const nextHours = (selectedTask.actual_hours || 0) + addHours;
    setTimerRunning(false);
    setTimerSeconds(0);
    try {
      await dispatch(
        updateTask({
          projectId,
          workspaceId,
          taskId: selectedTask.id,
          taskData: { actual_hours: nextHours },
        })
      ).unwrap();
    } catch (err) {
      console.error('Log hours failed:', err);
    }
  };

  // Comment attachments (FIXED: uploads as task_attachment!)
  const handleCommentFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setUploadingAttachment(true);
    try {
      for (const file of files) {
        const { data } = await filesAPI.uploadFile(file, 'task_attachment');
        if (data?.file_id) {
          setAttachedFiles((prev) => [
            ...prev,
            { id: data.file_id, name: data.original_filename || file.name },
          ]);
        }
      }
    } catch (err) {
      console.error('Attachment upload failed:', err);
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleSendComment = async (e) => {
    e.preventDefault();
    if (!selectedTask || (!commentText.trim() && attachedFiles.length === 0) || sendingComment) return;
    setSendingComment(true);
    try {
      await dispatch(
        addTaskComment({
          projectId,
          workspaceId,
          taskId: selectedTask.id,
          commentData: {
            content: commentText.trim() || '📎 Вложение',
            file_ids: attachedFiles.map((f) => f.id),
          },
        })
      ).unwrap();
      setCommentText('');
      setAttachedFiles([]);
      dispatch(fetchTasks({ projectId, workspaceId, params: {} }));
    } catch (err) {
      console.error('Add comment failed:', err);
    } finally {
      setSendingComment(false);
    }
  };

  const handleSaveCommentEdit = async (commentId) => {
    if (!editingCommentText.trim()) return;
    try {
      await dispatch(
        updateTaskComment({
          projectId,
          workspaceId,
          commentId,
          commentData: { content: editingCommentText.trim() },
        })
      ).unwrap();
      setEditingCommentId(null);
      setEditingCommentText('');
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!window.confirm('Удалить комментарий?')) return;
    try {
      await dispatch(deleteTaskComment({ projectId, workspaceId, commentId })).unwrap();
      dispatch(fetchTasks({ projectId, workspaceId, params: {} }));
    } catch (err) {
      console.error(err);
    }
  };

  const formatTimer = (sec) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-4">
      {/* Toolbar: Search, Filters, View Switcher, Create Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800 rounded-2xl p-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск задач или #тегов..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-white outline-none focus:border-purple-500"
            />
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-800 dark:text-gray-200 outline-none"
          >
            <option value="all">Все приоритеты</option>
            <option value="urgent">Срочный</option>
            <option value="high">Высокий</option>
            <option value="medium">Средний</option>
            <option value="low">Низкий</option>
          </select>

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-800 dark:text-gray-200 outline-none"
          >
            <option value="all">Все исполнители</option>
            {myUserId && <option value="me">Только мои</option>}
            {participants.map((p) => (
              <option key={p.user_id} value={p.user_id}>
                {[p.name, p.lastname].filter(Boolean).join(' ') || p.username}
              </option>
            ))}
          </select>

          <button
            onClick={() => setOnlyOverdue((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1 transition-colors ${
              onlyOverdue
                ? 'bg-red-500/15 border-red-500/40 text-red-500'
                : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
            }`}
          >
            <FaExclamationCircle size={11} /> Просроченные
          </button>

          <button
            onClick={() => setShowCancelledCol((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              showCancelledCol
                ? 'bg-purple-500/15 border-purple-500/40 text-purple-600 dark:text-purple-300'
                : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500'
            }`}
          >
            {showCancelledCol ? 'Скрыть отменённые' : 'Показать отменённые'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-xl p-0.5">
            <button
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-purple-600 text-purple-600 dark:text-white shadow-sm'
                  : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              <FaColumns size={12} /> Канбан
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-purple-600 text-purple-600 dark:text-white shadow-sm'
                  : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              <FaTable size={12} /> Таблица
            </button>
          </div>

          <button
            onClick={() => openCreateModal('todo')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-sm"
          >
            <FaPlus size={11} /> Новая задача
          </button>
        </div>
      </div>

      {/* KANBAN BOARD VIEW */}
      {viewMode === 'kanban' ? (
        <div className="flex gap-4 overflow-x-auto pb-4 items-start">
          {visibleColumns.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            const isOver = dragOverCol === col.id;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.id);
                }}
                onDragLeave={() => setDragOverCol((cur) => (cur === col.id ? null : cur))}
                onDrop={(e) => handleDropOnColumn(e, col.id)}
                className={`w-[290px] sm:w-[305px] shrink-0 rounded-2xl border p-3 transition-all ${
                  isOver
                    ? 'border-purple-500 bg-purple-500/10 ring-2 ring-purple-500/30'
                    : `bg-gray-50/90 dark:bg-[#0f1322] border-gray-200 dark:border-gray-800`
                }`}
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${col.dot}`} />
                    <h4 className="font-bold text-xs uppercase tracking-wide text-gray-800 dark:text-gray-200">
                      {col.title}
                    </h4>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-200/80 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
                      {colTasks.length}
                    </span>
                  </div>
                  <button
                    onClick={() => openCreateModal(col.id)}
                    className="p-1 rounded-lg text-gray-400 hover:text-purple-500 hover:bg-gray-200/60 dark:hover:bg-gray-800"
                    title={`Добавить задачу в «${col.title}»`}
                  >
                    <FaPlus size={11} />
                  </button>
                </div>

                <div className="space-y-2.5 min-h-[140px]">
                  {colTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      participantsMap={participantsMap}
                      onDragStart={(t) => setDraggingTaskId(t.id)}
                      onClick={() => handleOpenTaskDetail(task)}
                      onEdit={() => openEditModal(task)}
                      onDelete={() => handleDeleteTask(task)}
                    />
                  ))}
                  {colTasks.length === 0 && (
                    <div className="py-8 text-center text-xs text-gray-400 dark:text-gray-600 border border-dashed border-gray-300 dark:border-gray-800 rounded-xl">
                      Перетащите задачу сюда
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW */
        <div className="rounded-2xl overflow-hidden bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#111524] text-xs uppercase text-gray-500">
                  <th className="py-3 px-4">Задача</th>
                  <th className="py-3 px-4">Статус</th>
                  <th className="py-3 px-4">Приоритет</th>
                  <th className="py-3 px-4">Исполнители</th>
                  <th className="py-3 px-4">Дедлайн</th>
                  <th className="py-3 px-4">Часы</th>
                  <th className="py-3 px-4 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {filteredTasks.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => handleOpenTaskDetail(t)}
                    className="hover:bg-gray-50 dark:hover:bg-gray-800/40 cursor-pointer"
                  >
                    <td className="py-3 px-4 font-medium text-gray-900 dark:text-white max-w-xs truncate">
                      {t.title}
                    </td>
                    <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={t.status}
                        onChange={(e) =>
                          dispatch(
                            updateTask({
                              projectId,
                              workspaceId,
                              taskId: t.id,
                              taskData: { status: e.target.value },
                            })
                          )
                        }
                        className="text-xs px-2 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 outline-none"
                      >
                        {COLUMNS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 text-xs">{PRIORITY_LABELS[t.priority] || t.priority}</td>
                    <td className="py-3 px-4 text-xs text-gray-500">
                      {(t.assignees || []).length > 0
                        ? t.assignees.map((id) => getParticipantName(id)).join(', ')
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-gray-500">
                      {t.deadline ? new Date(t.deadline).toLocaleDateString('ru-RU') : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-gray-500">
                      {t.actual_hours || 0}/{t.estimated_hours || 0}ч
                    </td>
                    <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => openEditModal(t)}
                        className="p-1.5 text-gray-400 hover:text-purple-500"
                      >
                        <FaEdit size={13} />
                      </button>
                      <button
                        onClick={() => handleDeleteTask(t)}
                        className="p-1.5 text-gray-400 hover:text-red-500 ml-1"
                      >
                        <FaTrash size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredTasks.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-gray-500 text-sm">
                      Задач по выбранным фильтрам не найдено
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE / EDIT TASK MODAL */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                {formData.id ? 'Редактировать задачу' : 'Новая задача'}
              </h3>
              <button onClick={() => setIsFormOpen(false)} className="text-gray-400 hover:text-gray-600">
                <FiX size={20} />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveTask} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Название *</label>
                <input
                  required
                  value={formData.title}
                  onChange={(e) => setFormData((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Например: Сверстать адаптивный профиль"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Описание</label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Подробности, критерии готовности..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Статус</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData((p) => ({ ...p, status: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  >
                    {COLUMNS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Приоритет</label>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData((p) => ({ ...p, priority: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  >
                    <option value="low">Низкий</option>
                    <option value="medium">Средний</option>
                    <option value="high">Высокий</option>
                    <option value="urgent">Срочный</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Тип</label>
                  <select
                    value={formData.task_type}
                    onChange={(e) => setFormData((p) => ({ ...p, task_type: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  >
                    <option value="task">Задача</option>
                    <option value="urgent_task">Срочная задача</option>
                    <option value="idea">Идея</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Дедлайн</label>
                  <input
                    type="datetime-local"
                    value={formData.deadline}
                    onChange={(e) => setFormData((p) => ({ ...p, deadline: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Оценка (ч)</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.estimated_hours}
                    onChange={(e) => setFormData((p) => ({ ...p, estimated_hours: e.target.value }))}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  />
                </div>
                {formData.id && (
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Факт (ч)</label>
                    <input
                      type="number"
                      min={0}
                      value={formData.actual_hours}
                      onChange={(e) => setFormData((p) => ({ ...p, actual_hours: e.target.value }))}
                      placeholder="0"
                      className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Tags */}
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                  Теги (через запятую)
                </label>
                <input
                  value={formData.tagsText}
                  onChange={(e) => setFormData((p) => ({ ...p, tagsText: e.target.value }))}
                  placeholder="frontend, ui, api, bug"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
              </div>

              {/* Assignees Picker */}
              {participants.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
                    Исполнители
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {participants.map((p) => {
                      const active = formData.assignees.includes(p.user_id);
                      const label = [p.name, p.lastname].filter(Boolean).join(' ') || p.username;
                      return (
                        <button
                          type="button"
                          key={p.user_id}
                          onClick={() =>
                            setFormData((prev) => ({
                              ...prev,
                              assignees: active
                                ? prev.assignees.filter((id) => id !== p.user_id)
                                : [...prev.assignees, p.user_id],
                            }))
                          }
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-purple-600 text-white border-purple-600'
                              : 'bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                          }`}
                        >
                          {active && <FaUserCheck size={11} />}
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Checklist Builder */}
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1.5">
                  Чек-лист подзадач
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    value={newSubtaskInput}
                    onChange={(e) => setNewSubtaskInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newSubtaskInput.trim()) {
                        e.preventDefault();
                        setFormData((p) => ({
                          ...p,
                          checklist: [...p.checklist, { id: Date.now().toString(), text: newSubtaskInput.trim(), done: false }],
                        }));
                        setNewSubtaskInput('');
                      }
                    }}
                    placeholder="Добавить пункт чек-листа и нажать +"
                    className="flex-1 px-3 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newSubtaskInput.trim()) return;
                      setFormData((p) => ({
                        ...p,
                        checklist: [...p.checklist, { id: Date.now().toString(), text: newSubtaskInput.trim(), done: false }],
                      }));
                      setNewSubtaskInput('');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-purple-600 text-white text-xs"
                  >
                    +
                  </button>
                </div>
                <div className="space-y-1.5">
                  {formData.checklist.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 text-xs"
                    >
                      <span className="text-gray-800 dark:text-gray-200">{item.text}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((p) => ({
                            ...p,
                            checklist: p.checklist.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-gray-400 hover:text-red-500"
                      >
                        <FiX size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200 dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-sm"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={savingTask}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold"
                >
                  {savingTask ? 'Сохранение...' : formData.id ? 'Сохранить изменения' : 'Создать задачу'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TASK DETAIL MODAL */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-800 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <select
                    value={selectedTask.status}
                    onChange={(e) =>
                      dispatch(
                        updateTask({
                          projectId,
                          workspaceId,
                          taskId: selectedTask.id,
                          taskData: { status: e.target.value },
                        })
                      )
                    }
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-600 dark:text-purple-300 outline-none"
                  >
                    {COLUMNS.map((c) => (
                      <option key={c.id} value={c.id} className="bg-white dark:bg-gray-900">
                        {c.title}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                    Приоритет: {PRIORITY_LABELS[selectedTask.priority] || selectedTask.priority}
                  </span>
                  {selectedTask.deadline && (
                    <span className="text-xs px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 flex items-center gap-1">
                      <FaClock size={10} /> {new Date(selectedTask.deadline).toLocaleString('ru-RU')}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">{selectedTask.title}</h3>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => openEditModal(selectedTask)}
                  className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:text-purple-500"
                  title="Редактировать"
                >
                  <FaEdit size={14} />
                </button>
                <button
                  onClick={() => handleDeleteTask(selectedTask)}
                  className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:text-red-500"
                  title="Удалить задачу"
                >
                  <FaTrash size={13} />
                </button>
                <button
                  onClick={() => {
                    setSelectedTaskId(null);
                    setTimerRunning(false);
                  }}
                  className="p-2 rounded-xl text-gray-400 hover:text-gray-600"
                >
                  <FiX size={20} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {selectedTask.description && (
                <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed">
                  {selectedTask.description}
                </p>
              )}

              {/* Live Task Time Tracker */}
              <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <FaClock className="text-purple-500" />
                  <div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">Трекер времени задачи</div>
                    <div className="text-sm font-bold text-gray-900 dark:text-white font-mono">
                      Факт: {selectedTask.actual_hours || 0}ч / План: {selectedTask.estimated_hours || 0}ч
                      {timerSeconds > 0 && (
                        <span className="ml-2 text-purple-500">+{formatTimer(timerSeconds)}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setTimerRunning((r) => !r)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white ${
                      timerRunning ? 'bg-amber-500 hover:bg-amber-600' : 'bg-purple-600 hover:bg-purple-700'
                    }`}
                  >
                    {timerRunning ? <FaPause size={10} /> : <FaPlay size={10} />}
                    {timerRunning ? 'Пауза' : 'Старт таймера'}
                  </button>
                  {timerSeconds >= 60 && (
                    <button
                      onClick={handleLogTimer}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      Записать время
                    </button>
                  )}
                </div>
              </div>

              {/* Subtasks Checklist */}
              <div>
                <h4 className="text-xs font-bold uppercase text-gray-500 mb-2">Чек-лист подзадач</h4>
                <div className="space-y-1.5 mb-2.5">
                  {(selectedTask.checklist || []).map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800"
                    >
                      <button
                        onClick={() => {
                          const next = (selectedTask.checklist || []).map((c, i) =>
                            i === idx ? { ...c, done: !c.done } : c
                          );
                          handleUpdateChecklist(next);
                        }}
                        className="flex items-center gap-2.5 text-left flex-1"
                      >
                        {item.done ? (
                          <FaCheckSquare className="text-emerald-500 shrink-0" />
                        ) : (
                          <FaRegSquare className="text-gray-400 shrink-0" />
                        )}
                        <span
                          className={`text-sm ${
                            item.done ? 'line-through text-gray-400' : 'text-gray-800 dark:text-gray-200'
                          }`}
                        >
                          {item.text}
                        </span>
                      </button>
                      <button
                        onClick={() => {
                          const next = (selectedTask.checklist || []).filter((_, i) => i !== idx);
                          handleUpdateChecklist(next);
                        }}
                        className="text-gray-400 hover:text-red-500 p-1"
                      >
                        <FiX size={13} />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={detailNewCheckItem}
                    onChange={(e) => setDetailNewCheckItem(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && detailNewCheckItem.trim()) {
                        e.preventDefault();
                        handleUpdateChecklist([
                          ...(selectedTask.checklist || []),
                          { id: Date.now().toString(), text: detailNewCheckItem.trim(), done: false },
                        ]);
                        setDetailNewCheckItem('');
                      }
                    }}
                    placeholder="+ Добавить подзадачу..."
                    className="flex-1 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-white outline-none focus:border-purple-500"
                  />
                  <button
                    onClick={() => {
                      if (!detailNewCheckItem.trim()) return;
                      handleUpdateChecklist([
                        ...(selectedTask.checklist || []),
                        { id: Date.now().toString(), text: detailNewCheckItem.trim(), done: false },
                      ]);
                      setDetailNewCheckItem('');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold"
                  >
                    Добавить
                  </button>
                </div>
              </div>

              {/* Comments Section */}
              <div className="pt-4 border-t border-gray-200 dark:border-gray-800">
                <h4 className="text-xs font-bold uppercase text-gray-500 mb-3">
                  Комментарии ({taskComments?.length || 0})
                </h4>

                <div className="space-y-3 mb-4 max-h-60 overflow-y-auto">
                  {taskCommentsLoading ? (
                    <p className="text-xs text-gray-400">Загрузка комментариев...</p>
                  ) : (taskComments || []).length === 0 ? (
                    <p className="text-xs text-gray-500">Комментариев пока нет.</p>
                  ) : (
                    taskComments.map((c) => {
                      const isMine = String(c.user_id) === String(myUserId);
                      return (
                        <div
                          key={c.id}
                          className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-bold text-gray-900 dark:text-white">
                              {getParticipantName(c.user_id)}
                            </span>
                            <div className="flex items-center gap-2 text-[11px] text-gray-400">
                              <span>
                                {c.created_at ? new Date(c.created_at).toLocaleString('ru-RU') : ''}
                                {c.is_edited ? ' (изм.)' : ''}
                              </span>
                              {isMine && (
                                <>
                                  <button
                                    onClick={() => {
                                      setEditingCommentId(c.id);
                                      setEditingCommentText(c.content);
                                    }}
                                    className="hover:text-purple-500"
                                  >
                                    <FaEdit size={11} />
                                  </button>
                                  <button onClick={() => handleDeleteComment(c.id)} className="hover:text-red-500">
                                    <FaTrash size={11} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {editingCommentId === c.id ? (
                            <div className="flex gap-2 mt-1">
                              <input
                                value={editingCommentText}
                                onChange={(e) => setEditingCommentText(e.target.value)}
                                className="flex-1 px-2.5 py-1 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-xs text-gray-900 dark:text-white"
                              />
                              <button
                                onClick={() => handleSaveCommentEdit(c.id)}
                                className="px-2.5 py-1 rounded-lg bg-purple-600 text-white text-xs"
                              >
                                <FaCheck size={10} />
                              </button>
                              <button
                                onClick={() => setEditingCommentId(null)}
                                className="px-2 py-1 rounded-lg bg-gray-200 dark:bg-gray-700 text-xs"
                              >
                                <FiX size={11} />
                              </button>
                            </div>
                          ) : (
                            <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{c.content}</p>
                          )}

                          {Array.isArray(c.attachments) && c.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-2 mt-2">
                              {c.attachments.map((att) => {
                                const url = normalizeAssetUrl(att.download_url) || filesAPI.getFileContentUrl(att.id);
                                return (
                                  <a
                                    key={att.id}
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-300 text-xs"
                                  >
                                    <FaDownload size={10} /> {att.original_filename}
                                  </a>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* New Comment Form */}
                <form onSubmit={handleSendComment} className="space-y-2">
                  {attachedFiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {attachedFiles.map((f) => (
                        <span
                          key={f.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-500/15 text-purple-600 dark:text-purple-300 text-xs"
                        >
                          {f.name}
                          <button
                            type="button"
                            onClick={() => setAttachedFiles((prev) => prev.filter((x) => x.id !== f.id))}
                          >
                            <FiX size={11} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <label className="p-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500 cursor-pointer">
                      <FaPaperclip size={14} />
                      <input type="file" multiple className="hidden" onChange={handleCommentFileUpload} />
                    </label>
                    <input
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder={uploadingAttachment ? 'Загрузка файла...' : 'Написать комментарий...'}
                      className="flex-1 px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
                    />
                    <button
                      type="submit"
                      disabled={sendingComment || uploadingAttachment || (!commentText.trim() && attachedFiles.length === 0)}
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white text-sm font-semibold"
                    >
                      Отправить
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
