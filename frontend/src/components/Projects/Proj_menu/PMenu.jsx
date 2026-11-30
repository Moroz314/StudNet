import React, { useState, useMemo, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Header from '../../../ui/Header';
import { FiFilter, FiX, FiPlus, FiUsers, FiFolder } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import { fetchProjects } from '../../../store/slices/projects';
import { normalizeAssetUrl, formatApiError } from '../../../services/api';

const STATUS_META = {
  active: { label: 'Активный', cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  published: { label: 'Опубликован', cls: 'bg-blue-500/15 text-blue-600 dark:text-blue-400' },
  archived: { label: 'В архиве', cls: 'bg-gray-500/15 text-gray-500' },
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white">Мои проекты</h1>
            <p className="text-sm text-gray-500">Управляйте командами и переходите в Workspace Studio</p>
          </div>
          <Link
            to="/projects/create"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold shadow-sm"
          >
            <FiPlus /> Создать проект
          </Link>
        </div>

        {/* Search & Filters Bar */}
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по названию или описанию..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
          />
          <button
            onClick={() => setFiltersOpen((v) => !v)}
            className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:border-purple-500 flex items-center justify-center gap-2"
          >
            <FiFilter size={15} /> Фильтры
            {activeFiltersCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-xs">{activeFiltersCount}</span>
            )}
          </button>
        </div>

        {filtersOpen && (
          <div className="p-5 rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-gray-900 dark:text-white">Фильтры</h2>
              <button onClick={clearFilters} className="text-xs font-semibold text-purple-600 dark:text-purple-400 flex items-center gap-1">
                <FiX /> Сбросить
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1.5">Статус проекта</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                >
                  <option value="">Все статусы</option>
                  <option value="active">Активные</option>
                  <option value="published">Опубликованные в ленте</option>
                  <option value="archived">Архивированные</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1.5">Теги</label>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {allThemes.length === 0 ? (
                    <span className="text-xs text-gray-400">Теги появятся из ваших проектов</span>
                  ) : (
                    allThemes.map((theme) => (
                      <button
                        key={theme}
                        onClick={() => toggleTheme(theme)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                          selectedThemes.includes(theme)
                            ? 'bg-purple-600 text-white'
                            : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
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
              <div key={i} className="h-44 rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-500 text-center text-sm">
            {formatApiError(error)}
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="p-14 text-center rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800">
            <FiFolder className="mx-auto text-4xl text-purple-500/40 mb-3" />
            <h3 className="font-bold text-gray-900 dark:text-white mb-1">Проекты не найдены</h3>
            <p className="text-sm text-gray-500 mb-4">Создайте новый проект или измените фильтры поиска.</p>
            <Link
              to="/projects/create"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 text-white text-sm font-semibold"
            >
              <FiPlus /> Создать проект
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
                  className="p-5 rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 hover:border-purple-500/60 hover:shadow-lg transition-all flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${st.cls}`}>
                            {st.label}
                          </span>
                          {project.category && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500">
                              {project.category}
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white group-hover:text-purple-500 truncate">
                          {project.name}
                        </h3>
                      </div>
                      {avatar && (
                        <img
                          src={avatar}
                          alt={project.name}
                          className="w-12 h-12 rounded-xl object-cover shrink-0 border border-gray-200 dark:border-gray-700"
                        />
                      )}
                    </div>

                    <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-2 mb-3">
                      {project.description || 'Описание отсутствует'}
                    </p>

                    {(project.tags || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-3">
                        {project.tags.slice(0, 5).map((tag, i) => (
                          <span
                            key={i}
                            className="text-[11px] px-2 py-0.5 rounded-full bg-purple-500/12 text-purple-600 dark:text-purple-300"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between text-xs text-gray-500">
                    <span className="flex items-center gap-1.5">
                      <FiUsers size={13} /> {project.participant_count ?? project.participants_count ?? 1} участн.
                    </span>
                    <span>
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
