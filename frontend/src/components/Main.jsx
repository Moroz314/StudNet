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
  FiZap,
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

  const greetingName = profile?.name || profile?.username || 'Студент';

  return (
    <Header>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Welcome Hero Command Banner */}
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-gradient-to-br from-purple-700 via-indigo-700 to-violet-800 text-white shadow-xl">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-xs font-semibold mb-3">
                <FiZap size={13} /> Рабочий центр StudNet
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold mb-1.5">
                Привет, {greetingName}! 👋
              </h1>
              <p className="text-sm sm:text-base text-purple-100 max-w-2xl">
                Управляйте проектами в Workspace Studio, рисуйте архитектуру на встроенной доске, общайтесь в чатах и участвуйте в студенческих хакатонах.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5 shrink-0">
              <button
                onClick={() => navigate('/projects/create')}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-purple-700 hover:bg-purple-50 font-bold text-sm shadow-lg transition-all"
              >
                <FiPlus size={16} /> Новый проект
              </button>
              <button
                onClick={() => navigate('/chats')}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur text-white font-semibold text-sm transition-all"
              >
                <FiMessageCircle size={15} /> Чаты {totalUnread > 0 ? `(${totalUnread})` : ''}
              </button>
            </div>
          </div>
        </div>

        {/* Live KPI Quick Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            onClick={() => navigate('/projects')}
            className="p-5 rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 hover:border-purple-500/60 text-left transition-all hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-gray-500">Мои проекты</span>
              <FiFolder className="text-purple-500" size={18} />
            </div>
            <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{myProjects.length}</div>
            <div className="text-xs text-purple-600 dark:text-purple-400 mt-1">Открыть воркспейсы →</div>
          </button>

          <button
            onClick={() => navigate('/chats')}
            className="p-5 rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 hover:border-indigo-500/60 text-left transition-all hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-gray-500">Непрочитанные</span>
              <FiMessageCircle className="text-indigo-500" size={18} />
            </div>
            <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{totalUnread}</div>
            <div className="text-xs text-indigo-600 dark:text-indigo-400 mt-1">Перейти в чаты →</div>
          </button>

          <button
            onClick={() => navigate('/championships')}
            className="p-5 rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 hover:border-amber-500/60 text-left transition-all hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-gray-500">Активные хакатоны</span>
              <FiAward className="text-amber-500" size={18} />
            </div>
            <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{championships.length}</div>
            <div className="text-xs text-amber-600 dark:text-amber-400 mt-1">Участвовать →</div>
          </button>

          <button
            onClick={() => navigate('/announcements')}
            className="p-5 rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 hover:border-emerald-500/60 text-left transition-all hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-gray-500">Открытые вакансии</span>
              <FiBriefcase className="text-emerald-500" size={18} />
            </div>
            <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{announcements.length}</div>
            <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">Найти команду →</div>
          </button>
        </div>

        {/* Main 3-Column Live Dashboard */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Column 1: My Projects */}
          <section className="rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <FiFolder className="text-purple-500" /> Мои проекты
              </h2>
              <button
                onClick={() => navigate('/projects')}
                className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
              >
                Все <FiArrowRight size={12} />
              </button>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 rounded-xl bg-gray-100 dark:bg-gray-800/60 animate-pulse" />
                ))}
              </div>
            ) : myProjects.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                <p className="text-sm text-gray-500 mb-3">У вас пока нет проектов</p>
                <button
                  onClick={() => navigate('/projects/create')}
                  className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold"
                >
                  Создать первый проект
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {myProjects.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => navigate(`/projects/${p.id}`)}
                    className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200/80 dark:border-gray-800 hover:border-purple-500/60 cursor-pointer transition-all group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <h3 className="font-bold text-sm text-gray-900 dark:text-white group-hover:text-purple-500 truncate">
                        {p.name}
                      </h3>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300 shrink-0">
                        {p.status === 'published' ? 'Опубликован' : p.status === 'archived' ? 'Архив' : 'Активен'}
                      </span>
                    </div>
                    {p.description && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mb-2">{p.description}</p>
                    )}
                    <div className="text-[11px] text-gray-400 flex items-center gap-2">
                      <FiUsers size={11} /> {p.participant_count ?? p.participants_count ?? 1} участн.
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Column 2: Trending in Feed */}
          <section className="rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <FiCompass className="text-pink-500" /> Популярное в ленте
              </h2>
              <button
                onClick={() => navigate('/feed')}
                className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
              >
                Лента <FiArrowRight size={12} />
              </button>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 rounded-xl bg-gray-100 dark:bg-gray-800/60 animate-pulse" />
                ))}
              </div>
            ) : trending.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-8 text-sm text-gray-500 text-center">
                Опубликованных проектов в ленте пока нет. Опубликуйте свой проект первым!
              </div>
            ) : (
              <div className="space-y-3">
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
                      className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200/80 dark:border-gray-800 hover:border-pink-500/50 cursor-pointer transition-all group"
                    >
                      <h3 className="font-bold text-sm text-gray-900 dark:text-white group-hover:text-pink-500 truncate mb-1">
                        {title}
                      </h3>
                      {desc && <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mb-2">{desc}</p>}
                      <div className="flex items-center justify-between text-[11px] text-gray-400">
                        <span>{p.category || 'Проект'}</span>
                        <span className="flex items-center gap-1 text-pink-500 font-semibold">
                          <FiHeart size={11} /> {likes}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Column 3: Hackathons & Open Team Vacancies */}
          <section className="space-y-6">
            {/* Active Hackathons */}
            <div className="rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <FiAward className="text-amber-500" /> Хакатоны
                </h2>
                <button
                  onClick={() => navigate('/championships')}
                  className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                >
                  Все <FiArrowRight size={12} />
                </button>
              </div>
              {championships.length === 0 ? (
                <p className="text-xs text-gray-500 py-3">Активных хакатонов пока нет.</p>
              ) : (
                <div className="space-y-2.5">
                  {championships.slice(0, 3).map((ch) => (
                    <div
                      key={ch.id}
                      onClick={() => navigate(`/championships/${ch.id}`)}
                      className="p-3 rounded-xl bg-amber-500/8 border border-amber-500/20 hover:border-amber-500 cursor-pointer transition-all"
                    >
                      <div className="font-bold text-xs text-gray-900 dark:text-white truncate">{ch.title}</div>
                      <div className="flex items-center justify-between text-[11px] text-gray-500 mt-1">
                        <span>до {new Date(ch.deadline).toLocaleDateString('ru-RU')}</span>
                        {ch.prize_amount > 0 && (
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            {Number(ch.prize_amount).toLocaleString('ru-RU')} ₽
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Fresh Vacancies */}
            <div className="rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <FiBriefcase className="text-emerald-500" /> Свежие вакансии
                </h2>
                <button
                  onClick={() => navigate('/announcements')}
                  className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                >
                  Все <FiArrowRight size={12} />
                </button>
              </div>
              {announcements.length === 0 ? (
                <p className="text-xs text-gray-500 py-3">Открытых вакансий пока нет.</p>
              ) : (
                <div className="space-y-2.5">
                  {announcements.slice(0, 3).map((a) => (
                    <div
                      key={a.id}
                      onClick={() => navigate(`/announcements/${a.id}`)}
                      className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 hover:border-emerald-500/50 cursor-pointer transition-all"
                    >
                      <div className="font-bold text-xs text-gray-900 dark:text-white truncate">{a.title}</div>
                      {a.description && (
                        <p className="text-[11px] text-gray-500 line-clamp-1 mt-0.5">{a.description}</p>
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
