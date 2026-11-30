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
} from 'react-icons/fi';
import { BsPinAngle, BsPinAngleFill } from 'react-icons/bs';
import { studioAPI } from '../../../services/api';

const DOC_ICONS = ['📄', '📘', '🚀', '📐', '💡', '🔥', '⚙️', '🧪', '🎯', '🗓️', '🔐', '📊'];

const DOC_TEMPLATES = [
  { id: null, name: 'Пустой документ', icon: '📄', desc: 'Начать с чистого листа' },
  { id: 'prd', name: 'Техническое задание (PRD)', icon: '📘', desc: 'Цели, требования и метрики' },
  { id: 'meeting_notes', name: 'Заметки созвона', icon: '🗓️', desc: 'Повестка, решения и action items' },
  { id: 'api_spec', name: 'API Спецификация', icon: '⚙️', desc: 'Эндпоинты, авторизация и JSON' },
  { id: 'architecture', name: 'Architecture RFC', icon: '📐', desc: 'Контекст, компоненты и компромиссы' },
  { id: 'onboarding', name: 'Онбординг команды', icon: '🚀', desc: 'Чек-лист для нового участника' },
];

export default function WorkspaceDocs({ projectId, workspaceId }) {
  const [docs, setDocs] = useState([]);
  const [activeDocId, setActiveDocId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('split'); // edit | split | preview
  const [saveState, setSaveState] = useState('saved');

  // Local editor state
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState('📄');
  const [content, setContent] = useState('');
  const [showIconPicker, setShowIconPicker] = useState(false);

  // Create modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocTemplate, setNewDocTemplate] = useState('prd');
  const [newDocIcon, setNewDocIcon] = useState('📘');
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
    setIcon(doc.icon || '📄');
    setContent(doc.content || '');
    setSaveState('saved');
    setShowIconPicker(false);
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

  // Real-time WS updates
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
          setIcon(updated.icon || '📄');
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
        icon: newDocIcon || '📄',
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
      <div className="h-[68vh] rounded-2xl bg-white dark:bg-[#0d101b] border border-gray-200 dark:border-gray-800 flex items-center justify-center">
        <div className="w-9 h-9 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#0d101b] shadow-xl min-h-[72vh]">
      {/* Left Sidebar */}
      <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-[#101424] flex flex-col">
        <div className="p-3 border-b border-gray-200 dark:border-gray-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">База знаний (Wiki)</h3>
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-medium transition-colors"
            >
              <FiPlus size={13} /> Новый
            </button>
          </div>
          <div className="relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по документам..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 outline-none focus:border-purple-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-60 lg:max-h-[64vh]">
          {filteredDocs.length === 0 ? (
            <p className="text-xs text-gray-500 text-center py-8 px-3">
              {search ? 'Ничего не найдено' : 'Документов пока нет'}
            </p>
          ) : (
            filteredDocs.map((doc) => {
              const active = String(doc.id) === String(activeDocId);
              return (
                <div
                  key={doc.id}
                  onClick={() => selectDoc(doc)}
                  className={`group flex items-center gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition-all ${
                    active
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'hover:bg-gray-200/60 dark:hover:bg-gray-800/70 text-gray-700 dark:text-gray-300'
                  }`}
                >
                  <span className="text-base shrink-0">{doc.icon || '📄'}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">{doc.title}</div>
                    <div className={`text-[10px] truncate ${active ? 'text-purple-100' : 'text-gray-400'}`}>
                      {doc.updated_at ? new Date(doc.updated_at).toLocaleDateString('ru-RU') : ''}
                      {doc.editor_name ? ` • ${doc.editor_name}` : ''}
                    </div>
                  </div>
                  {doc.is_pinned && (
                    <BsPinAngleFill size={12} className={active ? 'text-yellow-300' : 'text-purple-500'} />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Main Editor / Preview Pane */}
      <div className="lg:col-span-9 flex flex-col">
        {!activeDoc ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="text-4xl mb-3">📚</div>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
              Создайте Wiki-документацию проекта
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mb-6">
              Храните ТЗ, спецификации API, заметки созвонов и инструкции по запуску в единой базе знаний с Markdown.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-w-2xl w-full">
              {DOC_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.name}
                  disabled={creating}
                  onClick={() => handleQuickCreate(tpl)}
                  className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-purple-500 text-left transition-all hover:-translate-y-0.5"
                >
                  <div className="text-2xl mb-1.5">{tpl.icon}</div>
                  <div className="text-xs font-semibold text-gray-900 dark:text-white">{tpl.name}</div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{tpl.desc}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Top Doc Header & Toolbar */}
            <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
                <div className="relative">
                  <button
                    onClick={() => setShowIconPicker((v) => !v)}
                    className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 flex items-center justify-center text-lg"
                    title="Выбрать иконку"
                  >
                    {icon}
                  </button>
                  {showIconPicker && (
                    <div className="absolute left-0 top-full mt-1.5 p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl grid grid-cols-6 gap-1 z-30 w-52">
                      {DOC_ICONS.map((em) => (
                        <button
                          key={em}
                          onClick={() => {
                            setIcon(em);
                            setShowIconPicker(false);
                            persistDoc(activeDoc.id, { icon: em });
                          }}
                          className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-lg"
                        >
                          {em}
                        </button>
                      ))}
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
                  className="flex-1 text-lg font-bold bg-transparent text-gray-900 dark:text-white outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] px-2 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
                  {saveState === 'saving'
                    ? 'Сохранение...'
                    : saveState === 'error'
                    ? 'Ошибка'
                    : saveState === 'synced'
                    ? 'Обновлено командой'
                    : `${wordCount} слов • Сохранено`}
                </span>

                <div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-xl p-0.5">
                  {[
                    { id: 'edit', icon: FiEdit3, label: 'Редактор' },
                    { id: 'split', icon: FiColumns, label: 'Раздельно' },
                    { id: 'preview', icon: FiEye, label: 'Просмотр' },
                  ].map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        onClick={() => setViewMode(m.id)}
                        title={m.label}
                        className={`p-1.5 rounded-lg transition-colors ${
                          viewMode === m.id
                            ? 'bg-white dark:bg-purple-600 text-purple-600 dark:text-white shadow-sm'
                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'
                        }`}
                      >
                        <Icon size={14} />
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => handleTogglePin(activeDoc)}
                  className={`p-2 rounded-xl border transition-colors ${
                    activeDoc.is_pinned
                      ? 'bg-purple-500/15 border-purple-500/40 text-purple-500'
                      : 'border-gray-200 dark:border-gray-700 text-gray-500 hover:text-purple-500'
                  }`}
                  title={activeDoc.is_pinned ? 'Открепить' : 'Закрепить вверху'}
                >
                  {activeDoc.is_pinned ? <BsPinAngleFill size={14} /> : <BsPinAngle size={14} />}
                </button>

                <button
                  onClick={handleExportMd}
                  className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-purple-500"
                  title="Экспорт в .md"
                >
                  <FiDownload size={14} />
                </button>

                <button
                  onClick={() => handleDeleteDoc(activeDoc.id)}
                  className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-red-500"
                  title="Удалить документ"
                >
                  <FiTrash2 size={14} />
                </button>
              </div>
            </div>

            {/* Markdown Formatting Bar */}
            {viewMode !== 'preview' && (
              <div className="px-4 py-1.5 bg-gray-50 dark:bg-[#111524] border-b border-gray-200 dark:border-gray-800 flex items-center gap-1 overflow-x-auto">
                <button
                  onClick={() => insertMarkdown('# ', '', 'Заголовок')}
                  className="px-2 py-1 rounded-lg text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
                >
                  H1
                </button>
                <button
                  onClick={() => insertMarkdown('## ', '', 'Подзаголовок')}
                  className="px-2 py-1 rounded-lg text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
                >
                  H2
                </button>
                <div className="w-px h-4 bg-gray-300 dark:bg-gray-700 mx-1" />
                <button
                  onClick={() => insertMarkdown('**', '**', 'жирный текст')}
                  className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
                  title="Жирный"
                >
                  <FiBold size={13} />
                </button>
                <button
                  onClick={() => insertMarkdown('*', '*', 'курсив')}
                  className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
                  title="Курсив"
                >
                  <FiItalic size={13} />
                </button>
                <button
                  onClick={() => insertMarkdown('`', '`', 'code')}
                  className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
                  title="Инлайн код"
                >
                  <FiCode size={13} />
                </button>
                <button
                  onClick={() => insertMarkdown('\n```\n', '\n```\n', 'const hello = "world";')}
                  className="px-2 py-1 rounded-lg text-xs font-mono text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
                  title="Блок кода"
                >
                  {'</>'}
                </button>
                <div className="w-px h-4 bg-gray-300 dark:bg-gray-700 mx-1" />
                <button
                  onClick={() => insertMarkdown('\n- ', '', 'Пункт списка')}
                  className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
                  title="Список"
                >
                  <FiList size={13} />
                </button>
                <button
                  onClick={() => insertMarkdown('\n- [ ] ', '', 'Задача чек-листа')}
                  className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
                  title="Чек-лист"
                >
                  <FiCheckSquare size={13} />
                </button>
                <button
                  onClick={() => insertMarkdown('[', '](https://)', 'текст ссылки')}
                  className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
                  title="Ссылка"
                >
                  <FiLink size={13} />
                </button>
                <button
                  onClick={() =>
                    insertMarkdown('\n| Колонка 1 | Колонка 2 |\n|---|---|\n| Значение | Значение |\n', '')
                  }
                  className="px-2 py-1 rounded-lg text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-800"
                >
                  Таблица
                </button>
              </div>
            )}

            {/* Editor & Preview Grid */}
            <div
              className={`flex-1 grid ${
                viewMode === 'split' ? 'grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-gray-200 dark:divide-gray-800' : 'grid-cols-1'
              } min-h-[55vh]`}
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
                  className="w-full h-full min-h-[52vh] p-5 bg-transparent text-gray-900 dark:text-gray-100 font-mono text-sm leading-relaxed outline-none resize-none"
                />
              )}

              {viewMode !== 'edit' && (
                <div className="p-6 overflow-y-auto max-h-[66vh] prose prose-sm dark:prose-invert max-w-none prose-headings:font-bold prose-a:text-purple-500 prose-code:text-purple-500 prose-pre:bg-gray-900 prose-pre:border prose-pre:border-gray-800">
                  {content.trim() ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
                  ) : (
                    <p className="text-gray-400 italic">Предпросмотр документа появится здесь...</p>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Create Document Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Новый документ</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-gray-400 hover:text-gray-600">
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateDoc} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Название документа *
                </label>
                <input
                  type="text"
                  required
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder="Например: Техническое задание v1.0"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white outline-none focus:border-purple-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Шаблон</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {DOC_TEMPLATES.map((tpl) => (
                    <button
                      type="button"
                      key={tpl.name}
                      onClick={() => {
                        setNewDocTemplate(tpl.id);
                        setNewDocIcon(tpl.icon);
                      }}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        newDocTemplate === tpl.id
                          ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/25 ring-1 ring-purple-500'
                          : 'border-gray-200 dark:border-gray-700 hover:border-purple-400'
                      }`}
                    >
                      <div className="text-lg mb-1">{tpl.icon}</div>
                      <div className="text-xs font-semibold text-gray-900 dark:text-white">{tpl.name}</div>
                      <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2">{tpl.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-sm"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={creating || !newDocTitle.trim()}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-1.5"
                >
                  <FiCheck size={14} /> {creating ? 'Создание...' : 'Создать'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
