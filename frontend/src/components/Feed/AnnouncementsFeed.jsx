import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiBriefcase, FiSearch, FiUsers, FiFileText } from 'react-icons/fi';
import Header from '../../ui/Header';
import { announcementsAPI } from '../../services/api';

const APP_STATUS = {
  pending: { label: 'На рассмотрении', cls: 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400' },
  approved: { label: 'Одобрено', cls: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400' },
  rejected: { label: 'Отклонено', cls: 'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400' },
  withdrawn: { label: 'Отозвано', cls: 'bg-zinc-500/10 border-zinc-500/20 text-zinc-500' },
};

export default function AnnouncementsFeed() {
  const [tab, setTab] = useState('all'); // all | my
  const [announcements, setAnnouncements] = useState([]);
  const [myApplications, setMyApplications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      setError('');
      try {
        if (tab === 'all') {
          const { data } = await announcementsAPI.getGlobalAnnouncements({ status: 'active', limit: 200 });
          setAnnouncements(data.items || []);
        } else {
          const { data } = await announcementsAPI.getMyApplications({ limit: 100 });
          setMyApplications(Array.isArray(data) ? data : data?.items || []);
        }
      } catch {
        setError('Не удалось загрузить данные');
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [tab]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return announcements;
    return announcements.filter((item) =>
      [item.title, item.content, item.project?.project_name, item.creator?.username]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q))
    );
  }, [announcements, search]);

  return (
    <Header>
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-violet-500/10 border border-violet-500/20 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0 mt-0.5">
              <FiBriefcase size={18} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                Вакансии и набор в команды
              </h1>
              <p className="text-zinc-500 dark:text-zinc-400 text-sm">
                Присоединяйтесь к исследовательским и инженерным проектам
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setTab('all')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                tab === 'all'
                  ? 'bg-violet-600 text-white'
                  : 'bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-violet-500/60'
              }`}
            >
              Все вакансии
            </button>
            <button
              onClick={() => setTab('my')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center gap-1.5 ${
                tab === 'my'
                  ? 'bg-violet-600 text-white'
                  : 'bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-violet-500/60'
              }`}
            >
              <FiFileText size={14} /> Мои отклики
            </button>
          </div>
        </div>

        {tab === 'all' && (
          <div className="relative">
            <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-violet-500"
              placeholder="Поиск по вакансии, проекту или автору..."
            />
          </div>
        )}

        {isLoading ? (
          <p className="text-center py-12 text-zinc-400 text-sm">Загрузка...</p>
        ) : error ? (
          <p className="text-center py-12 text-red-500 text-sm">{error}</p>
        ) : tab === 'all' ? (
          filtered.length === 0 ? (
            <div className="p-12 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-center text-zinc-500 text-sm">
              Открытых вакансий пока нет
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filtered.map((item) => (
                <Link
                  key={item.id}
                  to={`/announcements/${item.id}`}
                  className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] hover:border-violet-500/60 transition-colors"
                >
                  <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-violet-500/10 border border-violet-500/20 text-violet-700 dark:text-violet-300">
                      {item.project?.project_name || 'Проект'}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                      {item.status === 'active' ? 'Открыта' : item.status}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">{item.title}</h2>
                  <p className="text-zinc-600 dark:text-zinc-400 text-sm mt-1.5 line-clamp-3">{item.content}</p>
                  <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <FiUsers size={13} /> {item.applications_count || 0} откликов
                    </span>
                    <span className="font-mono text-[11px]">
                      {new Date(item.created_at).toLocaleDateString('ru-RU')}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )
        ) : myApplications.length === 0 ? (
          <div className="p-12 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-center text-zinc-500 text-sm">
            Вы ещё не откликались на вакансии
          </div>
        ) : (
          <div className="space-y-3">
            {myApplications.map((app) => {
              const st = APP_STATUS[app.status] || APP_STATUS.pending;
              return (
                <Link
                  key={app.id}
                  to={`/announcements/${app.announcement_id}`}
                  className="block p-4 sm:p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] hover:border-violet-500/60 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                      {app.announcement_title || `Объявление #${String(app.announcement_id).slice(0, 8)}`}
                    </span>
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${st.cls}`}>
                      {st.label}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2">{app.content}</p>
                  <div className="text-[11px] text-zinc-400 mt-2 font-mono">
                    Отправлено: {app.created_at ? new Date(app.created_at).toLocaleDateString('ru-RU') : ''}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </Header>
  );
}
