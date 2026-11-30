import React, { useEffect, useMemo, useState } from 'react';
import Header from '../../ui/Header';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchCategoryFeed,
  fetchCreatorFeed,
  fetchFeed,
  fetchFeedCategories,
  fetchFeedUsers,
  fetchLikedFeed,
  fetchRecommended,
  fetchTrending,
  toggleFeedProjectLike,
} from '../../store/slices/feed';
import { FiArrowRight, FiHeart, FiSearch, FiStar, FiTrendingUp, FiUsers, FiX } from 'react-icons/fi';
import { Link } from 'react-router-dom';

const FEED_TABS = [
  ['all', 'Все'],
  ['recommended', 'Рекомендуемые'],
  ['trending', 'Актуальные'],
  ['liked', 'Избранные'],
  ['category', 'По категории'],
];

export default function ProjectsFeed() {
  const dispatch = useDispatch();
  const { items, categories, users, isLoading, usersLoading } = useSelector((s) => s.feed);

  const [tab, setTab] = useState('all');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCreator, setSelectedCreator] = useState(null);

  useEffect(() => {
    dispatch(fetchFeedCategories());
    dispatch(fetchFeed({ limit: 20, offset: 0 }));
  }, [dispatch]);

  useEffect(() => {
    if (tab === 'all') dispatch(fetchFeed({ limit: 20, offset: 0, category: category || undefined }));
    if (tab === 'recommended') dispatch(fetchRecommended(20));
    if (tab === 'trending') dispatch(fetchTrending({ days: 7, limit: 20 }));
    if (tab === 'liked') dispatch(fetchLikedFeed({ limit: 20, offset: 0 }));
    if (tab === 'category' && category) dispatch(fetchCategoryFeed({ category, limit: 20, offset: 0 }));
  }, [dispatch, tab, category]);

  useEffect(() => {
    if (search.trim().length < 2) return;
    const timer = setTimeout(() => {
      dispatch(
        fetchFeedUsers({
          page: 1,
          page_size: 20,
          sort_by: 'username',
          sort_order: 'asc',
          filter: {
            name: search.trim(),
            lastname: search.trim(),
            username: search.trim(),
          },
        })
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [dispatch, search]);

  const filteredItems = useMemo(() => {
    if (!search.trim()) return items || [];
    const q = search.toLowerCase();
    return (items || []).filter((p) => {
      const text = `${p.name || ''} ${p.description || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
      return text.includes(q);
    });
  }, [items, search]);

  const normalizedCategories = useMemo(() => {
    return (categories || [])
      .map((c) => {
        if (typeof c === 'string') return { name: c, count: 0 };
        if (c && typeof c === 'object') {
          return {
            name: c.name || c.category || '',
            count: Number(c.projects_count ?? c.count ?? 0),
          };
        }
        return { name: '', count: 0 };
      })
      .filter((c) => c.name);
  }, [categories]);

  return (
    <Header>
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-zinc-500">Каталог публикаций</div>
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">Лента проектов</h1>
          </div>
          <Link
            to="/projects/create"
            className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold self-start sm:self-auto transition-colors"
          >
            Создать проект
          </Link>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {/* Feed Main Column */}
          <div className="xl:col-span-2 space-y-4 min-w-0">
            <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {FEED_TABS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      tab === key
                        ? 'bg-violet-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex-1 flex items-center gap-2 bg-zinc-50 dark:bg-[#18181b] rounded-lg px-3 py-2 border border-zinc-200 dark:border-zinc-800 min-w-0">
                  <FiSearch className="text-zinc-400 shrink-0" size={15} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Поиск по названию, тегам или автору..."
                    className="bg-transparent outline-none text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 w-full text-sm"
                  />
                  {search && (
                    <button onClick={() => setSearch('')} className="text-zinc-400 hover:text-zinc-600">
                      <FiX size={14} />
                    </button>
                  )}
                </div>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="px-3 py-2 bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 text-sm w-full sm:w-48 outline-none focus:border-violet-500"
                >
                  <option value="">Все категории</option>
                  {normalizedCategories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.count})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedCreator && (
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-violet-500/10 border border-violet-500/25 text-xs text-violet-800 dark:text-violet-300">
                <span>
                  Фильтр по автору: <strong>{selectedCreator.name} {selectedCreator.lastname}</strong> (@{selectedCreator.username})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCreator(null);
                    dispatch(fetchFeed({ limit: 20, offset: 0, category: category || undefined }));
                  }}
                  className="underline font-medium shrink-0"
                >
                  Сбросить
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-10 text-center text-sm text-zinc-500">
                Загрузка публикаций...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-10 text-center">
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-1">Публикаций не найдено</p>
                <p className="text-xs text-zinc-500">Попробуйте изменить фильтры или поисковый запрос.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredItems.map((project) => (
                  <article
                    key={project.id}
                    className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          {project.category && (
                            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                              {project.category}
                            </span>
                          )}
                        </div>
                        <Link
                          to={`/feed/projects/${project.project_id || project.id}`}
                          className="text-zinc-900 dark:text-zinc-100 hover:text-violet-600 dark:hover:text-violet-400 text-lg font-semibold break-words transition-colors block"
                        >
                          {project.name}
                        </Link>
                        <p className="text-zinc-600 dark:text-zinc-400 mt-1.5 text-sm line-clamp-2 leading-relaxed">
                          {project.description || 'Описание не заполнено'}
                        </p>
                        {(project.tags || []).length > 0 && (
                          <div className="mt-3 flex items-center gap-1.5 flex-wrap">
                            {(project.tags || []).map((tag) => (
                              <span
                                key={tag}
                                className="px-2 py-0.5 text-[11px] font-medium bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md text-zinc-700 dark:text-zinc-300"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <Link
                        to={`/feed/projects/${project.project_id || project.id}`}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-violet-600 hover:text-white border border-zinc-200 dark:border-zinc-800 hover:border-violet-600 text-zinc-800 dark:text-zinc-200 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                      >
                        Открыть <FiArrowRight size={13} />
                      </Link>
                    </div>

                    <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          dispatch(
                            toggleFeedProjectLike({
                              projectId: project.id,
                              shouldLike: !project.is_liked_by_user,
                            })
                          )
                        }
                        className={`inline-flex items-center gap-1.5 text-xs font-medium tabular-nums transition-colors ${
                          project.is_liked_by_user
                            ? 'text-violet-600 dark:text-violet-400'
                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                      >
                        <FiHeart size={14} className={project.is_liked_by_user ? 'fill-current' : ''} />
                        {project.likes_count || 0}
                      </button>

                      <span className="text-xs text-zinc-500 truncate">
                        Автор:{' '}
                        <span className="text-zinc-700 dark:text-zinc-300 font-medium">
                          {project.creator?.username ||
                            `${project.creator?.name || ''} ${project.creator?.lastname || ''}`.trim() ||
                            'участник'}
                        </span>
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* Right Sidebar */}
          <aside className="space-y-4">
            <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3 flex items-center gap-2">
                <FiUsers size={15} className="text-zinc-500" /> Исследователи
              </h3>
              {usersLoading ? (
                <p className="text-zinc-500 text-xs">Поиск...</p>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {users.map((u) => (
                    <div
                      key={u.user_id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCreator(u);
                          dispatch(fetchCreatorFeed({ userId: u.user_id, limit: 20, offset: 0 }));
                        }}
                        className="flex-1 text-left min-w-0"
                      >
                        <p className="text-zinc-900 dark:text-zinc-100 text-xs font-medium truncate">
                          {u.name} {u.lastname}
                        </p>
                        <p className="text-zinc-500 text-[11px] truncate">@{u.username}</p>
                      </button>
                      <Link
                        to={`/user_profile/${u.user_id}`}
                        className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline shrink-0"
                      >
                        Профиль
                      </Link>
                    </div>
                  ))}
                  {users.length === 0 && (
                    <p className="text-zinc-500 text-xs">Введите минимум 2 символа в поиске для фильтрации авторов.</p>
                  )}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">Подборки</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTab('trending')}
                  className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#18181b] hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <FiTrendingUp size={14} /> Актуальные
                </button>
                <button
                  type="button"
                  onClick={() => setTab('recommended')}
                  className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#18181b] hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <FiStar size={14} /> Подборка
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </Header>
  );
}
