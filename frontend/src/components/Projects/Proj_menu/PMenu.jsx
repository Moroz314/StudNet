import React, { useState, useMemo, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Header from '../../../ui/Header';
import { FiFilter, FiX, FiPlus, FiUsers, FiFolder, FiSearch } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import { fetchProjects } from '../../../store/slices/projects';
import { normalizeAssetUrl, formatApiError } from '../../../services/api';

const STATUS_META = {
  active: { label: 'Активный', cls: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400' },
  published: { label: 'Опубликован', cls: 'bg-violet-500/10 border-violet-500/20 text-violet-700 dark:text-violet-300' },
  archived: { label: 'В архиве', cls: 'bg-zinc-500/10 border-zinc-500/20 text-zinc-600 dark:text-zinc-400' },
};

export default function PMenu() {
  const dispatch = useDispatch();
  const { projects = [], isLoading, error } = useSelector((state) => state.projects);

  const [search, setSearch] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedThemes, setSelectedThemes] = useState([]);

  const allThemes = useMemo(() => {
    const set = new Set();
    projects.forEach((p) => (p.tags || []).forEach((t) => set.add(t)));
    return Array.from(set);
  }, [projects]);

  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch(
        fetchProjects({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          tags: selectedThemes.length > 0 ? selectedThemes : undefined,
          limit: 50,
          offset: 0,
        })
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [dispatch, search, statusFilter, selectedThemes]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((project) => {
      const name = (project?.name || '').toLowerCase();
      const desc = (project?.description || '').toLowerCase();
      const matchesSearch = !q || name.includes(q) || desc.includes(q);
      const matchesStatus = !statusFilter || project.status === statusFilter;
      const matchesThemes =
        selectedThemes.length === 0 || (project.tags || []).some((tag) => selectedThemes.includes(tag));
      return matchesSearch && matchesStatus && matchesThemes;
    });
  }, [projects, search, statusFilter, selectedThemes]);

  const toggleTheme = (theme) => {
    setSelectedThemes((prev) => (prev.includes(theme) ? prev.filter((t) => t !== theme) : [...prev, theme]));
  };

  const clearFilters = () => {
    setStatusFilter('');
    setSelectedThemes([]);
    setSearch('');
  };

  const activeFiltersCount = [statusFilter !== '', selectedThemes.length > 0, search !== ''].filter(Boolean).length;

  return (
    <Header>
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
              Реестр команд
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 mt-0.5">Мои проекты</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
              Управляйте исследованиями, командами и переходите в Workspace Studio
            </p>
          </div>
          <Link
            to="/projects/create"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium transition-colors self-start sm:self-auto"
          >
            <FiPlus size={15} /> Создать проект
          </Link>
        </div>

        {/* Search & Filters Bar */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию или описанию..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-violet-500"
            />
          </div>
          <button
            onClick={() => setFiltersOpen((v) => !v)}
            className={`px-4 py-2.5 rounded-lg border text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
              filtersOpen || activeFiltersCount > 0
                ? 'bg-violet-500/10 border-violet-500/40 text-violet-700 dark:text-violet-300'
                : 'bg-white dark:bg-[#111114] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-violet-500/60'
            }`}
          >
            <FiFilter size={15} /> Фильтры
            {activeFiltersCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-violet-600 text-white text-[11px] tabular-nums">
                {activeFiltersCount}
              </span>
            )}
          </button>
        </div>

        {filtersOpen && (
          <div className="p-5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Фильтры</h2>
              <button
                onClick={clearFilters}
                className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline flex items-center gap-1"
              >
                <FiX size={13} /> Сбросить
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Статус проекта
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-violet-500"
                >
                  <option value="">Все статусы</option>
                  <option value="active">Активные</option>
                  <option value="published">Опубликованные в ленте</option>
                  <option value="archived">Архивированные</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">Теги</label>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {allThemes.length === 0 ? (
                    <span className="text-xs text-zinc-400">Теги появятся из ваших проектов</span>
                  ) : (
                    allThemes.map((theme) => (
                      <button
                        key={theme}
                        onClick={() => toggleTheme(theme)}
                        className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors ${
                          selectedThemes.includes(theme)
                            ? 'bg-violet-600 text-white'
                            : 'bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        #{theme}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Projects List */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-44 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="p-6 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-center text-sm">
            {formatApiError(error)}
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="p-12 text-center rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800">
            <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-[#18181b] text-zinc-400 flex items-center justify-center mx-auto mb-3">
              <FiFolder size={22} />
            </div>
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-1">Проекты не найдены</h3>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">
              Создайте новый проект или измените фильтры поиска.
            </p>
            <Link
              to="/projects/create"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium"
            >
              <FiPlus size={15} /> Создать проект
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredProjects.map((project) => {
              const st = STATUS_META[project.status] || STATUS_META.active;
              const avatar = normalizeAssetUrl(project.avatar_url || project.avatar_path || '');
              return (
                <Link
                  key={project.id}
                  to={`/projects/${project.id}`}
                  className="p-5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 transition-colors flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                          <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${st.cls}`}>
                            {st.label}
                          </span>
                          {project.category && (
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-[#18181b] text-zinc-600 dark:text-zinc-400">
                              {project.category}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400 truncate">
                          {project.name}
                        </h3>
                      </div>
                      {avatar && (
                        <img
                          src={avatar}
                          alt={project.name}
                          className="w-11 h-11 rounded-lg object-cover shrink-0 border border-zinc-200 dark:border-zinc-800"
                        />
                      )}
                    </div>

                    <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2 mb-3">
                      {project.description || 'Описание отсутствует'}
                    </p>

                    {(project.tags || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-3">
                        {project.tags.slice(0, 5).map((tag, i) => (
                          <span
                            key={i}
                            className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-[#18181b] text-zinc-600 dark:text-zinc-400"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    <span className="flex items-center gap-1.5">
                      <FiUsers size={13} /> {project.participant_count ?? project.participants_count ?? 1} участн.
                    </span>
                    <span className="font-mono text-[11px]">
                      {project.created_at ? new Date(project.created_at).toLocaleDateString('ru-RU') : ''}
                    </span>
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
