import React, { useEffect, useMemo, useState } from 'react'
import Header from '../../ui/Header'
import { useDispatch, useSelector } from 'react-redux'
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
} from '../../store/slices/feed'
import { FiHeart, FiSearch, FiStar, FiTrendingUp, FiUsers } from 'react-icons/fi'
import { Link } from 'react-router-dom'

export default function ProjectsFeed() {
  const dispatch = useDispatch()
  const { items, categories, users, isLoading, usersLoading } = useSelector((s) => s.feed)

  const [tab, setTab] = useState('all')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [selectedCreator, setSelectedCreator] = useState(null)

  useEffect(() => {
    dispatch(fetchFeedCategories())
    dispatch(fetchFeed({ limit: 20, offset: 0 }))
  }, [dispatch])

  useEffect(() => {
    if (tab === 'all') dispatch(fetchFeed({ limit: 20, offset: 0, category: category || undefined }))
    if (tab === 'recommended') dispatch(fetchRecommended(20))
    if (tab === 'trending') dispatch(fetchTrending({ days: 7, limit: 20 }))
    if (tab === 'liked') dispatch(fetchLikedFeed({ limit: 20, offset: 0 }))
    if (tab === 'category' && category) dispatch(fetchCategoryFeed({ category, limit: 20, offset: 0 }))
  }, [dispatch, tab, category])

  useEffect(() => {
    if (search.trim().length < 2) return
    const timer = setTimeout(() => {
      dispatch(fetchFeedUsers({
        page: 1,
        page_size: 20,
        sort_by: 'username',
        sort_order: 'asc',
        filter: {
          name: search.trim(),
          lastname: search.trim(),
          username: search.trim(),
        },
      }))
    }, 350)
    return () => clearTimeout(timer)
  }, [dispatch, search])

  const filteredItems = useMemo(() => {
    if (!search.trim()) return items
    const q = search.toLowerCase()
    return (items || []).filter((p) => {
      const text = `${p.name || ''} ${p.description || ''} ${(p.tags || []).join(' ')}`.toLowerCase()
      return text.includes(q)
    })
  }, [items, search])
  console.log(filteredItems)

  const normalizedCategories = useMemo(() => {
    return (categories || [])
      .map((c) => {
        if (typeof c === 'string') {
          return { name: c, count: 0 }
        }
        if (c && typeof c === 'object') {
          return {
            name: c.name || c.category || '',
            count: Number(c.projects_count ?? c.count ?? 0),
          }
        }
        return { name: '', count: 0 }
      })
      .filter((c) => c.name)
  }, [categories])

  return (
    <Header>
      <div className="max-w-8xl mx-auto grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-4">
          <div className="bg-gray-900/80 border border-gray-800 rounded-2xl p-4">
            <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2 overflow-x-auto pb-1">
                {[
                  ['all', 'Все'],
                  ['recommended', 'Рекомендованные'],
                  ['trending', 'Тренды'],
                  ['liked', 'Понравившиеся'],
                  ['category', 'Категория'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`px-3 py-1.5 rounded-lg text-sm whitespace-nowrap flex-shrink-0 ${tab === key ? 'bg-purple-600 text-white' : 'bg-gray-800 text-gray-300'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
                <div className="flex-1 lg:w-80 flex items-center gap-2 bg-gray-800 rounded-xl px-3 py-2 border border-gray-700 min-w-0">
                  <FiSearch className="text-gray-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Поиск проекта или пользователя..."
                    className="bg-transparent outline-none text-white w-full text-sm"
                  />
                </div>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-xl text-white text-sm w-full sm:w-auto"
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
          </div>

          {selectedCreator && (
            <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-purple-600/15 border border-purple-500/30 text-sm text-purple-300">
              <span>Проекты пользователя: <strong>{selectedCreator.name} {selectedCreator.lastname}</strong> (@{selectedCreator.username})</span>
              <button
                type="button"
                onClick={() => {
                  setSelectedCreator(null)
                  dispatch(fetchFeed({ limit: 20, offset: 0, category: category || undefined }))
                }}
                className="text-xs underline hover:text-white"
              >
                Сбросить фильтр
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="text-gray-400">Загрузка ленты...</div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-gray-900/80 border border-gray-800 rounded-2xl p-10 text-center text-gray-400">
              <p className="text-base font-semibold text-white mb-1">Проектов пока нет</p>
              <p className="text-sm">Попробуйте сменить категорию или поисковый запрос.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredItems.map((project) => (
                <div key={project.id} className="bg-gray-900/80 border border-gray-800 rounded-2xl p-5 hover:border-purple-500/40 transition-colors">
                  <div className="flex flex-col sm:flex-row items-start sm:items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-white text-lg sm:text-xl font-bold break-words">{project.name}</h3>
                      <p className="text-gray-300 mt-2 text-sm line-clamp-2">{project.description || 'Описание не заполнено'}</p>
                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                        {(project.tags || []).map((tag) => (
                          <span key={tag} className="px-2 py-1 text-xs bg-purple-900/40 border border-purple-800 rounded-full text-purple-300">{tag}</span>
                        ))}
                      </div>
                      <p className="text-xs text-gray-500 mt-3">
                        Автор: {project.creator?.username || `${project.creator?.name || ''} ${project.creator?.lastname || ''}`.trim() || 'unknown'}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        Категория: {project.category || 'Не указана'}
                      </p>
                    </div>
                    <Link to={`/feed/projects/${project.project_id || project.id}`} className="px-3 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm whitespace-nowrap flex-shrink-0">
                      Подробнее
                    </Link>
                  </div>
                  <div className="mt-4 flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => dispatch(toggleFeedProjectLike({ projectId: project.id, shouldLike: !project.is_liked_by_user }))}
                      className={`inline-flex items-center gap-2 text-sm transition-colors ${
                        project.is_liked_by_user ? 'text-pink-500 font-semibold' : 'text-gray-300 hover:text-pink-400'
                      }`}
                    >
                      <FiHeart className={project.is_liked_by_user ? 'fill-pink-500' : ''} /> {project.likes_count || 0}
                    </button>
                    <span className="text-xs text-gray-500">Откройте проект для полного просмотра</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="bg-gray-900/80 border border-gray-800 rounded-2xl p-4">
            <h3 className="text-white font-semibold mb-3 flex items-center gap-2"><FiUsers /> Пользователи</h3>
            {usersLoading ? <p className="text-gray-400 text-sm">Поиск...</p> : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {users.map((u) => (
                  <div key={u.user_id} className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-gray-800">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCreator(u)
                        dispatch(fetchCreatorFeed({ userId: u.user_id, limit: 20, offset: 0 }))
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      <p className="text-gray-100 text-sm truncate">{u.name} {u.lastname}</p>
                      <p className="text-gray-400 text-xs truncate">@{u.username}</p>
                    </button>
                    <Link to={`/user_profile/${u.user_id}`} className="text-xs text-purple-400 hover:underline shrink-0">
                      Профиль
                    </Link>
                  </div>
                ))}
                {users.length === 0 && <p className="text-gray-500 text-sm">Введите минимум 2 символа.</p>}
              </div>
            )}
          </div>

          <div className="bg-gray-900/80 border border-gray-800 rounded-2xl p-4">
            <h3 className="text-white font-semibold mb-3 flex items-center gap-2"><FiTrendingUp /> Быстрые действия</h3>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setTab('trending')} className="px-2 py-2 rounded-lg bg-gray-800 text-gray-300 text-sm flex items-center justify-center gap-2"><FiTrendingUp /> Тренды</button>
              <button type="button" onClick={() => setTab('recommended')} className="px-2 py-2 rounded-lg bg-gray-800 text-gray-300 text-sm flex items-center justify-center gap-2"><FiStar /> Рекоменд.</button>
            </div>
          </div>

          <div className="bg-gray-900/80 border border-gray-800 rounded-2xl p-4 text-sm text-gray-400">
            Тут только карточки. Полная страница проекта открывается по кнопке "Подробнее".
          </div>
        </div>
      </div>
    </Header>
  )
}
