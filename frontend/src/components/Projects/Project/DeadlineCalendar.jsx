import React, { useState, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import { FaLightbulb, FaTasks, FaPlus, FaArrowRight, FaTrash, FaClock, FaChevronLeft, FaChevronRight } from 'react-icons/fa';
import { createTask, deleteTask, updateTask, fetchTasks } from '../../../store/slices/projects';

const MONTH_NAMES = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];
const WEEK_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const PRIORITY_DOT = {
  low: 'bg-slate-400',
  medium: 'bg-blue-500',
  high: 'bg-orange-500',
  urgent: 'bg-red-500',
};

const getDateOnly = (iso) => {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  } catch {
    return null;
  }
};

export const DeadlineCalendar = ({ tasks = [], workspaceId, projectId }) => {
  const dispatch = useDispatch();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [activeTab, setActiveTab] = useState('deadlines');
  const [selectedDayStr, setSelectedDayStr] = useState(() => getDateOnly(new Date().toISOString()));

  // Quick create task for selected day
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskPriority, setQuickTaskPriority] = useState('medium');
  const [creatingTask, setCreatingTask] = useState(false);

  // Ideas
  const [newIdea, setNewIdea] = useState('');
  const [creatingIdea, setCreatingIdea] = useState(false);
  const [feedback, setFeedback] = useState('');

  const days = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startingDow = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;
    const arr = [];
    for (let i = 0; i < startingDow; i++) arr.push(null);
    for (let d = 1; d <= lastDay.getDate(); d++) arr.push(d);
    return arr;
  }, [currentDate]);

  const deadlines = useMemo(
    () => (tasks || []).filter((t) => t.deadline),
    [tasks]
  );

  const deadlinesByDay = useMemo(() => {
    const map = {};
    deadlines.forEach((t) => {
      const k = getDateOnly(t.deadline);
      if (k) {
        if (!map[k]) map[k] = [];
        map[k].push(t);
      }
    });
    return map;
  }, [deadlines]);

  const selectedDayTasks = selectedDayStr ? deadlinesByDay[selectedDayStr] || [] : [];

  const isTaskOverdue = (t) =>
    t.status !== 'done' && t.status !== 'cancelled' && t.deadline && new Date(t.deadline) < new Date();

  const ideas = useMemo(
    () => (tasks || []).filter((t) => t.task_type === 'idea' || t.status === 'idea'),
    [tasks]
  );

  const todayStr = getDateOnly(new Date().toISOString());

  const handleQuickCreateOnDay = async (e) => {
    e.preventDefault();
    if (!quickTaskTitle.trim() || !selectedDayStr || !projectId || !workspaceId || creatingTask) return;
    setCreatingTask(true);
    setFeedback('');
    try {
      const deadlineIso = new Date(`${selectedDayStr}T18:00:00`).toISOString();
      await dispatch(
        createTask({
          projectId,
          workspaceId,
          taskData: {
            title: quickTaskTitle.trim(),
            task_type: quickTaskPriority === 'urgent' ? 'urgent_task' : 'task',
            priority: quickTaskPriority,
            status: 'todo',
            deadline: deadlineIso,
          },
        })
      ).unwrap();
      await dispatch(fetchTasks({ projectId, workspaceId, params: {} }));
      setQuickTaskTitle('');
    } catch {
      setFeedback('Не удалось создать задачу');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleAddIdea = async (e) => {
    e?.preventDefault();
    if (!newIdea.trim() || !projectId || !workspaceId || creatingIdea) return;
    setCreatingIdea(true);
    setFeedback('');
    try {
      await dispatch(
        createTask({
          projectId,
          workspaceId,
          taskData: {
            title: newIdea.trim(),
            task_type: 'idea',
            priority: 'medium',
            status: 'idea',
          },
        })
      ).unwrap();
      await dispatch(fetchTasks({ projectId, workspaceId, params: {} }));
      setNewIdea('');
    } catch {
      setFeedback('Не удалось создать идею');
    } finally {
      setCreatingIdea(false);
    }
  };

  const handlePromoteIdea = async (idea) => {
    try {
      await dispatch(
        updateTask({
          projectId,
          workspaceId,
          taskId: idea.id,
          taskData: { status: 'todo', task_type: 'task' },
        })
      ).unwrap();
      await dispatch(fetchTasks({ projectId, workspaceId, params: {} }));
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteIdea = async (taskId) => {
    if (!window.confirm('Удалить идею?')) return;
    try {
      await dispatch(deleteTask({ projectId, workspaceId, taskId })).unwrap();
    } catch (err) {
      console.error(err);
    }
  };

  const upcomingList = useMemo(() => {
    return deadlines
      .filter((t) => t.status !== 'done' && t.status !== 'cancelled')
      .sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
      .slice(0, 8);
  }, [deadlines]);

  return (
    <div className="bg-white dark:bg-gray-900/80 rounded-2xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 border-b border-gray-200 dark:border-gray-800 pb-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('deadlines')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              activeTab === 'deadlines'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            <FaTasks size={14} /> Календарь дедлайнов
          </button>
          <button
            onClick={() => setActiveTab('ideas')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              activeTab === 'ideas'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            <FaLightbulb size={14} /> Бэклог идей ({ideas.length})
          </button>
        </div>
        {feedback && <span className="text-xs text-red-500">{feedback}</span>}
      </div>

      {activeTab === 'deadlines' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Calendar Grid */}
          <div className="lg:col-span-7">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-base font-bold text-gray-900 dark:text-white">
                {MONTH_NAMES[currentDate.getMonth()]} {currentDate.getFullYear()}
              </h4>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    const now = new Date();
                    setCurrentDate(now);
                    setSelectedDayStr(getDateOnly(now.toISOString()));
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:text-purple-500"
                >
                  Сегодня
                </button>
                <button
                  onClick={() => setCurrentDate((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                  className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300"
                >
                  <FaChevronLeft size={12} />
                </button>
                <button
                  onClick={() => setCurrentDate((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
                  className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300"
                >
                  <FaChevronRight size={12} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 mb-1.5">
              {WEEK_DAYS.map((wd) => (
                <div key={wd} className="text-center text-xs font-semibold text-gray-400 py-1.5">
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {days.map((day, idx) => {
                if (day === null) return <div key={`empty-${idx}`} className="aspect-square" />;
                const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const dayTasks = deadlinesByDay[dateStr] || [];
                const isToday = dateStr === todayStr;
                const isSelected = dateStr === selectedDayStr;

                return (
                  <button
                    type="button"
                    key={dateStr}
                    onClick={() => setSelectedDayStr(dateStr)}
                    className={`aspect-square rounded-xl p-2 flex flex-col justify-between text-left transition-all border ${
                      isSelected
                        ? 'bg-purple-600/15 border-purple-500 ring-1 ring-purple-500'
                        : isToday
                        ? 'bg-purple-50 dark:bg-purple-900/20 border-purple-400/50'
                        : 'bg-gray-50 dark:bg-gray-800/50 border-transparent hover:border-gray-300 dark:hover:border-gray-700'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold ${
                        isToday || isSelected ? 'text-purple-600 dark:text-purple-400' : 'text-gray-800 dark:text-gray-200'
                      }`}
                    >
                      {day}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {dayTasks.slice(0, 4).map((t) => (
                        <span
                          key={t.id}
                          className={`w-2 h-2 rounded-full ${
                            t.status === 'done'
                              ? 'bg-emerald-500 opacity-50'
                              : PRIORITY_DOT[t.priority] || 'bg-purple-500'
                          } ${isTaskOverdue(t) ? 'animate-pulse' : ''}`}
                          title={t.title}
                        />
                      ))}
                      {dayTasks.length > 4 && (
                        <span className="text-[9px] text-gray-400">+{dayTasks.length - 4}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Day Inspector & Upcoming */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Selected Day Panel */}
            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-[#121626] border border-gray-200 dark:border-gray-800">
              <div className="flex items-center justify-between mb-3">
                <h5 className="text-sm font-bold text-gray-900 dark:text-white">
                  {selectedDayStr
                    ? new Date(`${selectedDayStr}T12:00:00`).toLocaleDateString('ru-RU', {
                        day: 'numeric',
                        month: 'long',
                        weekday: 'short',
                      })
                    : 'Выберите день'}
                </h5>
                <span className="text-xs text-gray-500">{selectedDayTasks.length} задач</span>
              </div>

              {selectedDayTasks.length === 0 ? (
                <p className="text-xs text-gray-500 py-3">На этот день дедлайнов нет.</p>
              ) : (
                <div className="space-y-2 mb-3 max-h-44 overflow-y-auto">
                  {selectedDayTasks.map((t) => (
                    <div
                      key={t.id}
                      className="p-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${PRIORITY_DOT[t.priority] || 'bg-purple-500'}`} />
                        <span
                          className={`text-xs font-medium truncate ${
                            t.status === 'done'
                              ? 'line-through text-gray-400'
                              : 'text-gray-900 dark:text-white'
                          }`}
                        >
                          {t.title}
                        </span>
                      </div>
                      {isTaskOverdue(t) && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/15 text-red-500 shrink-0">
                          Просрочено
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Quick create task on selected day */}
              <form onSubmit={handleQuickCreateOnDay} className="pt-2 border-t border-gray-200 dark:border-gray-800 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={quickTaskTitle}
                    onChange={(e) => setQuickTaskTitle(e.target.value)}
                    placeholder="+ Задача на этот день..."
                    className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-white outline-none focus:border-purple-500"
                  />
                  <select
                    value={quickTaskPriority}
                    onChange={(e) => setQuickTaskPriority(e.target.value)}
                    className="px-2 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs text-gray-800 dark:text-gray-200 outline-none"
                  >
                    <option value="low">Низкий</option>
                    <option value="medium">Средний</option>
                    <option value="high">Высокий</option>
                    <option value="urgent">Срочный</option>
                  </select>
                  <button
                    type="submit"
                    disabled={!quickTaskTitle.trim() || creatingTask}
                    className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white text-xs font-semibold"
                  >
                    <FaPlus size={11} />
                  </button>
                </div>
              </form>
            </div>

            {/* Upcoming Deadlines */}
            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-[#121626] border border-gray-200 dark:border-gray-800 flex-1">
              <h5 className="text-sm font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                <FaClock className="text-purple-500" size={13} /> Ближайшие дедлайны
              </h5>
              {upcomingList.length === 0 ? (
                <p className="text-xs text-gray-500">Нет активных задач с дедлайнами.</p>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {upcomingList.map((t) => {
                    const over = isTaskOverdue(t);
                    return (
                      <div
                        key={t.id}
                        onClick={() => setSelectedDayStr(getDateOnly(t.deadline))}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-white dark:hover:bg-gray-900 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${PRIORITY_DOT[t.priority] || 'bg-purple-500'}`} />
                          <span className="text-xs text-gray-800 dark:text-gray-200 truncate">{t.title}</span>
                        </div>
                        <span className={`text-[11px] shrink-0 font-mono ${over ? 'text-red-500 font-bold' : 'text-gray-500'}`}>
                          {new Date(t.deadline).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'ideas' && (
        <div>
          <form onSubmit={handleAddIdea} className="flex gap-2 mb-5">
            <input
              type="text"
              value={newIdea}
              onChange={(e) => setNewIdea(e.target.value)}
              placeholder="Запишите новую идею, гипотезу или фичу для проекта..."
              disabled={creatingIdea}
              className="flex-1 px-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
            />
            <button
              type="submit"
              disabled={creatingIdea || !newIdea.trim()}
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-semibold"
            >
              {creatingIdea ? 'Добавление...' : 'Добавить идею'}
            </button>
          </form>

          {ideas.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <FaLightbulb size={36} className="mx-auto mb-3 text-amber-400/60" />
              <p className="text-sm">Бэклог идей пуст. Добавьте первую идею выше!</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ideas.map((idea) => (
                <div
                  key={idea.id}
                  className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-gray-900 dark:text-white">{idea.title}</div>
                    {idea.description && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{idea.description}</p>
                    )}
                    <div className="text-[11px] text-gray-400 mt-2">
                      {idea.created_at ? new Date(idea.created_at).toLocaleDateString('ru-RU') : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handlePromoteIdea(idea)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-semibold"
                      title="Перевести в задачу (To Do)"
                    >
                      В работу <FaArrowRight size={10} />
                    </button>
                    <button
                      onClick={() => handleDeleteIdea(idea.id)}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-500"
                      title="Удалить"
                    >
                      <FaTrash size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
