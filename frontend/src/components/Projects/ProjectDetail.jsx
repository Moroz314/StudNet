import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  FiArrowLeft,
  FiUsers,
  FiCalendar,
  FiTag,
  FiMessageSquare,
  FiSettings,
  FiPlus,
  FiX,
  FiSearch,
  FiEdit2,
  FiLogOut,
  FiBriefcase,
  FiLayers,
  FiExternalLink,
  FiCheck,
} from 'react-icons/fi';
import Header from '../../ui/Header';
import {
  fetchProject,
  fetchProjectParticipants,
  createProjectInvitations,
  updateParticipantStatus,
  leaveProject,
  updateProject,
} from '../../store/slices/projects';
import { useUserSearch } from '../../hooks/useUserSearch';
import { channelAPI, feedAPI, normalizeAssetUrl } from '../../services/api';
import ProjectAnnouncementsTab from './ProjectAnnouncementsTab';

const CATEGORY_OPTIONS = [
  { value: 'technology', label: 'Технологии и IT' },
  { value: 'science', label: 'Наука' },
  { value: 'mathematics', label: 'Математика' },
  { value: 'physics', label: 'Физика' },
  { value: 'chemistry', label: 'Химия' },
  { value: 'biology', label: 'Биология' },
  { value: 'medicine', label: 'Медицина' },
  { value: 'engineering', label: 'Инженерия' },
  { value: 'art', label: 'Искусство' },
  { value: 'design', label: 'Дизайн' },
  { value: 'music', label: 'Музыка' },
  { value: 'literature', label: 'Литература' },
  { value: 'linguistics', label: 'Лингвистика' },
  { value: 'history', label: 'История' },
  { value: 'philosophy', label: 'Философия' },
  { value: 'economics', label: 'Экономика' },
  { value: 'business', label: 'Бизнес' },
  { value: 'marketing', label: 'Маркетинг' },
  { value: 'education', label: 'Образование' },
  { value: 'environment', label: 'Экология' },
  { value: 'social', label: 'Социальные проекты' },
  { value: 'other', label: 'Другое' },
];

