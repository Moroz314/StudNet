import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  FiPlus,
  FiSearch,
  FiTrash2,
  FiDownload,
  FiEdit3,
  FiEye,
  FiColumns,
  FiCheck,
  FiX,
  FiBold,
  FiItalic,
  FiCode,
  FiList,
  FiCheckSquare,
  FiLink,
  FiFileText,
  FiBookOpen,
  FiCompass,
  FiLayers,
  FiCalendar,
  FiCpu,
  FiShield,
  FiDatabase,
  FiBarChart2,
  FiMenu,
} from 'react-icons/fi';
import { BsPinAngle, BsPinAngleFill } from 'react-icons/bs';
import { studioAPI } from '../../../services/api';

const DOC_ICON_OPTIONS = [
  { key: 'file', icon: FiFileText, label: 'Документ' },
  { key: 'book', icon: FiBookOpen, label: 'Спецификация' },
  { key: 'compass', icon: FiCompass, label: 'Руководство' },
  { key: 'layers', icon: FiLayers, label: 'Архитектура' },
  { key: 'calendar', icon: FiCalendar, label: 'Протокол' },
  { key: 'code', icon: FiCode, label: 'API' },
  { key: 'cpu', icon: FiCpu, label: 'Исследование' },
  { key: 'database', icon: FiDatabase, label: 'Данные' },
  { key: 'shield', icon: FiShield, label: 'Безопасность' },
  { key: 'chart', icon: FiBarChart2, label: 'Метрики' },
];

const DOC_ICON_MAP = Object.fromEntries(DOC_ICON_OPTIONS.map((o) => [o.key, o.icon]));

function DocIcon({ name, size = 14, className = '' }) {
  const Icon = DOC_ICON_MAP[name] || FiFileText;
  return <Icon size={size} className={className} />;
}

const DOC_TEMPLATES = [
  { id: null, name: 'Пустой документ', icon: 'file', desc: 'Начать с чистого листа' },
  { id: 'prd', name: 'Техническое задание (PRD)', icon: 'book', desc: 'Цели, требования и метрики' },
  { id: 'meeting_notes', name: 'Протокол встречи', icon: 'calendar', desc: 'Повестка, решения и задачи' },
  { id: 'api_spec', name: 'API Спецификация', icon: 'code', desc: 'Эндпоинты, авторизация и JSON' },
  { id: 'architecture', name: 'Architecture RFC', icon: 'layers', desc: 'Контекст, компоненты и компромиссы' },
  { id: 'onboarding', name: 'Онбординг команды', icon: 'compass', desc: 'Инструкция для нового участника' },
];

