import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiBriefcase, FiSearch, FiUsers, FiFileText } from 'react-icons/fi';
import Header from '../../ui/Header';
import { announcementsAPI } from '../../services/api';

const APP_STATUS = {
  pending: { label: 'На рассмотрении', cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  approved: { label: 'Одобрено', cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  rejected: { label: 'Отклонено', cls: 'bg-red-500/15 text-red-500' },
  withdrawn: { label: 'Отозвано', cls: 'bg-gray-500/15 text-gray-500' },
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-purple-600/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <FiBriefcase size={20} />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white">Вакансии и набор в команды</h1>
              <p className="text-gray-500 text-sm">Присоединяйтесь к интересным студенческим проектам</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('all')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                tab === 'all'
                  ? 'bg-purple-600 text-white'
                  : 'bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300'
              }`}
            >
              Все вакансии
            </button>
            <button
              onClick={() => setTab('my')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 ${
                tab === 'my'
                  ? 'bg-purple-600 text-white'
                  : 'bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300'
              }`}
            >
              <FiFileText size={14} /> Мои отклики
            </button>
          </div>
        </div>

        {tab === 'all' && (
          <div className="relative">
            <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 rounded-xl text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
              placeholder="Поиск по вакансии, проекту или автору..."
            />
          </div>
        )}

        {isLoading ? (
          <p className="text-center py-12 text-gray-400 text-sm">Загрузка...</p>
        ) : error ? (
          <p className="text-center py-12 text-red-500 text-sm">{error}</p>
        ) : tab === 'all' ? (
          filtered.length === 0 ? (
            <p className="text-center py-12 text-gray-500 text-sm">Открытых вакансий пока нет</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filtered.map((item) => (
                <Link
                  key={item.id}
                  to={`/announcements/${item.id}`}
                  className="p-5 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#101423] hover:border-purple-500/60 hover:shadow-lg transition-all"
                >
                  <div className="flex flex-wrap items-center gap-2 mb-2.5">
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300">
                      {item.project?.project_name || 'Проект'}
                    </span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      {item.status === 'active' ? 'Открыта' : item.status}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-gray-900 dark:text-white">{item.title}</h2>
                  <p className="text-gray-500 dark:text-gray-400 text-sm mt-2 line-clamp-3">{item.content}</p>
                  <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between text-xs text-gray-500">
                    <span className="inline-flex items-center gap-1.5">
                      <FiUsers /> {item.applications_count || 0} откликов
                    </span>
                    <span>{new Date(item.created_at).toLocaleDateString('ru-RU')}</span>
                  </div>
                </Link>
              ))}
            </div>
          )
        ) : myApplications.length === 0 ? (
          <p className="text-center py-12 text-gray-500 text-sm">Вы ещё не откликались на вакансии</p>
        ) : (
          <div className="space-y-3">
            {myApplications.map((app) => {
              const st = APP_STATUS[app.status] || APP_STATUS.pending;
              return (
                <Link
                  key={app.id}
                  to={`/announcements/${app.announcement_id}`}
                  className="block p-5 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#101423] hover:border-purple-500/60 transition-all"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-bold text-sm text-gray-900 dark:text-white">
                      {app.announcement_title || `Объявление #${String(app.announcement_id).slice(0, 8)}`}
                    </span>
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">{app.content}</p>
                  <div className="text-[11px] text-gray-400 mt-2">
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