export default function ProjectDetail() {
  const { projectId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { currentProject, isLoading, error } = useSelector((state) => state.projects);
  const { profile } = useSelector((state) => state.profile);
  const currentUserId = profile?.user_id || profile?.id;

  const [activeTab, setActiveTab] = useState('overview');
  const [formData, setFormData] = useState({ name: '', description: '', tags: [], create_chat: true, category: '' });
  const [newTag, setNewTag] = useState('');
  const [showAddParticipantModal, setShowAddParticipantModal] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const [showAddLinkModal, setShowAddLinkModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [projectChannel, setProjectChannel] = useState(null);
  const [channelName, setChannelName] = useState('');
  const [channelDescription, setChannelDescription] = useState('');
  const [channelLoading, setChannelLoading] = useState(false);
  const [isPublishedToFeed, setIsPublishedToFeed] = useState(false);

  const { searchQuery, setSearchQuery, results, isSearching, error: searchError, searchUsers, clearSearch } =
    useUserSearch(currentUserId);

  useEffect(() => {
    if (projectId) {
      dispatch(fetchProject(projectId));
      dispatch(fetchProjectParticipants(projectId));
    }
  }, [dispatch, projectId]);

  useEffect(() => {
    if (searchQuery) searchUsers(searchQuery);
  }, [searchQuery, searchUsers]);

  useEffect(() => {
    if (!currentProject) return;
    setFormData((prev) => ({
      ...prev,
      name: currentProject.name || prev.name || '',
      description: currentProject.description || prev.description || '',
      tags: currentProject.tags || prev.tags || [],
      category: currentProject.category || prev.category || '',
    }));
  }, [currentProject]);

  useEffect(() => {
    if (!projectId) return;
    channelAPI
      .getProjectChannel(projectId)
      .then((res) => {
        const data = res?.data || null;
        setProjectChannel(data);
        if (data) {
          setChannelName(data.name || '');
          setChannelDescription(data.description || '');
        }
      })
      .catch(() => setProjectChannel(null));

    feedAPI
      .getPostByProject(projectId)
      .then(() => setIsPublishedToFeed(true))
      .catch(() => setIsPublishedToFeed(false));
  }, [projectId]);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const addTag = () => {
    const cleaned = newTag.trim();
    if (cleaned && !formData.tags.includes(cleaned)) {
      setFormData((prev) => ({ ...prev, tags: [...prev.tags, cleaned] }));
      setNewTag('');
    }
  };

  const removeTag = (tagToRemove) =>
    setFormData((prev) => ({ ...prev, tags: prev.tags.filter((tag) => tag !== tagToRemove) }));

  const getStatusBadge = (status) => {
    switch (status) {
      case 'active':
        return { label: 'Активный', cls: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25' };
      case 'published':
        return { label: 'Опубликован в ленте', cls: 'text-violet-700 dark:text-violet-300 bg-violet-500/10 border-violet-500/25' };
      case 'completed':
        return { label: 'Завершён', cls: 'text-sky-700 dark:text-sky-400 bg-sky-500/10 border-sky-500/25' };
      case 'archived':
        return { label: 'В архиве', cls: 'text-zinc-600 dark:text-zinc-400 bg-zinc-500/10 border-zinc-500/25' };
      default:
        return { label: status || 'Черновик', cls: 'text-zinc-600 dark:text-zinc-400 bg-zinc-500/10 border-zinc-500/25' };
    }
  };

  const getParticipantStatusText = (status) => {
    switch (status) {
      case 'owner':
        return 'Владелец';
      case 'admin':
        return 'Администратор';
      case 'editor':
        return 'Редактор';
      case 'viewer':
        return 'Наблюдатель';
      default:
        return status;
    }
  };

  const getUserProfileFromParticipant = (participant) => {
    const p = participant || {};
    const u = p.user_profile || p.invited_user || p.user || {};
    return {
      user_id: p.user_id ?? u.user_id,
      name: u.name ?? p.name,
      lastname: u.lastname ?? p.lastname,
      username: u.username ?? p.username,
      avatar_path: normalizeAssetUrl(u.avatar_path ?? u.avatar_url ?? p.avatar_path ?? p.avatar_url),
    };
  };

  const participantsList = Array.isArray(currentProject?.participants) ? currentProject.participants : [];
  const currentParticipant = participantsList.find((p) => String(p.user_id) === String(currentUserId));
  const isCreator = String(currentProject?.created_by) === String(currentUserId);
  const canManageParticipants =
    isCreator || currentParticipant?.status === 'owner' || currentParticipant?.status === 'admin';

  const displayParticipants = (() => {
    const list = [...participantsList];
    const creatorId = currentProject?.created_by;
    const hasCreator = creatorId && list.some((p) => String(p.user_id) === String(creatorId));
    if (!hasCreator && currentProject?.creator?.user_id) {
      list.unshift({
        id: `creator-${currentProject.creator.user_id}`,
        user_id: currentProject.creator.user_id,
        status: 'owner',
        joined_at: currentProject.created_at,
        user_profile: currentProject.creator,
      });
    }
    return list;
  })();

  const existingParticipantIds = currentProject?.participants?.map((p) => p.user_id) || [];
  const availableUsers = results.filter((user) => !existingParticipantIds.includes(user.user_id));

  const handleAddParticipants = async () => {
    if (selectedUsers.length === 0) return;
    try {
      const userIds = selectedUsers.map((u) => u.user_id);
      await dispatch(createProjectInvitations({ projectId, userIds })).unwrap();
      setSelectedUsers([]);
      setShowAddParticipantModal(false);
      clearSearch();
      dispatch(fetchProject(projectId));
    } catch (err) {
      console.error('Failed to add participants:', err);
    }
  };

  const handleUpdateStatus = async (newStatus) => {
    if (!selectedParticipant) return;
    try {
      await dispatch(
        updateParticipantStatus({ projectId, participantUserId: selectedParticipant.user_id, status: newStatus })
      ).unwrap();
      setShowStatusModal(false);
      setSelectedParticipant(null);
      dispatch(fetchProject(projectId));
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const handleLeaveProject = async () => {
    if (!window.confirm('Вы уверены, что хотите покинуть проект?')) return;
    setIsLeaving(true);
    try {
      await dispatch(leaveProject(projectId)).unwrap();
      navigate('/projects');
    } catch (err) {
      console.error('Failed to leave project:', err);
      setIsLeaving(false);
    }
  };

  const getDisplayName = (url) => {
    try {
      const u = (url || '').startsWith('http') ? url : `https://${url}`;
      return new URL(u).hostname.replace(/^www\./, '');
    } catch {
      return url || 'Ссылка';
    }
  };

  const normalizeLink = (item) => {
    if (typeof item === 'string') return { name: getDisplayName(item), link: item };
    return {
      name: item?.name ?? item?.title ?? getDisplayName(item?.link || item?.url),
      link: item?.link ?? item?.url ?? '',
    };
  };

  const projectLinksList = (currentProject?.links || []).map(normalizeLink).filter((l) => l.link);

  const handleAddProjectLink = async () => {
    const url = newLinkUrl.trim();
    if (!url) return;
    const current = (currentProject?.links || []).map((l) => (typeof l === 'string' ? l : l?.link || l?.url)).filter(Boolean);
    try {
      await dispatch(updateProject({ projectId, projectData: { links: [...current, url] } })).unwrap();
      dispatch(fetchProject(projectId));
      setNewLinkUrl('');
      setShowAddLinkModal(false);
    } catch (err) {
      console.error('Failed to add link:', err);
    }
  };

  const handleRemoveProjectLink = async (index) => {
    const current = (currentProject?.links || []).map((l) => (typeof l === 'string' ? l : l?.link || l?.url)).filter(Boolean);
    try {
      await dispatch(updateProject({ projectId, projectData: { links: current.filter((_, i) => i !== index) } })).unwrap();
      dispatch(fetchProject(projectId));
    } catch (err) {
      console.error('Failed to remove link:', err);
    }
  };

  const handleCreateChannel = async () => {
    if (!channelName.trim()) return;
    try {
      setChannelLoading(true);
      const response = await channelAPI.createChannel({
        name: channelName.trim(),
        description: channelDescription.trim() || null,
        project_id: projectId,
      });
      setProjectChannel(response?.data || null);
    } catch {
      alert('Не удалось создать канал проекта');
    } finally {
      setChannelLoading(false);
    }
  };

  const handleUpdateChannel = async () => {
    if (!projectChannel?.id) return;
    try {
      setChannelLoading(true);
      const response = await channelAPI.updateChannel(projectChannel.id, {
        name: channelName.trim() || null,
        description: channelDescription.trim() || null,
      });
      setProjectChannel(response?.data || { ...projectChannel, name: channelName, description: channelDescription });
    } catch {
      alert('Не удалось обновить канал');
    } finally {
      setChannelLoading(false);
    }
  };

  const handleUnpublishFromFeed = async () => {
    try {
      await feedAPI.unpublishProject(projectId);
      setIsPublishedToFeed(false);
    } catch {
      alert('Не удалось снять проект с публикации');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        name: formData.name,
        description: formData.description,
        tags: formData.tags,
      };
      if (formData.category && formData.category.trim()) payload.category = formData.category;
      const result = await dispatch(updateProject({ projectId, projectData: payload }));
      if (result.meta.requestStatus === 'fulfilled') {
        setShowSettingsModal(false);
        dispatch(fetchProject(projectId));
      } else {
        alert('Не удалось сохранить изменения');
      }
    } catch {
      alert('Произошла ошибка при сохранении');
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none focus:border-violet-500';

  if (isLoading) {
    return (
      <Header>
        <div className="max-w-6xl mx-auto py-12 text-center text-sm text-zinc-500">Загрузка проекта...</div>
      </Header>
    );
  }

  if (error || !currentProject) {
    return (
      <Header>
        <div className="max-w-6xl mx-auto py-12 text-center">
          <p className="text-sm text-red-500 mb-3">
            {error ? (typeof error === 'string' ? error : error.detail || 'Ошибка загрузки проекта') : 'Проект не найден'}
          </p>
          <button
            onClick={() => navigate('/projects')}
            className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-sm font-medium"
          >
            Вернуться к проектам
          </button>
        </div>
      </Header>
    );
  }

  const statusMeta = getStatusBadge(currentProject.status);
  const mainWorkspace = currentProject.workspaces?.find((w) => w.is_main) || currentProject.workspaces?.[0];

  const tabs = [
    { id: 'overview', label: 'Обзор' },
    { id: 'workspaces', label: `Пространства (${currentProject.workspaces?.length || 0})` },
    { id: 'participants', label: `Команда (${displayParticipants.length})` },
    { id: 'announcements', label: 'Вакансии', icon: FiBriefcase },
  ];

  return (
    <Header>
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Project Header */}
        <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <button
                onClick={() => navigate('/projects')}
                className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0"
                aria-label="К списку проектов"
              >
                <FiArrowLeft size={17} />
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100 break-words">
                  {currentProject.name}
                </h1>
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <span className={`px-2.5 py-0.5 rounded-md text-xs font-medium border ${statusMeta.cls}`}>
                    {statusMeta.label}
                  </span>
                  <span className="text-zinc-500 text-xs tabular-nums">
                    Создан {new Date(currentProject.created_at).toLocaleDateString('ru-RU')}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {mainWorkspace && (
                <Link
                  to={`/projects/${currentProject.id}/workspaces/${mainWorkspace.id}`}
                  className="px-3.5 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <FiLayers size={14} /> Открыть Workspace
                </Link>
              )}
              <button
                onClick={() => setShowSettingsModal(true)}
                className="px-3.5 py-2 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <FiSettings size={14} /> Настройки
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="mt-5 pt-3 border-t border-zinc-200 dark:border-zinc-800 overflow-x-auto no-scrollbar">
            <nav className="flex gap-1.5 min-w-max">
              {tabs.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      activeTab === t.id
                        ? 'bg-violet-600 text-white'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {Icon && <Icon size={13} />}
                    {t.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Tab Body */}
        <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Stats Strip */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg p-3.5">
                  <div className="flex items-center gap-2 text-zinc-500 text-xs">
                    <FiUsers size={14} /> <span className="truncate">Участники</span>
                  </div>
                  <p className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums mt-1">
                    {displayParticipants.length}
                  </p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg p-3.5">
                  <div className="flex items-center gap-2 text-zinc-500 text-xs">
                    <FiLayers size={14} /> <span className="truncate">Пространства</span>
                  </div>
                  <p className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums mt-1">
                    {currentProject.workspaces?.length || 0}
                  </p>
                </div>
                <div className="bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg p-3.5">
                  <div className="flex items-center gap-2 text-zinc-500 text-xs">
                    <FiCalendar size={14} /> <span className="truncate">Дней</span>
                  </div>
                  <p className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums mt-1">
                    {Math.max(0, Math.floor((new Date() - new Date(currentProject.created_at)) / (1000 * 60 * 60 * 24)))}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-5">
                  <div>
                    <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-2">Описание</h2>
                    <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap break-words">
                      {currentProject.description || 'Описание отсутствует'}
                    </p>
                  </div>

                  {currentProject.tags?.length > 0 && (
                    <div>
                      <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-2 flex items-center gap-1.5">
                        <FiTag size={12} /> Теги
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {currentProject.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-2.5 py-0.5 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 rounded-md text-xs border border-zinc-200 dark:border-zinc-800"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Project Links */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-500">Внешние ссылки</h3>
                      {canManageParticipants && (
                        <button
                          onClick={() => setShowAddLinkModal(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-md text-xs font-medium"
                        >
                          <FiPlus size={12} /> Добавить
                        </button>
                      )}
                    </div>
                    {projectLinksList.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {projectLinksList.map((item, i) => (
                          <div
                            key={i}
                            className="flex items-center gap-2 px-3 py-1.5 bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg group"
                          >
                            <a
                              href={item.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline inline-flex items-center gap-1"
                            >
                              {item.name} <FiExternalLink size={11} />
                            </a>
                            {canManageParticipants && (
                              <button
                                onClick={() => handleRemoveProjectLink(i)}
                                className="text-zinc-400 hover:text-red-500"
                              >
                                <FiX size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-zinc-500 text-xs">Ссылки на репозитории и материалы не добавлены.</p>
                    )}
                  </div>
                </div>

                {/* Right Column Meta */}
                <div className="space-y-4">
                  <div className="p-4 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 space-y-2">
                    <div className="text-xs font-mono uppercase tracking-wider text-zinc-500">Категория</div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {CATEGORY_OPTIONS.find((c) => c.value === currentProject.category)?.label ||
                        currentProject.category ||
                        'Не указана'}
                    </p>
                  </div>

                  {currentProject.creator && (
                    <div className="p-4 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                      <div className="text-xs font-mono uppercase tracking-wider text-zinc-500">Руководитель</div>
                      <Link
                        to={`/user_profile/${currentProject.creator.user_id}`}
                        className="flex items-center gap-3 hover:opacity-90"
                      >
                        {currentProject.creator.avatar_path ? (
                          <img
                            src={normalizeAssetUrl(currentProject.creator.avatar_path)}
                            alt={currentProject.creator.name}
                            className="w-10 h-10 rounded-lg object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-violet-600 flex items-center justify-center text-white text-sm font-semibold shrink-0">
                            {(currentProject.creator.name?.[0] || 'U').toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {currentProject.creator.name} {currentProject.creator.lastname}
                          </p>
                          <p className="text-xs text-zinc-500 truncate">@{currentProject.creator.username}</p>
                        </div>
                      </Link>
                    </div>
                  )}
                </div>
              </div>

              {/* Channel & Feed Publication */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Канал проекта</h3>
                    {projectChannel && (
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-md">
                        Активен
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500">
                    Публичный канал для новостей проекта. Подписчики увидят его в разделе сообщений.
                  </p>
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={channelName}
                      onChange={(e) => setChannelName(e.target.value)}
                      placeholder="Название канала"
                      className="w-full px-3 py-2 bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-lg text-sm outline-none focus:border-violet-500"
                    />
                    <input
                      type="text"
                      value={channelDescription}
                      onChange={(e) => setChannelDescription(e.target.value)}
                      placeholder="Описание канала"
                      className="w-full px-3 py-2 bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-lg text-sm outline-none focus:border-violet-500"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!projectChannel ? (
                      <button
                        onClick={handleCreateChannel}
                        disabled={!channelName.trim() || channelLoading}
                        className="px-3.5 py-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold"
                      >
                        {channelLoading ? 'Создание...' : 'Создать канал'}
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={handleUpdateChannel}
                          disabled={channelLoading}
                          className="px-3.5 py-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold"
                        >
                          {channelLoading ? 'Сохранение...' : 'Сохранить'}
                        </button>
                        <Link
                          to="/chats"
                          state={{ openChat: { ...projectChannel, type: 'channel' } }}
                          className="px-3.5 py-2 bg-white dark:bg-[#111114] hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 rounded-lg text-xs font-medium"
                        >
                          Открыть канал
                        </Link>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Публикация в ленте</h3>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                          isPublishedToFeed
                            ? 'text-emerald-700 dark:text-emerald-400 border-emerald-500/25 bg-emerald-500/10'
                            : 'text-zinc-500 border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        {isPublishedToFeed ? 'Опубликован' : 'Скрыт'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500">
                      Опубликуйте публичную витрину проекта с описанием, файлами и репозиторием GitHub в общей ленте.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/projects/${projectId}/publish-feed`}
                      className="px-3.5 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-semibold"
                    >
                      {isPublishedToFeed ? 'Обновить публикацию' : 'Опубликовать в ленте'}
                    </Link>
                    {isPublishedToFeed && (
                      <button
                        onClick={handleUnpublishFromFeed}
                        className="px-3.5 py-2 bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 rounded-lg text-xs font-medium"
                      >
                        Снять
                      </button>
                    )}
                    <Link
                      to="/feed"
                      className="px-3.5 py-2 bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 rounded-lg text-xs font-medium"
                    >
                      Открыть ленту
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'participants' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Участники проекта</h2>
                <div className="flex flex-wrap gap-2">
                  {canManageParticipants && (
                    <button
                      onClick={() => setShowAddParticipantModal(true)}
                      className="px-3.5 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <FiPlus size={14} /> Пригласить
                    </button>
                  )}
                  {currentParticipant && currentParticipant.status !== 'owner' && (
                    <button
                      onClick={handleLeaveProject}
                      disabled={isLeaving}
                      className="px-3.5 py-2 bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <FiLogOut size={13} /> {isLeaving ? 'Выход...' : 'Покинуть проект'}
                    </button>
                  )}
                </div>
              </div>

              {displayParticipants.length > 0 ? (
                <div className="space-y-2.5">
                  {displayParticipants.map((participant) => {
                    const up = getUserProfileFromParticipant(participant);
                    const fullName = `${up.name || ''} ${up.lastname || ''}`.trim() || 'Пользователь';
                    const initials = (up.name?.[0] || 'U').toUpperCase();
                    return (
                      <div
                        key={participant.id || participant.user_id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg"
                      >
                        <Link to={`/user_profile/${up.user_id}`} className="flex items-center gap-3 min-w-0">
                          {up.avatar_path ? (
                            <img src={up.avatar_path} alt={fullName} className="w-10 h-10 rounded-lg object-cover shrink-0" />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-violet-600 flex items-center justify-center text-white font-semibold text-sm shrink-0">
                              {initials}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">{fullName}</p>
                            {up.username && <p className="text-xs text-zinc-500 truncate">@{up.username}</p>}
                          </div>
                        </Link>
                        <div className="flex items-center justify-between sm:justify-end gap-3">
                          <div className="sm:text-right">
                            <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300">
                              {getParticipantStatusText(participant.status)}
                            </span>
                            {participant.joined_at && (
                              <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                                с {new Date(participant.joined_at).toLocaleDateString('ru-RU')}
                              </p>
                            )}
                          </div>
                          {canManageParticipants && participant.status !== 'owner' && (
                            <button
                              onClick={() => {
                                setSelectedParticipant(participant);
                                setShowStatusModal(true);
                              }}
                              className="p-2 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                              title="Изменить роль"
                            >
                              <FiEdit2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-zinc-500 text-center py-8 text-sm">Участники отсутствуют</p>
              )}
            </div>
          )}

          {activeTab === 'workspaces' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Рабочие пространства</h2>
                <Link
                  to={`/projects/${currentProject.id}/workspaces/create`}
                  className="px-3.5 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
                >
                  <FiPlus size={14} /> Новое пространство
                </Link>
              </div>
              {currentProject.workspaces?.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {currentProject.workspaces.map((workspace) => (
                    <Link
                      key={workspace.id}
                      to={`/projects/${currentProject.id}/workspaces/${workspace.id}`}
                      className="block p-4 bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 rounded-lg transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{workspace.name}</h3>
                        {workspace.is_main && (
                          <span className="px-2 py-0.5 bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20 rounded text-[11px] font-medium shrink-0">
                            Основное
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 line-clamp-2">{workspace.description || 'Без описания'}</p>
                      <div className="mt-3 pt-2.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-[11px] text-zinc-500">
                        {workspace.chat ? (
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <FiMessageSquare size={12} /> {workspace.chat.name}
                          </span>
                        ) : (
                          <span>Workspace Studio</span>
                        )}
                        <span className="tabular-nums shrink-0">
                          {new Date(workspace.created_at).toLocaleDateString('ru-RU')}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-zinc-500 text-sm mb-3">Рабочие пространства ещё не созданы</p>
                  <Link
                    to={`/projects/${currentProject.id}/workspaces/create`}
                    className="inline-block px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-semibold"
                  >
                    Создать первое пространство
                  </Link>
                </div>
              )}
            </div>
          )}

          {activeTab === 'announcements' && (
            <ProjectAnnouncementsTab
              projectId={currentProject.id}
              workspaces={currentProject.workspaces || []}
              canCreate={isCreator || currentParticipant?.status === 'owner' || currentParticipant?.status === 'admin'}
              canManageAnnouncements={canManageParticipants}
            />
          )}
        </div>
      </div>

      {/* Add Participant Modal */}
      {showAddParticipantModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Пригласить в проект</h3>
              <button
                onClick={() => {
                  setShowAddParticipantModal(false);
                  setSelectedUsers([]);
                  clearSearch();
                }}
                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <FiX size={18} />
              </button>
            </div>

            <div className="mb-4">
              <div className="relative">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                <input
                  type="text"
                  placeholder="Поиск по имени или @username..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`${inputCls} pl-9`}
                />
              </div>
              {isSearching && <p className="text-zinc-500 text-xs mt-2">Поиск...</p>}
              {searchError && <p className="text-red-500 text-xs mt-2">{searchError}</p>}
              {availableUsers.length > 0 && (
                <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
                  {availableUsers.map((user) => {
                    const isSelected = selectedUsers.some((u) => u.user_id === user.user_id);
                    return (
                      <div
                        key={user.user_id}
                        onClick={() =>
                          setSelectedUsers((prev) =>
                            isSelected ? prev.filter((u) => u.user_id !== user.user_id) : [...prev, user]
                          )
                        }
                        className={`p-2.5 cursor-pointer flex items-center gap-2.5 transition-colors ${
                          isSelected ? 'bg-violet-500/10' : 'hover:bg-zinc-50 dark:hover:bg-zinc-900'
                        }`}
                      >
                        <div className="w-8 h-8 rounded-lg bg-violet-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                          {(user.name?.[0] || 'U').toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {user.name} {user.lastname}
                          </p>
                          <p className="text-xs text-zinc-500 truncate">@{user.username}</p>
                        </div>
                        {isSelected && <FiCheck className="text-violet-600 shrink-0" size={15} />}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedUsers.length > 0 && (
              <div className="mb-4 flex flex-wrap gap-1.5">
                {selectedUsers.map((user) => (
                  <span
                    key={user.user_id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-violet-500/10 text-violet-700 dark:text-violet-300 rounded-md text-xs font-medium"
                  >
                    {user.name} {user.lastname}
                    <button onClick={() => setSelectedUsers((p) => p.filter((u) => u.user_id !== user.user_id))}>
                      <FiX size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={handleAddParticipants}
                disabled={selectedUsers.length === 0}
                className="flex-1 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
              >
                Отправить приглашение
              </button>
              <button
                onClick={() => {
                  setShowAddParticipantModal(false);
                  setSelectedUsers([]);
                  clearSearch();
                }}
                className="px-4 py-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-medium"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Update Status Modal */}
      {showStatusModal && selectedParticipant && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 w-full max-w-sm shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Роль участника</h3>
              <button
                onClick={() => {
                  setShowStatusModal(false);
                  setSelectedParticipant(null);
                }}
                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <FiX size={18} />
              </button>
            </div>
            <div className="space-y-2 mb-4">
              {['admin', 'editor', 'viewer'].map((st) => (
                <button
                  key={st}
                  onClick={() => handleUpdateStatus(st)}
                  disabled={selectedParticipant.status === st}
                  className={`w-full px-3.5 py-2.5 rounded-lg text-left text-sm font-medium transition-colors ${
                    selectedParticipant.status === st
                      ? 'bg-violet-600 text-white'
                      : 'bg-zinc-50 dark:bg-[#18181b] hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {getParticipantStatusText(st)}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                setShowStatusModal(false);
                setSelectedParticipant(null);
              }}
              className="w-full py-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-medium"
            >
              Закрыть
            </button>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Настройки проекта</h3>
              <button
                onClick={() => {
                  setShowSettingsModal(false);
                  setNewTag('');
                }}
                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <FiX size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Название *</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  required
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Категория *</label>
                <select
                  name="category"
                  value={formData.category}
                  onChange={handleInputChange}
                  required
                  className={inputCls}
                >
                  <option value="" disabled>
                    Выберите категорию
                  </option>
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Описание *</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  required
                  rows={4}
                  className={`${inputCls} resize-none`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Теги</label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addTag();
                      }
                    }}
                    className={inputCls}
                    placeholder="Добавить тег..."
                  />
                  <button
                    type="button"
                    onClick={addTag}
                    className="px-3.5 py-2 bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-lg text-xs font-medium shrink-0"
                  >
                    +
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {formData.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-violet-500/10 text-violet-700 dark:text-violet-300 rounded-md text-xs"
                    >
                      {tag}
                      <button type="button" onClick={() => removeTag(tag)}>
                        <FiX size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-semibold"
                >
                  Сохранить изменения
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsModal(false);
                    setNewTag('');
                  }}
                  className="px-4 py-2.5 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-medium"
                >
                  Отмена
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Project Link Modal */}
      {showAddLinkModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Добавить ссылку</h3>
              <button
                onClick={() => {
                  setShowAddLinkModal(false);
                  setNewLinkUrl('');
                }}
                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <FiX size={18} />
              </button>
            </div>
            <div className="mb-4">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                URL (GitHub, arXiv, Figma, Telegram...)
              </label>
              <input
                type="url"
                value={newLinkUrl}
                onChange={(e) => setNewLinkUrl(e.target.value)}
                placeholder="https://..."
                className={inputCls}
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleAddProjectLink}
                disabled={!newLinkUrl.trim()}
                className="flex-1 py-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold"
              >
                Добавить
              </button>
              <button
                onClick={() => {
                  setShowAddLinkModal(false);
                  setNewLinkUrl('');
                }}
                className="px-4 py-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-medium"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}
    </Header>
  );
}