export default function WorkspaceDocs({ projectId, workspaceId }) {
  const [docs, setDocs] = useState([]);
  const [activeDocId, setActiveDocId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'preview' : 'split'
  );
  const [saveState, setSaveState] = useState('saved');
  const [mobileListOpen, setMobileListOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState('file');
  const [content, setContent] = useState('');
  const [showIconPicker, setShowIconPicker] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocTemplate, setNewDocTemplate] = useState('prd');
  const [newDocIcon, setNewDocIcon] = useState('book');
  const [creating, setCreating] = useState(false);

  const textareaRef = useRef(null);
  const saveTimerRef = useRef(null);
  const activeDocIdRef = useRef(null);

  useEffect(() => {
    activeDocIdRef.current = activeDocId;
  }, [activeDocId]);

  const activeDoc = useMemo(
    () => docs.find((d) => String(d.id) === String(activeDocId)) || null,
    [docs, activeDocId]
  );

  const selectDoc = useCallback((doc) => {
    setActiveDocId(doc.id);
    setTitle(doc.title || '');
    setIcon(DOC_ICON_MAP[doc.icon] ? doc.icon : 'file');
    setContent(doc.content || '');
    setSaveState('saved');
    setShowIconPicker(false);
    setMobileListOpen(false);
  }, []);

  useEffect(() => {
    if (!projectId || !workspaceId) return;
    let mounted = true;
    setLoading(true);
    studioAPI
      .listDocs(projectId, workspaceId)
      .then(({ data }) => {
        if (!mounted) return;
        const list = Array.isArray(data) ? data : [];
        setDocs(list);
        if (list.length > 0) selectDoc(list[0]);
        else setActiveDocId(null);
      })
      .catch((err) => console.error('Failed to load docs:', err))
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [projectId, workspaceId, selectDoc]);

  useEffect(() => {
    const onStudioEvent = (e) => {
      const { event, data } = e.detail || {};
      if (!data || String(data.workspace_id) !== String(workspaceId)) return;
      if (event === 'workspace_doc_updated' && data.doc) {
        const updated = data.doc;
        setDocs((prev) => {
          const exists = prev.some((d) => String(d.id) === String(updated.id));
          return exists ? prev.map((d) => (String(d.id) === String(updated.id) ? updated : d)) : [updated, ...prev];
        });
        if (String(activeDocIdRef.current) === String(updated.id)) {
          setTitle(updated.title || '');
          setIcon(DOC_ICON_MAP[updated.icon] ? updated.icon : 'file');
          setContent(updated.content || '');
          setSaveState('synced');
        }
      } else if (event === 'workspace_doc_deleted' && data.doc_id) {
        setDocs((prev) => prev.filter((d) => String(d.id) !== String(data.doc_id)));
        if (String(activeDocIdRef.current) === String(data.doc_id)) {
          setActiveDocId(null);
        }
      }
    };
    window.addEventListener('studnet:studio_event', onStudioEvent);
    return () => window.removeEventListener('studnet:studio_event', onStudioEvent);
  }, [workspaceId]);

  const persistDoc = useCallback(
    async (docId, patch) => {
      if (!projectId || !workspaceId || !docId) return;
      setSaveState('saving');
      try {
        const { data } = await studioAPI.updateDoc(projectId, workspaceId, docId, patch);
        setDocs((prev) => prev.map((d) => (String(d.id) === String(data.id) ? data : d)));
        setSaveState('saved');
      } catch (err) {
        console.error('Failed to save doc:', err);
        setSaveState('error');
      }
    },
    [projectId, workspaceId]
  );

  const scheduleSave = (patch) => {
    const docId = activeDocIdRef.current;
    if (!docId) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveState('saving');
    saveTimerRef.current = setTimeout(() => {
      persistDoc(docId, patch);
    }, 650);
  };

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleCreateDoc = async (e) => {
    e?.preventDefault();
    if (!newDocTitle.trim() || creating) return;
    setCreating(true);
    try {
      const { data } = await studioAPI.createDoc(projectId, workspaceId, {
        title: newDocTitle.trim(),
        icon: newDocIcon || 'file',
        template: newDocTemplate,
      });
      setDocs((prev) => [data, ...prev]);
      selectDoc(data);
      setNewDocTitle('');
      setShowCreateModal(false);
    } catch (err) {
      console.error('Failed to create doc:', err);
    } finally {
      setCreating(false);
    }
  };

  const handleQuickCreate = async (tpl) => {
    setCreating(true);
    try {
      const { data } = await studioAPI.createDoc(projectId, workspaceId, {
        title: tpl.name,
        icon: tpl.icon,
        template: tpl.id,
      });
      setDocs((prev) => [data, ...prev]);
      selectDoc(data);
    } catch (err) {
      console.error('Failed to create doc:', err);
    } finally {
      setCreating(false);
    }
  };

  const handleTogglePin = async (doc) => {
    try {
      const { data } = await studioAPI.updateDoc(projectId, workspaceId, doc.id, {
        is_pinned: !doc.is_pinned,
      });
      setDocs((prev) =>
        prev
          .map((d) => (String(d.id) === String(data.id) ? data : d))
          .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned))
      );
    } catch (err) {
      console.error('Failed to pin doc:', err);
    }
  };

  const handleDeleteDoc = async (docId) => {
    if (!window.confirm('Удалить этот документ навсегда?')) return;
    try {
      await studioAPI.deleteDoc(projectId, workspaceId, docId);
      const remaining = docs.filter((d) => String(d.id) !== String(docId));
      setDocs(remaining);
      if (String(activeDocId) === String(docId)) {
        if (remaining.length > 0) selectDoc(remaining[0]);
        else setActiveDocId(null);
      }
    } catch (err) {
      console.error('Failed to delete doc:', err);
    }
  };

  const insertMarkdown = (before, after = '', placeholder = '') => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = content.slice(start, end) || placeholder;
    const next = content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(next);
    scheduleSave({ title, icon, content: next });
    setTimeout(() => {
      ta.focus();
      ta.setSelectionRange(start + before.length, start + before.length + selected.length);
    }, 0);
  };

  const handleExportMd = () => {
    if (!activeDoc) return;
    const blob = new Blob([`# ${title}\n\n${content}`], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'document').replace(/\s+/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter(
      (d) => (d.title || '').toLowerCase().includes(q) || (d.content || '').toLowerCase().includes(q)
    );
  }, [docs, search]);

  const wordCount = useMemo(() => {
    const trimmed = content.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [content]);

  if (loading) {
    return (
      <div className="h-[68vh] rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-violet-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] min-h-[70vh]">
      {/* Left Sidebar (Collapsible on mobile) */}
      <div
        className={`${
          mobileListOpen ? 'flex' : 'hidden lg:flex'
        } lg:col-span-3 border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] flex-col`}
      >
        <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-500">Документация ({docs.length})</h3>
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium transition-colors"
            >
              <FiPlus size={13} /> Новый
            </button>
          </div>
          <div className="relative">
            <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" size={13} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск документов..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none focus:border-violet-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-60 lg:max-h-[64vh]">
          {filteredDocs.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-8 px-3">
              {search ? 'Ничего не найдено' : 'Документов пока нет'}
            </p>
          ) : (
            filteredDocs.map((doc) => {
              const active = String(doc.id) === String(activeDocId);
              return (
                <div
                  key={doc.id}
                  onClick={() => selectDoc(doc)}
                  className={`group flex items-center gap-2.5 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                    active
                      ? 'bg-violet-600 text-white'
                      : 'hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <DocIcon
                    name={doc.icon}
                    size={14}
                    className={active ? 'text-white shrink-0' : 'text-zinc-400 shrink-0'}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate">{doc.title}</div>
                    <div className={`text-[10px] font-mono tabular-nums truncate ${active ? 'text-violet-200' : 'text-zinc-400'}`}>
                      {doc.updated_at ? new Date(doc.updated_at).toLocaleDateString('ru-RU') : ''}
                      {doc.editor_name ? ` · ${doc.editor_name}` : ''}
                    </div>
                  </div>
                  {doc.is_pinned && (
                    <BsPinAngleFill size={11} className={active ? 'text-white/80' : 'text-violet-500'} />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Main Editor / Preview Pane */}
      <div className="lg:col-span-9 flex flex-col min-w-0">
        {/* Mobile Document Switcher Bar */}
        <div className="lg:hidden flex items-center justify-between gap-2 px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b]">
          <button
            onClick={() => setMobileListOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            <FiMenu size={13} /> Документы ({docs.length})
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-medium"
          >
            <FiPlus size={13} /> Новый
          </button>
        </div>

        {!activeDoc ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center">
            <div className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-violet-600 dark:text-violet-400 mb-3">
              <FiBookOpen size={20} />
            </div>
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-1.5">
              База знаний проекта (Wiki)
            </h3>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-md mb-6">
              Храните технические задания, спецификации API, протоколы встреч и методические инструкции в Markdown.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-w-2xl w-full">
              {DOC_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.name}
                  disabled={creating}
                  onClick={() => handleQuickCreate(tpl)}
                  className="p-4 rounded-xl bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500/60 text-left transition-colors group"
                >
                  <div className="w-8 h-8 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-300 group-hover:text-violet-600 dark:group-hover:text-violet-400 mb-2">
                    <DocIcon name={tpl.icon} size={15} />
                  </div>
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{tpl.name}</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">{tpl.desc}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Top Doc Header & Toolbar */}
            <div className="px-3.5 sm:px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <div className="relative">
                  <button
                    onClick={() => setShowIconPicker((v) => !v)}
                    className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500 flex items-center justify-center text-zinc-700 dark:text-zinc-300"
                    title="Выбрать иконку"
                  >
                    <DocIcon name={icon} size={15} />
                  </button>
                  {showIconPicker && (
                    <div className="absolute left-0 top-full mt-1.5 p-2 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 shadow-xl grid grid-cols-5 gap-1 z-30 w-48">
                      {DOC_ICON_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        return (
                          <button
                            key={opt.key}
                            title={opt.label}
                            onClick={() => {
                              setIcon(opt.key);
                              setShowIconPicker(false);
                              persistDoc(activeDoc.id, { icon: opt.key });
                            }}
                            className={`p-2 rounded-md flex items-center justify-center transition-colors ${
                              icon === opt.key
                                ? 'bg-violet-600 text-white'
                                : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <Icon size={14} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <input
                  value={title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setTitle(nextTitle);
                    scheduleSave({ title: nextTitle, icon, content });
                  }}
                  placeholder="Заголовок документа"
                  className="flex-1 min-w-0 text-base sm:text-lg font-bold bg-transparent text-zinc-900 dark:text-zinc-100 outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-mono tabular-nums px-2 py-1 rounded-md bg-zinc-100 dark:bg-[#18181b] text-zinc-500">
                  {saveState === 'saving'
                    ? 'Сохранение...'
                    : saveState === 'error'
                    ? 'Ошибка'
                    : saveState === 'synced'
                    ? 'Обновлено'
                    : `${wordCount} слов`}
                </span>

                <div className="flex items-center bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg p-0.5">
                  {[
                    { id: 'edit', icon: FiEdit3, label: 'Редактор' },
                    { id: 'split', icon: FiColumns, label: 'Раздельно', desktopOnly: true },
                    { id: 'preview', icon: FiEye, label: 'Просмотр' },
                  ].map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        onClick={() => setViewMode(m.id)}
                        title={m.label}
                        className={`p-1.5 rounded-md transition-colors ${m.desktopOnly ? 'hidden md:inline-flex' : 'inline-flex'} ${
                          viewMode === m.id
                            ? 'bg-violet-600 text-white'
                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                        }`}
                      >
                        <Icon size={13} />
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => handleTogglePin(activeDoc)}
                  className={`p-1.5 rounded-lg border transition-colors ${
                    activeDoc.is_pinned
                      ? 'bg-violet-500/10 border-violet-500/40 text-violet-600 dark:text-violet-400'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                  title={activeDoc.is_pinned ? 'Открепить' : 'Закрепить'}
                >
                  {activeDoc.is_pinned ? <BsPinAngleFill size={13} /> : <BsPinAngle size={13} />}
                </button>

                <button
                  onClick={handleExportMd}
                  className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  title="Экспорт в .md"
                >
                  <FiDownload size={13} />
                </button>

                <button
                  onClick={() => handleDeleteDoc(activeDoc.id)}
                  className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-red-500"
                  title="Удалить документ"
                >
                  <FiTrash2 size={13} />
                </button>
              </div>
            </div>

            {/* Markdown Formatting Bar */}
            {viewMode !== 'preview' && (
              <div className="px-3.5 py-1.5 bg-zinc-50 dark:bg-[#18181b] border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-1 overflow-x-auto no-scrollbar">
                <button
                  onClick={() => insertMarkdown('# ', '', 'Заголовок')}
                  className="px-2 py-1 rounded text-xs font-mono font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                >
                  H1
                </button>
                <button
                  onClick={() => insertMarkdown('## ', '', 'Подзаголовок')}
                  className="px-2 py-1 rounded text-xs font-mono font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                >
                  H2
                </button>
                <div className="w-px h-4 bg-zinc-300 dark:bg-zinc-700 mx-1" />
                <button
                  onClick={() => insertMarkdown('**', '**', 'жирный текст')}
                  className="p-1.5 rounded text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  title="Жирный"
                >
                  <FiBold size={13} />
                </button>
                <button
                  onClick={() => insertMarkdown('*', '*', 'курсив')}
                  className="p-1.5 rounded text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  title="Курсив"
                >
                  <FiItalic size={13} />
                </button>
                <button
                  onClick={() => insertMarkdown('`', '`', 'code')}
                  className="p-1.5 rounded text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  title="Инлайн код"
                >
                  <FiCode size={13} />
                </button>
                <button
                  onClick={() => insertMarkdown('\n```\n', '\n```\n', 'const x = 1;')}
                  className="px-2 py-1 rounded text-xs font-mono text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  title="Блок кода"
                >
                  {'</>'}
                </button>
                <div className="w-px h-4 bg-zinc-300 dark:bg-zinc-700 mx-1" />
                <button
                  onClick={() => insertMarkdown('\n- ', '', 'Пункт списка')}
                  className="p-1.5 rounded text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  title="Список"
                >
                  <FiList size={13} />
                </button>
                <button
                  onClick={() => insertMarkdown('\n- [ ] ', '', 'Пункт чек-листа')}
                  className="p-1.5 rounded text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  title="Чек-лист"
                >
                  <FiCheckSquare size={13} />
                </button>
                <button
                  onClick={() => insertMarkdown('[', '](https://)', 'ссылка')}
                  className="p-1.5 rounded text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  title="Ссылка"
                >
                  <FiLink size={13} />
                </button>
                <button
                  onClick={() =>
                    insertMarkdown('\n| Колонка 1 | Колонка 2 |\n|---|---|\n| Значение | Значение |\n', '')
                  }
                  className="px-2 py-1 rounded text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
                >
                  Таблица
                </button>
              </div>
            )}

            {/* Editor & Preview Grid */}
            <div
              className={`flex-1 grid ${
                viewMode === 'split'
                  ? 'grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-200 dark:divide-zinc-800'
                  : 'grid-cols-1'
              } min-h-[52vh]`}
            >
              {viewMode !== 'preview' && (
                <textarea
                  ref={textareaRef}
                  value={content}
                  onChange={(e) => {
                    const next = e.target.value;
                    setContent(next);
                    scheduleSave({ title, icon, content: next });
                  }}
                  placeholder="Пишите документацию в Markdown..."
                  className="w-full h-full min-h-[48vh] p-4 sm:p-5 bg-transparent text-zinc-900 dark:text-zinc-100 font-mono text-sm leading-relaxed outline-none resize-none"
                />
              )}

              {viewMode !== 'edit' && (
                <div className="p-5 sm:p-6 overflow-y-auto max-h-[66vh] prose prose-sm dark:prose-invert max-w-none prose-headings:font-semibold prose-a:text-violet-600 dark:prose-a:text-violet-400 prose-pre:bg-zinc-900 prose-pre:text-zinc-100">
                  {content.trim() ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
                  ) : (
                    <p className="text-zinc-400 italic">Предпросмотр документа появится здесь...</p>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Create Document Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl w-full max-w-xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Новый документ</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-zinc-400 hover:text-zinc-700">
                <FiX size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateDoc} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Название документа *
                </label>
                <input
                  type="text"
                  required
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder="Например: Техническое задание v1.0"
                  className="w-full px-3.5 py-2 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">Шаблон</label>
                <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-2">
                  {DOC_TEMPLATES.map((tpl) => (
                    <button
                      type="button"
                      key={tpl.name}
                      onClick={() => {
                        setNewDocTemplate(tpl.id);
                        setNewDocIcon(tpl.icon);
                      }}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        newDocTemplate === tpl.id
                          ? 'border-violet-600 bg-violet-500/10'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-violet-500/50'
                      }`}
                    >
                      <div className="w-7 h-7 rounded-md bg-zinc-100 dark:bg-[#18181b] flex items-center justify-center text-zinc-700 dark:text-zinc-300 mb-1.5">
                        <DocIcon name={tpl.icon} size={13} />
                      </div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{tpl.name}</div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 line-clamp-2">{tpl.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={creating || !newDocTitle.trim()}
                  className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <FiCheck size={13} /> {creating ? 'Создание...' : 'Создать'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
