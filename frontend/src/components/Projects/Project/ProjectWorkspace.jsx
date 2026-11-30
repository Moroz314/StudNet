import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  FiArrowLeft,
  FiSettings,
  FiPlus,
  FiX,
  FiUploadCloud,
  FiSearch,
  FiTrash2,
  FiPlay,
  FiPause,
  FiRotateCcw,
  FiCheckSquare,
  FiMessageSquare,
  FiBarChart2,
  FiCalendar,
  FiCode,
  FiFolder,
  FiBookOpen,
  FiGrid,
  FiLayout,
  FiUsers,
  FiUserPlus,
  FiActivity,
  FiClock,
  FiBarChart,
  FiCheck,
  FiLock,
  FiUnlock,
} from 'react-icons/fi';

import { KanbanBoard } from './KanbanBoard';
import { DeadlineCalendar } from './DeadlineCalendar';
import { FileCard } from './FileCard';
import { LinksSection } from './SilkiProj';
import WorkspaceWhiteboard from './WorkspaceWhiteboard';
import WorkspaceDocs from './WorkspaceDocs';
import WorkspaceCodeHub from './WorkspaceCodeHub';
import WorkspaceAnalytics from './WorkspaceAnalytics';
import WorkspaceEmbeddedChat from './WorkspaceEmbeddedChat';

import {
  fetchProjectFiles,
  uploadProjectFile,
  deleteProjectFile,
  updateWorkspace,
  deleteWorkspace,
  fetchProject,
  fetchWorkspaceParticipants,
  addWorkspaceParticipants,
  removeWorkspaceParticipant,
} from '../../../store/slices/projects';
import { normalizeAssetUrl, projectsAPI, studioAPI, formatApiError } from '../../../services/api';

const TABS = [
  { id: 'overview', label: 'Обзор', icon: FiGrid },
  { id: 'kanban', label: 'Канбан', icon: FiCheckSquare },
  { id: 'whiteboard', label: 'Доска', icon: FiLayout },
  { id: 'docs', label: 'Документы', icon: FiBookOpen },
  { id: 'files', label: 'Файлы', icon: FiFolder },
  { id: 'code', label: 'Код & GitHub', icon: FiCode },
  { id: 'calendar', label: 'Календарь', icon: FiCalendar },
  { id: 'analytics', label: 'Аналитика', icon: FiBarChart2 },
  { id: 'chat', label: 'Чат и Команда', icon: FiMessageSquare },
];

