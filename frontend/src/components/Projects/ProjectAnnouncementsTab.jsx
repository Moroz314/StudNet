import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiBriefcase, FiEdit2, FiPlus, FiSearch, FiTrash2, FiUsers, FiX } from 'react-icons/fi';
import { announcementsAPI } from '../../services/api';

export default function ProjectAnnouncementsTab({
  projectId,
  workspaces = [],
  canCreate = false,
  canManageAnnouncements = false,
}) {
  const [announcements, setAnnouncements] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [editingAnnouncementId, setEditingAnnouncementId] = useState(null);
  const [deletingAnnouncementId, setDeletingAnnouncementId] = useState(null);
  const [form, setForm] = useState({ workspaceId: '', title: '', content: '', questionsText: '' });

  const workspaceMap = useMemo(() => new Map(workspaces.map((ws) => [ws.id, ws])), [workspaces]);

  const loadAnnouncements = async () => {
    if (!projectId || !workspaces.length) {
      setAnnouncements([]);
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const responses = await Promise.all(
        workspaces.map((ws) =>
          announcementsAPI
            .getWorkspaceAnnouncements(projectId, ws.id, { limit: 100, status: 'active' })
            .then((res) => res.data.items || [])
            .catch(() => [])
        )
      );
      setAnnouncements(responses.flat().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
    } catch {
      setError('Не удалось загрузить объявления');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAnnouncements();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, workspaces.length]);

  useEffect(() => {
    if (!form.workspaceId && workspaces.length) {
      setForm((prev) => ({ ...prev, workspaceId: workspaces[0].id }));
    }
  }, [workspaces, form.workspaceId]);

  const filteredAnnouncements = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return announcements;
    return announcements.filter((item) => {
      const wsName = workspaceMap.get(item.workspace_id)?.name || item.workspace_name || '';
      return (
        item.title?.toLowerCase().includes(q) ||
        item.content?.toLowerCase().includes(q) ||
        wsName.toLowerCase().includes(q)
      );
    });
  }, [announcements, search, workspaceMap]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.workspaceId || !form.title.trim() || !form.content.trim()) return;
    setIsCreating(true);
    try {
      const questions = form.questionsText
        .split('\n')
        .map((q) => q.trim())
        .filter(Boolean);
      if (editingAnnouncementId) {
        await announcementsAPI.updateAnnouncement(editingAnnouncementId, {
          title: form.title.trim(),
          content: form.content.trim(),
          questions,
        });
      } else {
        await announcementsAPI.createAnnouncement(projectId, form.workspaceId, {
          title: form.title.trim(),
          content: form.content.trim(),
          questions,
        });
      }
      setShowCreateModal(false);
      setEditingAnnouncementId(null);
      setForm({ workspaceId: workspaces[0]?.id || '', title: '', content: '', questionsText: '' });
      await loadAnnouncements();
    } catch {
      alert(editingAnnouncementId ? 'Не удалось обновить объявление' : 'Не удалось создать объявление');
    } finally {
      setIsCreating(false);
    }
  };

  const handleStartEdit = (item) => {
    setEditingAnnouncementId(item.id);
    setForm({
      workspaceId: item.workspace_id,
      title: item.title || '',
      content: item.content || '',
      questionsText: (item.questions || []).join('\n'),
    });
    setShowCreateModal(true);
  };

  const handleDeleteAnnouncement = async (announcementId) => {
    if (!window.confirm('Удалить объявление?')) return;
    setDeletingAnnouncementId(announcementId);
    try {
      await announcementsAPI.deleteAnnouncement(announcementId);
      await loadAnnouncements();
    } catch {
      alert('Не удалось удалить объявление');
    } finally {
      setDeletingAnnouncementId(null);
    }
  };

  const inputCls =
    'w-full px-3 py-2 bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none focus:border-violet-500';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
          <FiBriefcase size={15} className="text-zinc-500" />
          Вакансии проекта
        </h2>
        {canCreate && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-3.5 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <FiPlus size={14} /> Создать объявление
          </button>
        )}
      </div>

      <div className="relative">
        <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск вакансий по названию, описанию или пространству..."
          className={`${inputCls} pl-9`}
        />
      </div>

      {isLoading ? (
        <p className="text-zinc-500 py-6 text-center text-sm">Загрузка объявлений...</p>
      ) : error ? (
        <p className="text-red-500 py-6 text-center text-sm">{error}</p>
      ) : filteredAnnouncements.length === 0 ? (
        <p className="text-zinc-500 py-8 text-center text-sm">Открытых позиций пока нет</p>
      ) : (
        <div className="space-y-2.5">
          {filteredAnnouncements.map((item) => {
            const workspace = workspaceMap.get(item.workspace_id);
            return (
              <div
                key={item.id}
                className="p-4 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-50 dark:bg-[#18181b] hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <Link to={`/projects/${projectId}/announcements/${item.id}`} className="block flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:text-violet-600 dark:hover:text-violet-400">
                      {item.title}
                    </h3>
                    <p className="text-xs text-zinc-500 mt-1 line-clamp-2">{item.content}</p>
                  </Link>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] px-2 py-0.5 rounded-md border border-violet-500/20 text-violet-700 dark:text-violet-300 bg-violet-500/10 whitespace-nowrap">
                      {workspace?.name || item.workspace_name || 'Workspace'}
                    </span>
                    {canManageAnnouncements && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleStartEdit(item)}
                          className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                          title="Изменить"
                        >
                          <FiEdit2 size={13} />
                        </button>
                        <button
                          onClick={() => handleDeleteAnnouncement(item.id)}
                          disabled={deletingAnnouncementId === item.id}
                          className="p-1.5 rounded-md border border-red-500/25 text-red-500 hover:bg-red-500/10 disabled:opacity-50"
                          title="Удалить"
                        >
                          <FiTrash2 size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-4 text-[11px] text-zinc-500 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <FiUsers size={12} /> Откликов: {item.applications_count || 0}
                  </span>
                  <span>{new Date(item.created_at).toLocaleDateString('ru-RU')}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {editingAnnouncementId ? 'Изменить объявление' : 'Новое объявление'}
              </h3>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setEditingAnnouncementId(null);
                }}
                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <FiX size={18} />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Workspace</label>
                <select
                  value={form.workspaceId}
                  onChange={(e) => setForm((prev) => ({ ...prev, workspaceId: e.target.value }))}
                  className={inputCls}
                  required
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Название</label>
                <input
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  className={inputCls}
                  placeholder="ML-инженер (PyTorch)"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Описание</label>
                <textarea
                  value={form.content}
                  onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
                  rows={4}
                  className={`${inputCls} resize-none`}
                  placeholder="Задачи, требования и формат работы"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Вопросы кандидату (по одному на строку)
                </label>
                <textarea
                  value={form.questionsText}
                  onChange={(e) => setForm((prev) => ({ ...prev, questionsText: e.target.value }))}
                  rows={3}
                  className={`${inputCls} resize-none`}
                  placeholder={'Какой стек вы используете?\nСсылка на релевантные проекты'}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setEditingAnnouncementId(null);
                  }}
                  className="px-4 py-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg text-xs font-medium"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold"
                >
                  {isCreating ? 'Сохранение...' : editingAnnouncementId ? 'Сохранить' : 'Создать'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
