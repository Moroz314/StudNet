import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Header from '../ui/Header';
import {
  FiFolder,
  FiMessageCircle,
  FiAward,
  FiBriefcase,
  FiPlus,
  FiArrowRight,
  FiHeart,
  FiUsers,
  FiCompass,
} from 'react-icons/fi';
import { projectsAPI, feedAPI, announcementsAPI, championshipsAPI } from '../services/api';

export default function Main() {
  const navigate = useNavigate();
  const { profile } = useSelector((state) => state.profile);
  const chats = useSelector((state) => state.chat.chats || []);

  const [myProjects, setMyProjects] = useState([]);
  const [trending, setTrending] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [championships, setChampionships] = useState([]);
  const [loading, setLoading] = useState(true);

  const totalUnread = useMemo(
    () => chats.reduce((sum, c) => sum + (Number(c.unread_count) || 0), 0),
    [chats]
  );

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.allSettled([
      projectsAPI.getProjects({ limit: 6 }),
      feedAPI.getTrending(14, 6),
      announcementsAPI.getGlobalAnnouncements({ limit: 5, status: 'active' }),
      championshipsAPI.getChampionships({ status: 'active', limit: 4 }),
    ])
      .then(([pRes, tRes, aRes, cRes]) => {
        if (!mounted) return;
        if (pRes.status === 'fulfilled') setMyProjects(Array.isArray(pRes.value.data) ? pRes.value.data : []);
        if (tRes.status === 'fulfilled') {
          const raw = tRes.value.data;
          setTrending(Array.isArray(raw) ? raw : raw?.posts || raw?.items || []);
        }
        if (aRes.status === 'fulfilled') {
          const raw = aRes.value.data;
          setAnnouncements(Array.isArray(raw) ? raw : raw?.announcements || raw?.items || []);
        }
        if (cRes.status === 'fulfilled') {
          const raw = cRes.value.data;
          setChampionships(Array.isArray(raw) ? raw : raw?.items || []);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const greetingName = [profile?.name, profile?.lastname].filter(Boolean).join(' ') || profile?.username || 'Исследователь';
  const affiliation = [profile?.university, profile?.faculty].filter(Boolean).join(' · ');

  return (
    <Header>
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Clean Editorial Academic Workspace Header */}
        <section className="rounded-xl p-5 sm:p-6 bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              {affiliation || 'Рабочая панель StudNet'}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
              {greetingName}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-2xl">
              Сводка по вашим проектам, сообщениям, открытым позициям и научным хакатонам.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              onClick={() => navigate('/projects/create')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-semibold text-xs sm:text-sm transition-colors"
            >
              <FiPlus size={15} /> Новый проект
            </button>
            <button
              onClick={() => navigate('/chats')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-100 dark:bg-[#18181b] hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium text-xs sm:text-sm transition-colors"
            >
              <FiMessageCircle size={14} />
              <span>Сообщения</span>
              {totalUnread > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded bg-violet-600 text-white">
                  {totalUnread}
                </span>
              )}
            </button>
          </div>
        </section>

        {/* KPI Metric Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { label: 'Мои проекты', value: myProjects.length, sub: 'Рабочие пространства', icon: FiFolder, to: '/projects' },
            { label: 'Непрочитанные', value: totalUnread, sub: 'Диалоги и группы', icon: FiMessageCircle, to: '/chats' },
            { label: 'Хакатоны', value: championships.length, sub: 'Открыт приём заявок', icon: FiAward, to: '/championships' },
            { label: 'Вакансии', value: announcements.length, sub: 'Набор в команды', icon: FiBriefcase, to: '/announcements' },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <button
                key={kpi.label}
                onClick={() => navigate(kpi.to)}
                className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 text-left transition-colors group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-zinc-500">{kpi.label}</span>
                  <Icon className="text-zinc-400 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors" size={16} />
                </div>
                <div className="text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100">{kpi.value}</div>
                <div className="text-[11px] text-zinc-500 mt-1 flex items-center justify-between">
                  <span className="truncate">{kpi.sub}</span>
                  <FiArrowRight size={12} className="shrink-0 opacity-0 group-hover:opacity-100 text-violet-600 dark:text-violet-400 transition-opacity" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Main 3-Column Overview */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Column 1: My Projects */}
          <section className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-zinc-100 dark:border-zinc-800/80">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <FiFolder className="text-zinc-500" size={15} /> Мои проекты
              </h2>
              <button
                onClick={() => navigate('/projects')}
                className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline inline-flex items-center gap-1"
              >
                Все <FiArrowRight size={12} />
              </button>
            </div>

            {loading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 rounded-lg bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
                ))}
              </div>
            ) : myProjects.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                <p className="text-xs text-zinc-500 mb-3">У вас пока нет активных проектов</p>
                <button
                  onClick={() => navigate('/projects/create')}
                  className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold"
                >
                  Создать проект
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {myProjects.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => navigate(`/projects/${p.id}`)}
                    className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 cursor-pointer transition-colors group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400 truncate transition-colors">
                        {p.name}
                      </h3>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 shrink-0">
                        {p.status === 'published' ? 'Опубликован' : p.status === 'archived' ? 'Архив' : 'Активен'}
                      </span>
                    </div>
                    {p.description && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mb-2">{p.description}</p>
                    )}
                    <div className="text-[11px] text-zinc-500 tabular-nums flex items-center gap-1.5">
                      <FiUsers size={11} /> {p.participant_count ?? p.participants_count ?? 1} участн.
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Column 2: Trending in Feed */}
          <section className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-zinc-100 dark:border-zinc-800/80">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <FiCompass className="text-zinc-500" size={15} /> Избранное в ленте
              </h2>
              <button
                onClick={() => navigate('/feed')}
                className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline inline-flex items-center gap-1"
              >
                Лента <FiArrowRight size={12} />
              </button>
            </div>

            {loading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 rounded-lg bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
                ))}
              </div>
            ) : trending.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-8 text-xs text-zinc-500 text-center">
                Опубликованных проектов в ленте пока нет.
              </div>
            ) : (
              <div className="space-y-2.5">
                {trending.map((post) => {
                  const p = post.project || post;
                  const pid = p.project_id || p.id || post.id;
                  const title = p.name || p.project_name || p.title || 'Проект';
                  const desc = p.description || '';
                  const likes = p.likes_count ?? post.likes_count ?? 0;
                  return (
                    <div
                      key={p.id || pid}
                      onClick={() => navigate(`/feed/projects/${pid}`)}
                      className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 cursor-pointer transition-colors group"
                    >
                      <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400 truncate mb-1 transition-colors">
                        {title}
                      </h3>
                      {desc && <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mb-2">{desc}</p>}
                      <div className="flex items-center justify-between text-[11px] text-zinc-500">
                        <span className="font-mono">{p.category || 'project'}</span>
                        <span className="inline-flex items-center gap-1 tabular-nums text-zinc-600 dark:text-zinc-300 font-medium">
                          <FiHeart size={11} /> {likes}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Column 3: Hackathons & Vacancies */}
          <section className="space-y-5">
            <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-zinc-100 dark:border-zinc-800/80">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <FiAward className="text-zinc-500" size={15} /> Хакатоны
                </h2>
                <button
                  onClick={() => navigate('/championships')}
                  className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline inline-flex items-center gap-1"
                >
                  Все <FiArrowRight size={12} />
                </button>
              </div>
              {championships.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">Активных хакатонов пока нет.</p>
              ) : (
                <div className="space-y-2.5">
                  {championships.slice(0, 3).map((ch) => (
                    <div
                      key={ch.id}
                      onClick={() => navigate(`/championships/${ch.id}`)}
                      className="p-3 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 cursor-pointer transition-colors"
                    >
                      <div className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">{ch.title}</div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-500 mt-1 tabular-nums">
                        <span>до {new Date(ch.deadline).toLocaleDateString('ru-RU')}</span>
                        {ch.prize_amount > 0 && (
                          <span className="font-mono font-medium text-violet-700 dark:text-violet-300">
                            {Number(ch.prize_amount).toLocaleString('ru-RU')} ₽
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-zinc-100 dark:border-zinc-800/80">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <FiBriefcase className="text-zinc-500" size={15} /> Открытые позиции
                </h2>
                <button
                  onClick={() => navigate('/announcements')}
                  className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline inline-flex items-center gap-1"
                >
                  Все <FiArrowRight size={12} />
                </button>
              </div>
              {announcements.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">Открытых вакансий пока нет.</p>
              ) : (
                <div className="space-y-2.5">
                  {announcements.slice(0, 3).map((a) => (
                    <div
                      key={a.id}
                      onClick={() => navigate(`/announcements/${a.id}`)}
                      className="p-3 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 cursor-pointer transition-colors"
                    >
                      <div className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">{a.title}</div>
                      {(a.content || a.description) && (
                        <p className="text-[11px] text-zinc-500 line-clamp-1 mt-0.5">{a.content || a.description}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </Header>
  );
}