export default function ProjectWorkspace({ workspace, project, tasks = [] }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const { profile } = useSelector((state) => state.profile);
  const myUserId = profile?.user_id || profile?.id;

  const { projectFiles = [], projectFilesLoading, uploadFileLoading } = useSelector((state) => state.projects);

  const projectId = project?.id;
  const workspaceId = workspace?.id;

  const [activeTab, setActiveTab] = useState('overview');

  // Overview Studio data: Polls, Activity, Quick counts
  const [polls, setPolls] = useState([]);
  const [activity, setActivity] = useState([]);
  const [boardsCount, setBoardsCount] = useState(0);
  const [docsCount, setDocsCount] = useState(0);

  // Poll modal
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollMultiple, setPollMultiple] = useState(false);
  const [creatingPoll, setCreatingPoll] = useState(false);

  // External Link modal
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [newLinkUrl, setNewLinkUrl] = useState('');

  // Files drag & preview
  const [fileSearch, setFileSearch] = useState('');
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);

  // Settings & Invite modals
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteSearch, setInviteSearch] = useState('');
  const [selectedInviteIds, setSelectedInviteIds] = useState([]);
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');

  // Pomodoro Focus Timer
  const [pomoMode, setPomoMode] = useState('focus'); // focus (25m) | break (5m)
  const [pomoSeconds, setPomoSeconds] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  useEffect(() => {
    if (!pomoRunning) return;
    const id = setInterval(() => {
      setPomoSeconds((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          const nextMode = pomoMode === 'focus' ? 'break' : 'focus';
          setPomoMode(nextMode);
          return nextMode === 'focus' ? 25 * 60 : 5 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [pomoRunning, pomoMode]);

  // Workspace participants & permissions
  const workspaceParticipants = useMemo(
    () => (Array.isArray(workspace?.participants) ? workspace.participants : []),
    [workspace?.participants]
  );

  const projectParticipants = useMemo(
    () => (Array.isArray(project?.participants) ? project.participants : []),
    [project?.participants]
  );

  const participantsMap = useMemo(() => {
    const map = {};
    [...projectParticipants, ...workspaceParticipants].forEach((p) => {
      if (p?.user_id != null) map[p.user_id] = p;
    });
    return map;
  }, [projectParticipants, workspaceParticipants]);

  const canManageWorkspace = useMemo(() => {
    if (!myUserId) return false;
    if (String(project?.created_by) === String(myUserId)) return true;
    const meProject = projectParticipants.find((p) => String(p.user_id) === String(myUserId));
    if (meProject && ['owner', 'admin'].includes(meProject.status)) return true;
    const meWs = workspaceParticipants.find((p) => String(p.user_id) === String(myUserId));
    return Boolean(meWs && ['owner', 'admin'].includes(meWs.status));
  }, [myUserId, project?.created_by, projectParticipants, workspaceParticipants]);

  // Load files & studio overview data
  const loadOverviewStudio = useCallback(async () => {
    if (!projectId || !workspaceId) return;
    const [pRes, aRes, bRes, dRes] = await Promise.allSettled([
      studioAPI.listPolls(projectId, workspaceId),
      studioAPI.listActivity(projectId, workspaceId, 20),
      studioAPI.listBoards(projectId, workspaceId),
      studioAPI.listDocs(projectId, workspaceId),
    ]);
    if (pRes.status === 'fulfilled') setPolls(Array.isArray(pRes.value.data) ? pRes.value.data : []);
    if (aRes.status === 'fulfilled') setActivity(Array.isArray(aRes.value.data) ? aRes.value.data : []);
    if (bRes.status === 'fulfilled') setBoardsCount(Array.isArray(bRes.value.data) ? bRes.value.data.length : 0);
    if (dRes.status === 'fulfilled') setDocsCount(Array.isArray(dRes.value.data) ? dRes.value.data.length : 0);
  }, [projectId, workspaceId]);

  useEffect(() => {
    if (!projectId || !workspaceId) return;
    dispatch(fetchProjectFiles({ projectId, workspaceId, limit: 100, offset: 0 }));
    loadOverviewStudio();
  }, [dispatch, projectId, workspaceId, loadOverviewStudio]);

  // Live WS sync for polls
  useEffect(() => {
    const onStudioEvent = (e) => {
      const { event, data } = e.detail || {};
      if (!data || String(data.workspace_id) !== String(workspaceId)) return;
      if (event === 'workspace_poll_updated' && data.poll) {
        setPolls((prev) => {
          const exists = prev.some((p) => String(p.id) === String(data.poll.id));
          return exists ? prev.map((p) => (String(p.id) === String(data.poll.id) ? data.poll : p)) : [data.poll, ...prev];
        });
      }
    };
    window.addEventListener('studnet:studio_event', onStudioEvent);
    return () => window.removeEventListener('studnet:studio_event', onStudioEvent);
  }, [workspaceId]);

  // File handlers (FIXED arg order for getProjectFileDownloadUrl!)
  const handleFilesUpload = async (fileList) => {
    const arr = Array.from(fileList || []);
    if (!arr.length || !projectId || !workspaceId) return;
    for (const file of arr) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('workspace_id', workspaceId);
      try {
        await dispatch(uploadProjectFile({ projectId, workspaceId, formData })).unwrap();
      } catch (err) {
        console.error('Upload error:', err);
      }
    }
  };

  const handleDownloadFile = async (file) => {
    if (!file?.id || !projectId || !workspaceId) return;
    try {
      let url = normalizeAssetUrl(file.download_url);
      if (!url) {
        const { data } = await projectsAPI.getProjectFileDownloadUrl(projectId, file.id, workspaceId);
        url = normalizeAssetUrl(data?.url || data?.download_url);
      }
      if (!url) throw new Error('Download URL missing');
      const a = document.createElement('a');
      a.href = url;
      a.download = file.original_filename || 'file';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      console.error('Download failed:', err);
    }
  };

  const handleDeleteFile = async (file) => {
    if (!file?.id || !window.confirm(`Удалить файл «${file.original_filename}»?`)) return;
    try {
      await dispatch(deleteProjectFile({ projectId, workspaceId, fileId: file.id })).unwrap();
    } catch (err) {
      console.error(err);
    }
  };

  // Workspace Settings & Delete
  const openSettings = () => {
    setEditName(workspace?.name || '');
    setEditDescription(workspace?.description || '');
    setShowSettingsModal(true);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!editName.trim() || savingSettings) return;
    setSavingSettings(true);
    try {
      await dispatch(
        updateWorkspace({
          projectId,
          workspaceId,
          workspaceData: { name: editName.trim(), description: editDescription.trim() },
        })
      ).unwrap();
      dispatch(fetchProject(projectId));
      setShowSettingsModal(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!window.confirm(`Удалить рабочее пространство «${workspace?.name}» навсегда?`)) return;
    try {
      await dispatch(deleteWorkspace({ projectId, workspaceId })).unwrap();
      navigate(`/projects/${projectId}`);
    } catch (err) {
      alert(formatApiError(err));
    }
  };

  // Invite Project Participants to Workspace (FIXED: reads flat pp.name/lastname/username!)
  const availableToInvite = useMemo(() => {
    const wsIds = new Set(workspaceParticipants.map((p) => String(p.user_id)));
    const q = inviteSearch.trim().toLowerCase();
    return projectParticipants.filter((pp) => {
      if (wsIds.has(String(pp.user_id))) return false;
      if (!q) return true;
      const full = `${pp.name || ''} ${pp.lastname || ''} ${pp.username || ''}`.toLowerCase();
      return full.includes(q);
    });
  }, [projectParticipants, workspaceParticipants, inviteSearch]);

  const handleInviteSelected = async () => {
    if (!selectedInviteIds.length || inviting) return;
    setInviting(true);
    setInviteError('');
    try {
      await dispatch(
        addWorkspaceParticipants({
          projectId,
          workspaceId,
          userIds: selectedInviteIds,
        })
      ).unwrap();
      dispatch(fetchWorkspaceParticipants({ projectId, workspaceId }));
      setSelectedInviteIds([]);
      setShowInviteModal(false);
    } catch (err) {
      setInviteError(formatApiError(err));
    } finally {
      setInviting(false);
    }
  };

  const handleRemoveParticipant = async (userId) => {
    if (!window.confirm('Убрать участника из этого рабочего пространства?')) return;
    try {
      await dispatch(
        removeWorkspaceParticipant({ projectId, workspaceId, participantUserId: userId })
      ).unwrap();
    } catch (err) {
      console.error(err);
    }
  };

  // External Links
  const handleAddExternalLink = async (e) => {
    e.preventDefault();
    if (!newLinkUrl.trim()) return;
    const existing = Array.isArray(workspace?.links) ? workspace.links : [];
    try {
      await dispatch(
        updateWorkspace({
          projectId,
          workspaceId,
          workspaceData: { links: [...existing, newLinkUrl.trim()] },
        })
      ).unwrap();
      dispatch(fetchProject(projectId));
      setNewLinkUrl('');
      setShowLinkModal(false);
    } catch (err) {
      console.error(err);
    }
  };

  const handleRemoveExternalLink = async (idx) => {
    const existing = Array.isArray(workspace?.links) ? workspace.links : [];
    const next = existing.filter((_, i) => i !== idx);
    try {
      await dispatch(updateWorkspace({ projectId, workspaceId, workspaceData: { links: next } })).unwrap();
      dispatch(fetchProject(projectId));
    } catch (err) {
      console.error(err);
    }
  };

  // Team Polls handlers
  const handleCreatePoll = async (e) => {
    e.preventDefault();
    const cleanedOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || cleanedOpts.length < 2 || creatingPoll) return;
    setCreatingPoll(true);
    try {
      const { data } = await studioAPI.createPoll(projectId, workspaceId, {
        question: pollQuestion.trim(),
        options: cleanedOpts,
        allow_multiple: pollMultiple,
      });
      setPolls((prev) => [data, ...prev]);
      setPollQuestion('');
      setPollOptions(['', '']);
      setPollMultiple(false);
      setShowPollModal(false);
    } catch (err) {
      console.error(err);
    } finally {
      setCreatingPoll(false);
    }
  };

  const handleVotePoll = async (pollId, optionId) => {
    try {
      const { data } = await studioAPI.votePoll(projectId, workspaceId, pollId, optionId);
      setPolls((prev) => prev.map((p) => (p.id === data.id ? data : p)));
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleClosePoll = async (pollId) => {
    try {
      const { data } = await studioAPI.closePoll(projectId, workspaceId, pollId);
      setPolls((prev) => prev.map((p) => (p.id === data.id ? data : p)));
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeletePoll = async (pollId) => {
    if (!window.confirm('Удалить опрос?')) return;
    try {
      await studioAPI.deletePoll(projectId, workspaceId, pollId);
      setPolls((prev) => prev.filter((p) => p.id !== pollId));
    } catch (err) {
      console.error(err);
    }
  };

  // Task metrics for Overview
  const taskStats = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === 'done').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress' || t.status === 'review').length;
    const overdue = tasks.filter(
      (t) => t.status !== 'done' && t.status !== 'cancelled' && t.deadline && new Date(t.deadline) < new Date()
    ).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    return { total, done, inProgress, overdue, pct };
  }, [tasks]);

  const filteredFiles = useMemo(() => {
    const q = fileSearch.trim().toLowerCase();
    if (!q) return projectFiles;
    return projectFiles.filter((f) => (f.original_filename || '').toLowerCase().includes(q));
  }, [projectFiles, fileSearch]);

  const formatPomo = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="max-w-[1600px] mx-auto space-y-4 sm:space-y-5">
      {/* STUDIO HEADER */}
      <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Left: Breadcrumb + Title */}
          <div className="min-w-0">
            <button
              onClick={() => navigate(`/projects/${projectId}`)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-violet-600 dark:hover:text-violet-400 transition-colors mb-1"
            >
              <FiArrowLeft size={13} /> {project?.name || 'К проекту'}
            </button>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
                {workspace?.name || 'Рабочее пространство'}
              </h1>
              {workspace?.is_main && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20">
                  Основное
                </span>
              )}
            </div>
            {workspace?.description && (
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2">
                {workspace.description}
              </p>
            )}
          </div>

          {/* Right: Focus Timer + Members Stack + Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Minimalist Focus Timer */}
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800">
              <FiClock size={13} className="text-violet-600 dark:text-violet-400 shrink-0" />
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                {pomoMode === 'focus' ? 'Фокус' : 'Перерыв'}
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100 w-11 text-center">
                {formatPomo(pomoSeconds)}
              </span>
              <button
                onClick={() => setPomoRunning((r) => !r)}
                className="p-1 rounded-md bg-violet-600 text-white hover:bg-violet-700 transition-colors"
                title={pomoRunning ? 'Пауза' : 'Старт таймера фокуса'}
              >
                {pomoRunning ? <FiPause size={11} /> : <FiPlay size={11} />}
              </button>
              <button
                onClick={() => {
                  setPomoRunning(false);
                  setPomoSeconds(pomoMode === 'focus' ? 25 * 60 : 5 * 60);
                }}
                className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                title="Сбросить"
              >
                <FiRotateCcw size={11} />
              </button>
            </div>

            {/* Members avatar stack */}
            <div className="hidden sm:flex items-center -space-x-1.5">
              {workspaceParticipants.slice(0, 5).map((p) => {
                const label = [p.name, p.lastname].filter(Boolean).join(' ') || p.username || 'U';
                return (
                  <div
                    key={p.user_id}
                    title={label}
                    className="w-8 h-8 rounded-lg bg-zinc-800 dark:bg-zinc-700 text-white text-xs font-semibold flex items-center justify-center ring-2 ring-white dark:ring-[#111114] overflow-hidden"
                  >
                    {p.avatar_url ? (
                      <img src={p.avatar_url} alt={label} className="w-full h-full object-cover" />
                    ) : (
                      label.slice(0, 2).toUpperCase()
                    )}
                  </div>
                );
              })}
              {workspaceParticipants.length > 5 && (
                <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-semibold flex items-center justify-center ring-2 ring-white dark:ring-[#111114]">
                  +{workspaceParticipants.length - 5}
                </div>
              )}
            </div>

            {canManageWorkspace && (
              <>
                <button
                  onClick={() => {
                    setInviteError('');
                    setSelectedInviteIds([]);
                    setShowInviteModal(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold transition-colors"
                >
                  <FiUserPlus size={13} /> <span>Участник</span>
                </button>
                <button
                  onClick={openSettings}
                  className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 transition-colors"
                  title="Настройки пространства"
                >
                  <FiSettings size={15} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Studio Navigation Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-3.5 mt-3.5 border-t border-zinc-200 dark:border-zinc-800">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const badge =
              tab.id === 'kanban'
                ? tasks.length
                : tab.id === 'files'
                ? projectFiles.length
                : tab.id === 'whiteboard' && boardsCount > 0
                ? boardsCount
                : tab.id === 'docs' && docsCount > 0
                ? docsCount
                : null;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0 ${
                  active
                    ? 'bg-violet-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
                {badge != null && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-mono tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: STUDIO OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Architectural Module Launch Grid (Zero rainbow AI gradients, zero emojis) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              onClick={() => setActiveTab('whiteboard')}
              className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 text-left group"
            >
              <div className="flex items-center justify-between mb-3.5">
                <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 group-hover:text-violet-600 dark:group-hover:text-violet-400 group-hover:border-violet-500/40">
                  <FiLayout size={17} />
                </div>
                <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400">
                  {boardsCount} досок
                </span>
              </div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400">
                Интерактивная доска
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                Архитектурные схемы, стикеры, связи и экспорт в PNG
              </p>
            </button>

            <button
              onClick={() => setActiveTab('docs')}
              className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 text-left group"
            >
              <div className="flex items-center justify-between mb-3.5">
                <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 group-hover:text-violet-600 dark:group-hover:text-violet-400 group-hover:border-violet-500/40">
                  <FiBookOpen size={17} />
                </div>
                <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400">
                  {docsCount} док.
                </span>
              </div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400">
                База знаний (Wiki)
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                Технические задания, спецификации и протоколы в Markdown
              </p>
            </button>

            <button
              onClick={() => setActiveTab('kanban')}
              className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 text-left group"
            >
              <div className="flex items-center justify-between mb-3.5">
                <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 group-hover:text-violet-600 dark:group-hover:text-violet-400 group-hover:border-violet-500/40">
                  <FiCheckSquare size={17} />
                </div>
                <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400">
                  {taskStats.pct}% готово
                </span>
              </div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400">
                Канбан и задачи ({taskStats.total})
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
                В работе: {taskStats.inProgress} · Просрочено: {taskStats.overdue}
              </p>
              <div className="mt-3 h-1 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-violet-600 transition-all duration-300"
                  style={{ width: `${taskStats.pct}%` }}
                />
              </div>
            </button>

            <button
              onClick={() => setActiveTab('code')}
              className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 text-left group"
            >
              <div className="flex items-center justify-between mb-3.5">
                <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 group-hover:text-violet-600 dark:group-hover:text-violet-400 group-hover:border-violet-500/40">
                  <FiCode size={17} />
                </div>
                <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400">
                  {(workspace?.github_links || []).length} репо
                </span>
              </div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400">
                Код, GitHub и сниппеты
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                Дерево репозитория, история коммитов и база фрагментов кода
              </p>
            </button>
          </div>

          {/* Overview 3-Column Bento Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
            {/* Team Polls */}
            <div className="lg:col-span-5 p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <FiBarChart className="text-zinc-500" size={15} /> Командные голосования
                </h3>
                <button
                  onClick={() => setShowPollModal(true)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium transition-colors"
                >
                  <FiPlus size={13} /> Опрос
                </button>
              </div>

              {polls.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  Создайте голосование для согласования архитектуры, стека или графика встреч.
                </div>
              ) : (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {polls.map((poll) => {
                    const totalVotes = (poll.options || []).reduce((acc, o) => acc + (o.votes?.length || 0), 0);
                    return (
                      <div
                        key={poll.id}
                        className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">{poll.question}</h4>
                            <p className="text-[11px] text-zinc-500 tabular-nums mt-0.5">
                              {poll.creator_name || 'Участник'} · {totalVotes} голос(ов)
                              {poll.is_closed ? ' · Закрыт' : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => handleToggleClosePoll(poll.id)}
                              className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                              title={poll.is_closed ? 'Открыть голосование' : 'Закрыть голосование'}
                            >
                              {poll.is_closed ? <FiUnlock size={13} /> : <FiLock size={13} />}
                            </button>
                            <button
                              onClick={() => handleDeletePoll(poll.id)}
                              className="p-1.5 text-zinc-400 hover:text-red-500"
                              title="Удалить"
                            >
                              <FiTrash2 size={13} />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {(poll.options || []).map((opt) => {
                            const votes = opt.votes || [];
                            const voted = votes.includes(myUserId);
                            const pct = totalVotes ? Math.round((votes.length / totalVotes) * 100) : 0;
                            return (
                              <button
                                key={opt.id}
                                disabled={poll.is_closed}
                                onClick={() => handleVotePoll(poll.id, opt.id)}
                                className={`relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left transition-colors ${
                                  voted
                                    ? 'border-violet-500/60 bg-violet-500/5'
                                    : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-white dark:bg-[#111114]'
                                } disabled:cursor-default`}
                              >
                                <div
                                  className="absolute inset-y-0 left-0 bg-violet-500/12 transition-all duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                                <div className="relative flex items-center justify-between gap-2 text-xs">
                                  <span className="font-medium text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                                    {voted && <FiCheck className="text-violet-600 dark:text-violet-400 shrink-0" size={12} />}
                                    {opt.text}
                                  </span>
                                  <span className="font-mono text-[11px] tabular-nums text-zinc-500 shrink-0">
                                    {votes.length} ({pct}%)
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Activity Feed */}
            <div className="lg:col-span-4 p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 space-y-4">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <FiActivity className="text-zinc-500" size={15} /> Журнал активности
              </h3>
              {activity.length === 0 ? (
                <p className="text-xs text-zinc-500 py-8 text-center">
                  Изменения досок, документов, сниппетов и голосований появятся здесь.
                </p>
              ) : (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {activity.map((act) => (
                    <div key={act.id} className="flex items-start gap-2.5 text-xs">
                      <div className="w-1.5 h-1.5 rounded-full bg-violet-500 mt-1.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-zinc-800 dark:text-zinc-200">
                          <span className="font-semibold">{act.user_name || 'Участник'}</span>{' '}
                          <span className="text-zinc-600 dark:text-zinc-400">{act.summary}</span>
                        </div>
                        <div className="text-[11px] font-mono text-zinc-400 tabular-nums mt-0.5">
                          {act.created_at ? new Date(act.created_at).toLocaleString('ru-RU') : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* External Links */}
            <div className="lg:col-span-3 p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800">
              <LinksSection
                links={workspace?.links || []}
                onAddLink={() => setShowLinkModal(true)}
                onRemoveLink={handleRemoveExternalLink}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KANBAN */}
      {activeTab === 'kanban' && (
        <KanbanBoard
          tasks={tasks}
          workspaceId={workspaceId}
          projectId={projectId}
          participants={workspaceParticipants}
        />
      )}

      {/* TAB 3: WHITEBOARD */}
      {activeTab === 'whiteboard' && (
        <WorkspaceWhiteboard projectId={projectId} workspaceId={workspaceId} tasks={tasks} />
      )}

      {/* TAB 4: WIKI / DOCS */}
      {activeTab === 'docs' && <WorkspaceDocs projectId={projectId} workspaceId={workspaceId} />}

      {/* TAB 5: FILES VAULT */}
      {activeTab === 'files' && (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFiles(true);
            }}
            onDragLeave={() => setIsDraggingFiles(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFiles(false);
              handleFilesUpload(e.dataTransfer.files);
            }}
            className={`p-6 rounded-2xl border-2 border-dashed transition-all text-center ${
              isDraggingFiles
                ? 'border-purple-500 bg-purple-500/10'
                : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFilesUpload(e.target.files);
                e.target.value = '';
              }}
            />
            <FiUploadCloud className="mx-auto text-3xl text-purple-500 mb-2" />
            <p className="text-sm font-semibold text-gray-900 dark:text-white">
              Перетащите файлы сюда или{' '}
              <button
                onClick={() => fileInputRef.current?.click()}
                className="text-purple-600 dark:text-purple-400 underline"
              >
                выберите на компьютере
              </button>
            </p>
            <p className="text-xs text-gray-500 mt-1">
              {uploadFileLoading ? 'Загрузка файлов в хранилище...' : 'Поддерживается мультизагрузка документов, макетов, архивов и медиа'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
              <input
                value={fileSearch}
                onChange={(e) => setFileSearch(e.target.value)}
                placeholder="Поиск файлов..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
              />
            </div>
            <span className="text-xs text-gray-500">Файлов: {filteredFiles.length}</span>
          </div>

          {projectFilesLoading ? (
            <div className="py-12 text-center text-gray-400">Загрузка файлов...</div>
          ) : filteredFiles.length === 0 ? (
            <div className="py-12 text-center text-gray-500 rounded-2xl bg-white dark:bg-gray-900/60 border border-gray-200 dark:border-gray-800">
              Файлов пока нет
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredFiles.map((file) => (
                <FileCard
                  key={file.id}
                  file={file}
                  participantsMap={participantsMap}
                  onDownload={handleDownloadFile}
                  onDelete={handleDeleteFile}
                  onPreview={(f, url) => setPreviewFile({ file: f, url })}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: CODE & GITHUB */}
      {activeTab === 'code' && (
        <WorkspaceCodeHub projectId={projectId} workspaceId={workspaceId} workspace={workspace} />
      )}

      {/* TAB 7: CALENDAR */}
      {activeTab === 'calendar' && (
        <DeadlineCalendar tasks={tasks} workspaceId={workspaceId} projectId={projectId} />
      )}

      {/* TAB 8: ANALYTICS */}
      {activeTab === 'analytics' && (
        <WorkspaceAnalytics
          projectId={projectId}
          workspaceId={workspaceId}
          tasks={tasks}
          participants={workspaceParticipants}
        />
      )}

      {/* TAB 9: EMBEDDED CHAT & TEAM */}
      {activeTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <WorkspaceEmbeddedChat workspace={workspace} project={project} participants={workspaceParticipants} />
          </div>
          <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <FiUsers className="text-purple-500" /> Команда пространства ({workspaceParticipants.length})
              </h3>
              {canManageWorkspace && (
                <button
                  onClick={() => setShowInviteModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold flex items-center gap-1"
                >
                  <FiUserPlus size={12} /> Добавить
                </button>
              )}
            </div>

            <div className="space-y-2.5 max-h-[500px] overflow-y-auto">
              {workspaceParticipants.map((p) => {
                const fullName = [p.name, p.lastname].filter(Boolean).join(' ') || p.username || `ID ${p.user_id}`;
                const isSelf = String(p.user_id) === String(myUserId);
                return (
                  <div
                    key={p.user_id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-800"
                  >
                    <div
                      onClick={() => navigate(`/user/${p.user_id}`)}
                      className="flex items-center gap-3 min-w-0 cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center overflow-hidden shrink-0">
                        {p.avatar_url ? (
                          <img src={p.avatar_url} alt={fullName} className="w-full h-full object-cover" />
                        ) : (
                          fullName.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-gray-900 dark:text-white truncate">{fullName}</div>
                        <div className="text-xs text-gray-500 truncate">
                          @{p.username || 'user'} • {p.role || 'участник'} ({p.status || 'member'})
                        </div>
                      </div>
                    </div>

                    {canManageWorkspace && !isSelf && p.status !== 'owner' && (
                      <button
                        onClick={() => handleRemoveParticipant(p.user_id)}
                        className="p-2 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10"
                        title="Убрать из пространства"
                      >
                        <FiTrash2 size={14} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* IMAGE PREVIEW LIGHTBOX */}
      {previewFile && (
        <div
          onClick={() => setPreviewFile(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div onClick={(e) => e.stopPropagation()} className="relative max-w-4xl w-full text-center">
            <button
              onClick={() => setPreviewFile(null)}
              className="absolute -top-10 right-0 text-white/80 hover:text-white p-2"
            >
              <FiX size={24} />
            </button>
            <img
              src={previewFile.url}
              alt={previewFile.file?.original_filename}
              className="max-h-[80vh] mx-auto rounded-2xl shadow-2xl object-contain"
            />
            <div className="mt-3 text-sm text-white/90">{previewFile.file?.original_filename}</div>
          </div>
        </div>
      )}

      {/* CREATE POLL MODAL */}
      {showPollModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Новый опрос команды</h3>
              <button onClick={() => setShowPollModal(false)} className="text-gray-400">
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={handleCreatePoll} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Вопрос *</label>
                <input
                  required
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Какой дизайн выберем для главной?"
                  className="w-full px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-medium text-gray-500">Варианты ответа</label>
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex gap-2">
                    <input
                      required={idx < 2}
                      value={opt}
                      onChange={(e) =>
                        setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                      }
                      placeholder={`Вариант ${idx + 1}`}
                      className="flex-1 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 text-gray-400 hover:text-red-500"
                      >
                        <FiX size={15} />
                      </button>
                    )}
                  </div>
                ))}
                {pollOptions.length < 8 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions((prev) => [...prev, ''])}
                    className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                  >
                    + Добавить вариант
                  </button>
                )}
              </div>
              <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pollMultiple}
                  onChange={(e) => setPollMultiple(e.target.checked)}
                  className="rounded text-purple-600"
                />
                Разрешить выбор нескольких вариантов
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPollModal(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-sm"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={creatingPoll}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold"
                >
                  Создать
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD EXTERNAL LINK MODAL */}
      {showLinkModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Добавить внешнюю ссылку</h3>
              <button onClick={() => setShowLinkModal(false)} className="text-gray-400">
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={handleAddExternalLink} className="space-y-4">
              <input
                type="url"
                required
                value={newLinkUrl}
                onChange={(e) => setNewLinkUrl(e.target.value)}
                placeholder="https://figma.com/file/... или ссылка на стенд"
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowLinkModal(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-sm"
                >
                  Отмена
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold">
                  Добавить
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INVITE TO WORKSPACE MODAL */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Добавить участников из проекта</h3>
              <button onClick={() => setShowInviteModal(false)} className="text-gray-400">
                <FiX size={20} />
              </button>
            </div>
            {inviteError && <div className="mb-3 text-xs text-red-500">{inviteError}</div>}
            <input
              value={inviteSearch}
              onChange={(e) => setInviteSearch(e.target.value)}
              placeholder="Поиск среди участников проекта..."
              className="w-full px-3.5 py-2 mb-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
            />
            <div className="max-h-60 overflow-y-auto space-y-2 mb-4">
              {availableToInvite.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-6">
                  Все участники проекта уже добавлены в это пространство.
                </p>
              ) : (
                availableToInvite.map((pp) => {
                  const selected = selectedInviteIds.includes(pp.user_id);
                  const fullName = [pp.name, pp.lastname].filter(Boolean).join(' ') || pp.username || `ID ${pp.user_id}`;
                  return (
                    <button
                      type="button"
                      key={pp.user_id}
                      onClick={() =>
                        setSelectedInviteIds((prev) =>
                          selected ? prev.filter((id) => id !== pp.user_id) : [...prev, pp.user_id]
                        )
                      }
                      className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition-colors ${
                        selected
                          ? 'border-purple-500 bg-purple-500/10'
                          : 'border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold text-gray-900 dark:text-white">{fullName}</div>
                        <div className="text-xs text-gray-500">@{pp.username}</div>
                      </div>
                      {selected && <FiCheck className="text-violet-600 dark:text-violet-400" size={14} />}
                    </button>
                  );
                })
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowInviteModal(false)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-sm"
              >
                Отмена
              </button>
              <button
                disabled={!selectedInviteIds.length || inviting}
                onClick={handleInviteSelected}
                className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white text-sm font-semibold"
              >
                {inviting ? 'Добавление...' : `Добавить (${selectedInviteIds.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WORKSPACE SETTINGS MODAL */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Настройки пространства</h3>
              <button onClick={() => setShowSettingsModal(false)} className="text-gray-400">
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Название</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Описание</label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-gray-200 dark:border-gray-800">
                {!workspace?.is_main ? (
                  <button
                    type="button"
                    onClick={handleDeleteWorkspace}
                    className="text-xs font-semibold text-red-500 hover:underline flex items-center gap-1"
                  >
                    <FiTrash2 size={13} /> Удалить пространство
                  </button>
                ) : (
                  <span className="text-[11px] text-gray-400">Основное пространство нельзя удалить</span>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(false)}
                    className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-sm"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-5 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold"
                  >
                    Сохранить
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
