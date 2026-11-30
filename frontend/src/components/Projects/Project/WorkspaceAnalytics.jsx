import React, { useEffect, useState, useMemo } from 'react';
import { FaCheckCircle, FaClock, FaExclamationTriangle, FaFire, FaTasks, FaUsers } from 'react-icons/fa';
import { projectsAPI } from '../../../services/api';

const STATUS_META = [
  { id: 'idea', label: 'Идеи', color: '#3b82f6' },
  { id: 'todo', label: 'К выполнению', color: '#eab308' },
  { id: 'in_progress', label: 'В работе', color: '#8b5cf6' },
  { id: 'review', label: 'На проверке', color: '#f97316' },
  { id: 'done', label: 'Готово', color: '#10b981' },
  { id: 'cancelled', label: 'Отменено', color: '#ef4444' },
];

const PRIORITY_META = [
  { id: 'urgent', label: 'Срочный', color: '#ef4444' },
  { id: 'high', label: 'Высокий', color: '#f97316' },
  { id: 'medium', label: 'Средний', color: '#eab308' },
  { id: 'low', label: 'Низкий', color: '#64748b' },
];

export default function WorkspaceAnalytics({ projectId, workspaceId, tasks = [], participants = [] }) {
  const [stats, setStats] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!projectId || !workspaceId) return;
    let mounted = true;
    setLoading(true);
    Promise.allSettled([
      projectsAPI.getWorkspaceStatistics(projectId, workspaceId),
      projectsAPI.getStatisticsHistory(projectId, workspaceId, 14),
    ])
      .then(([sRes, hRes]) => {
        if (!mounted) return;
        if (sRes.status === 'fulfilled') setStats(sRes.value.data);
        if (hRes.status === 'fulfilled') setHistory(Array.isArray(hRes.value.data) ? hRes.value.data : []);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [projectId, workspaceId, tasks.length]);

  const computed = useMemo(() => {
    const total = stats?.total_tasks ?? tasks.length;
    const statusDist = stats?.status_distribution || {};
    const priorityDist = stats?.priority_distribution || {};
    if (!stats) {
      tasks.forEach((t) => {
        statusDist[t.status] = (statusDist[t.status] || 0) + 1;
        priorityDist[t.priority] = (priorityDist[t.priority] || 0) + 1;
      });
    }
    const done = statusDist.done || 0;
    const completionRate =
      stats?.completion_rate != null ? Math.round(stats.completion_rate) : total ? Math.round((done / total) * 100) : 0;
    const overdue =
      stats?.overdue_tasks ??
      tasks.filter((t) => t.is_overdue && t.status !== 'done' && t.status !== 'cancelled').length;
    const estHours =
      stats?.total_estimated_hours ?? tasks.reduce((acc, t) => acc + (Number(t.estimated_hours) || 0), 0);
    const actHours =
      stats?.total_actual_hours ?? tasks.reduce((acc, t) => acc + (Number(t.actual_hours) || 0), 0);
    return { total, done, completionRate, overdue, estHours, actHours, statusDist, priorityDist };
  }, [stats, tasks]);

  // Team workload breakdown
  const workload = useMemo(() => {
    const userMap = new Map();
    participants.forEach((p) => {
      const uid = p.user_id;
      const name = [p.name, p.lastname].filter(Boolean).join(' ') || p.username || `ID ${uid}`;
      userMap.set(uid, { userId: uid, name, total: 0, done: 0, inProgress: 0, hours: 0 });
    });

    let unassigned = 0;
    tasks.forEach((t) => {
      const assignees = Array.isArray(t.assignees) ? t.assignees : [];
      if (assignees.length === 0) {
        unassigned += 1;
        return;
      }
      assignees.forEach((uid) => {
        if (!userMap.has(uid)) {
          userMap.set(uid, { userId: uid, name: `Участник #${uid}`, total: 0, done: 0, inProgress: 0, hours: 0 });
        }
        const entry = userMap.get(uid);
        entry.total += 1;
        if (t.status === 'done') entry.done += 1;
        if (t.status === 'in_progress' || t.status === 'review') entry.inProgress += 1;
        entry.hours += Number(t.actual_hours || t.estimated_hours || 0);
      });
    });

    const rows = Array.from(userMap.values()).sort((a, b) => b.total - a.total);
    return { rows, unassigned };
  }, [tasks, participants]);

  // SVG Donut ring math
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (computed.completionRate / 100) * circumference;

  if (loading && tasks.length === 0) {
    return (
      <div className="py-16 text-center text-gray-400">
        <div className="w-9 h-9 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        Загрузка аналитики...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Всего задач</span>
            <FaTasks className="text-purple-500" />
          </div>
          <div className="text-3xl font-bold text-gray-900 dark:text-white">{computed.total}</div>
          <div className="text-xs text-gray-500 mt-1">Выполнено: {computed.done}</div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Готовность</span>
            <FaCheckCircle className="text-emerald-500" />
          </div>
          <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">{computed.completionRate}%</div>
          <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-800 rounded-full mt-2 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500"
              style={{ width: `${computed.completionRate}%` }}
            />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Просрочено</span>
            <FaExclamationTriangle className={computed.overdue > 0 ? 'text-red-500' : 'text-gray-400'} />
          </div>
          <div
            className={`text-3xl font-bold ${
              computed.overdue > 0 ? 'text-red-500' : 'text-gray-900 dark:text-white'
            }`}
          >
            {computed.overdue}
          </div>
          <div className="text-xs text-gray-500 mt-1">
            Срочных: {stats?.urgent_tasks ?? tasks.filter((t) => t.priority === 'urgent').length}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Трудозатраты (ч)</span>
            <FaClock className="text-blue-500" />
          </div>
          <div className="text-3xl font-bold text-gray-900 dark:text-white">
            {computed.actHours}
            <span className="text-base font-normal text-gray-400"> / {computed.estHours}ч</span>
          </div>
          <div className="text-xs text-gray-500 mt-1">Факт / Оценка</div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Completion Donut Gauge */}
        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800 flex flex-col items-center justify-center">
          <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-4 self-start">Прогресс спринта</h4>
          <div className="relative w-36 h-36 flex items-center justify-center">
            <svg className="w-36 h-36 -rotate-90" viewBox="0 0 140 140">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="12"
                className="text-gray-200 dark:text-gray-800"
              />
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="url(#analyticsGrad)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-700"
              />
              <defs>
                <linearGradient id="analyticsGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#8b5cf6" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute text-center">
              <div className="text-2xl font-bold text-gray-900 dark:text-white">{computed.completionRate}%</div>
              <div className="text-[11px] text-gray-500">готово</div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 w-full text-center text-xs">
            <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-800/60">
              <div className="font-bold text-gray-900 dark:text-white">{stats?.tasks_created_today ?? 0}</div>
              <div className="text-gray-500">Создано сегодня</div>
            </div>
            <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-800/60">
              <div className="font-bold text-emerald-500">{stats?.tasks_completed_today ?? 0}</div>
              <div className="text-gray-500">Закрыто сегодня</div>
            </div>
          </div>
        </div>

        {/* Status Distribution */}
        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800">
          <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-4">Распределение по статусам</h4>
          <div className="space-y-3">
            {STATUS_META.map((st) => {
              const count = computed.statusDist[st.id] || 0;
              const pct = computed.total ? Math.round((count / computed.total) * 100) : 0;
              return (
                <div key={st.id}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-gray-700 dark:text-gray-300">{st.label}</span>
                    <span className="text-gray-500">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: st.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Priority Distribution */}
        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800">
          <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
            <FaFire className="text-orange-500" /> Приоритеты задач
          </h4>
          <div className="space-y-4">
            {PRIORITY_META.map((pr) => {
              const count = computed.priorityDist[pr.id] || 0;
              const pct = computed.total ? Math.round((count / computed.total) * 100) : 0;
              return (
                <div key={pr.id}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-gray-700 dark:text-gray-300">{pr.label}</span>
                    <span className="text-gray-500">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: pr.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {stats?.average_completion_time_hours != null && (
            <div className="mt-5 p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-xs text-purple-700 dark:text-purple-300">
              Среднее время закрытия задачи:{' '}
              <strong>{Number(stats.average_completion_time_hours).toFixed(1)} ч</strong>
            </div>
          )}
        </div>
      </div>

      {/* Team Workload + 14-day Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Workload */}
        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <FaUsers className="text-purple-500" /> Нагрузка на участников
            </h4>
            {workload.unassigned > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                Без исполнителя: {workload.unassigned}
              </span>
            )}
          </div>
          {workload.rows.length === 0 ? (
            <p className="text-sm text-gray-500 py-6 text-center">Назначьте исполнителей на задачи, чтобы видеть загрузку</p>
          ) : (
            <div className="space-y-3">
              {workload.rows.map((u) => {
                const maxTasks = Math.max(1, ...workload.rows.map((r) => r.total));
                const donePct = u.total ? Math.round((u.done / u.total) * 100) : 0;
                const barWidth = Math.round((u.total / maxTasks) * 100);
                return (
                  <div key={u.userId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-gray-800 dark:text-gray-200 truncate">{u.name}</span>
                      <span className="text-gray-500 shrink-0">
                        {u.done}/{u.total} готово • {u.hours}ч
                      </span>
                    </div>
                    <div className="h-2.5 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-purple-500/40 rounded-full relative overflow-hidden"
                        style={{ width: `${barWidth}%` }}
                      >
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${donePct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* History Trend */}
        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800">
          <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-4">Динамика выполнения (14 дней)</h4>
          {history.length < 2 ? (
            <div className="h-44 flex items-center justify-center text-sm text-gray-500 text-center px-4">
              История накопится автоматически по мере работы над задачами в пространстве.
            </div>
          ) : (
            <div className="h-44 flex items-end gap-1.5 pt-4">
              {history.slice(-14).map((h, i) => {
                const maxVal = Math.max(1, ...history.map((x) => x.total_tasks || 1));
                const totalH = Math.max(8, Math.round(((h.total_tasks || 0) / maxVal) * 100));
                const doneH = h.total_tasks ? Math.round(((h.done_count || 0) / h.total_tasks) * 100) : 0;
                return (
                  <div key={h.date || i} className="flex-1 flex flex-col items-center gap-1 group">
                    <div
                      className="w-full rounded-t-lg bg-purple-500/25 relative overflow-hidden transition-all"
                      style={{ height: `${totalH}%` }}
                      title={`${h.date}: всего ${h.total_tasks}, готово ${h.done_count}`}
                    >
                      <div
                        className="absolute bottom-0 inset-x-0 bg-emerald-500/85 rounded-t-sm"
                        style={{ height: `${doneH}%` }}
                      />
                    </div>
                    <span className="text-[9px] text-gray-400">
                      {h.date ? String(h.date).slice(5) : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
