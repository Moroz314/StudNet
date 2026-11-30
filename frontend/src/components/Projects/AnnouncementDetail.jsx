import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { FiArrowLeft, FiCheck, FiPaperclip, FiThumbsDown, FiThumbsUp, FiUserPlus, FiX } from 'react-icons/fi';
import Header from '../../ui/Header';
import { announcementsAPI, filesAPI, projectsAPI } from '../../services/api';

export default function AnnouncementDetail() {
  const { announcementId, projectId } = useParams();
  const navigate = useNavigate();
  const isGlobalView = !projectId;
  const { profile } = useSelector((state) => state.profile);
  const currentUserId = profile?.user_id;

  const [announcement, setAnnouncement] = useState(null);
  const [applications, setApplications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingApps, setLoadingApps] = useState(true);
  const [error, setError] = useState('');
  const [applyForm, setApplyForm] = useState({ content: '', linksText: '' });
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState(null);
  const [deletingApplicationId, setDeletingApplicationId] = useState(null);
  const [sendingInviteId, setSendingInviteId] = useState(null);
  const [projectRole, setProjectRole] = useState(null);
  const [canManageAnnouncement, setCanManageAnnouncement] = useState(false);

  const canUpdateStatuses = Boolean(projectId) && (projectRole === 'owner' || projectRole === 'admin');

  const sortedApplications = useMemo(() => {
    const list = [...applications];
    return list.sort((a, b) => {
      const scoreA = (a.likes_count || 0) - (a.dislikes_count || 0);
      const scoreB = (b.likes_count || 0) - (b.dislikes_count || 0);
      if (scoreA !== scoreB) return scoreB - scoreA;
      if ((a.likes_count || 0) !== (b.likes_count || 0)) return (b.likes_count || 0) - (a.likes_count || 0);
      return new Date(a.created_at) - new Date(b.created_at);
    });
  }, [applications]);

  const getStatusLabel = (status) => {
    switch (status) {
      case 'pending':
        return 'На рассмотрении';
      case 'approved':
        return 'Одобрено';
      case 'rejected':
        return 'Отклонено';
      case 'withdrawn':
        return 'Отозвана';
      default:
        return status;
    }
  };

  const loadAnnouncement = async () => {
    try {
      const { data } = await announcementsAPI.getAnnouncement(announcementId);
      setAnnouncement(data);
      setError('');
      return data;
    } catch {
      setError('Объявление не найдено или недоступно');
      return null;
    }
  };

  const loadApplications = async () => {
    setLoadingApps(true);
    try {
      const { data } = await announcementsAPI.getAnnouncementApplications(announcementId, {
        limit: 100,
        status: 'pending',
      });
      setApplications(data.items || []);
    } catch {
      setApplications([]);
    } finally {
      setLoadingApps(false);
    }
  };

  const loadProjectPermissions = async (loadedAnnouncement) => {
    if (!projectId || !currentUserId || !loadedAnnouncement?.project_id) {
      setProjectRole(null);
      setCanManageAnnouncement(false);
      return;
    }
    try {
      const { data } = await projectsAPI.getProjectParticipants(loadedAnnouncement.project_id);
      const participants = data?.participants || data || [];
      const me = Array.isArray(participants) ? participants.find((p) => p.user_id === currentUserId) : null;
      const role = me?.status || null;
      setProjectRole(role);
      setCanManageAnnouncement(loadedAnnouncement.created_by === currentUserId || role === 'owner' || role === 'admin');
    } catch {
      setProjectRole(null);
      setCanManageAnnouncement(loadedAnnouncement.created_by === currentUserId);
    }
  };

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      const data = await loadAnnouncement();
      if (data) {
        await loadProjectPermissions(data);
        await loadApplications();
      }
      setIsLoading(false);
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [announcementId, currentUserId]);

  const handleAttachFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setIsUploadingFiles(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const { data } = await filesAPI.uploadFile(file, 'application_file');
        uploaded.push({ id: data.file_id, name: data.original_filename || file.name });
      }
      setAttachedFiles((prev) => [...prev, ...uploaded]);
    } catch (err) {
      alert(err?.response?.data?.detail || err?.message || 'Не удалось загрузить файл');
    } finally {
      setIsUploadingFiles(false);
      e.target.value = '';
    }
  };

  const removeAttachedFile = (fileId) => setAttachedFiles((prev) => prev.filter((f) => f.id !== fileId));

  const handleApply = async (e) => {
    e.preventDefault();
    if (!applyForm.content.trim()) return;
    setIsSubmitting(true);
    try {
      const links = applyForm.linksText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const fileIds = attachedFiles.map((file) => file.id);
      await announcementsAPI.createApplication(announcementId, {
        content: applyForm.content.trim(),
        links,
        ...(fileIds.length ? { file_ids: fileIds } : {}),
      });
      setApplyForm({ content: '', linksText: '' });
      setAttachedFiles([]);
      await Promise.all([loadAnnouncement(), loadApplications()]);
    } catch (err) {
      alert(err?.response?.data?.detail || 'Не удалось отправить отклик');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVote = async (applicationId, voteType) => {
    try {
      const { data } = await announcementsAPI.voteApplication(applicationId, voteType);
      setApplications((prev) =>
        prev.map((item) =>
          item.id === applicationId
            ? {
                ...item,
                likes_count: data?.likes_count ?? item.likes_count,
                dislikes_count: data?.dislikes_count ?? item.dislikes_count,
                user_vote: data?.user_vote ?? null,
              }
            : item
        )
      );
    } catch (err) {
      alert(err?.response?.data?.detail || 'Ошибка голосования');
    }
  };

  const handleStatusUpdate = async (applicationId, status) => {
    setStatusUpdatingId(applicationId);
    try {
      await announcementsAPI.updateApplicationStatus(applicationId, status);
      setApplications((prev) => prev.filter((item) => item.id !== applicationId));
    } catch (err) {
      alert(err?.response?.data?.detail || 'Не удалось обновить статус');
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleApprove = async (app) => {
    setStatusUpdatingId(app.id);
    try {
      await announcementsAPI.updateApplicationStatus(app.id, 'approved');
      setSendingInviteId(app.id);
      await projectsAPI.createProjectInvitations(projectId, { user_ids: [app.user_id] });
      setApplications((prev) => prev.filter((item) => item.id !== app.id));
    } catch (err) {
      alert(err?.response?.data?.detail || 'Не удалось принять заявку');
    } finally {
      setSendingInviteId(null);
      setStatusUpdatingId(null);
    }
  };

  const handleReject = async (app) => {
    setStatusUpdatingId(app.id);
    try {
      await announcementsAPI.updateApplicationStatus(app.id, 'rejected');
      setApplications((prev) => prev.filter((item) => item.id !== app.id));
    } catch (err) {
      alert(err?.response?.data?.detail || 'Не удалось отклонить заявку');
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleDeleteApplication = async (app) => {
    if (!window.confirm('Удалить заявку из списка откликов?')) return;
    setDeletingApplicationId(app.id);
    try {
      await announcementsAPI.deleteApplication(app.id);
      setApplications((prev) => prev.filter((item) => item.id !== app.id));
    } catch (err) {
      alert(err?.response?.data?.detail || 'Не удалось удалить заявку');
    } finally {
      setDeletingApplicationId(null);
    }
  };

  const handleDeleteAnnouncement = async () => {
    if (!window.confirm('Удалить объявление?')) return;
    try {
      await announcementsAPI.deleteAnnouncement(announcementId);
      navigate(`/projects/${announcement.project_id}`);
    } catch (err) {
      alert(err?.response?.data?.detail || 'Не удалось удалить объявление');
    }
  };

  const backTo = projectId ? `/projects/${projectId}` : '/announcements';
  const inputCls =
    'w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none focus:border-violet-500 resize-none';

  if (isLoading) {
    return (
      <Header>
        <div className="max-w-4xl mx-auto text-center py-12 text-sm text-zinc-500">Загрузка объявления...</div>
      </Header>
    );
  }

  if (error || !announcement) {
    return (
      <Header>
        <div className="max-w-4xl mx-auto text-center py-12">
          <p className="text-red-500 text-sm">{error || 'Объявление не найдено'}</p>
          <button
            onClick={() => navigate(backTo)}
            className="mt-4 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-sm font-medium"
          >
            Назад
          </button>
        </div>
      </Header>
    );
  }

  return (
    <Header>
      <div className="max-w-4xl mx-auto space-y-5">
        <button
          onClick={() => navigate(backTo)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <FiArrowLeft size={14} /> Назад
        </button>

        <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6">
          {canManageAnnouncement && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <button
                onClick={async () => {
                  const nextStatus = announcement.status === 'active' ? 'closed' : 'active';
                  try {
                    await announcementsAPI.updateAnnouncement(announcementId, { status: nextStatus });
                    await loadAnnouncement();
                  } catch (err) {
                    alert(err?.response?.data?.detail || 'Не удалось обновить статус');
                  }
                }}
                className="px-3 py-1.5 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-violet-500 text-zinc-800 dark:text-zinc-200 rounded-lg text-xs font-medium"
              >
                {announcement.status === 'active' ? 'Закрыть набор' : 'Открыть набор снова'}
              </button>
              <button
                onClick={handleDeleteAnnouncement}
                className="px-3 py-1.5 bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 rounded-lg text-xs font-medium"
              >
                Удалить объявление
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2 mb-3">
            <span className="text-xs px-2.5 py-0.5 rounded-md border border-violet-500/25 text-violet-700 dark:text-violet-300 bg-violet-500/10 font-medium">
              {announcement.project_name || `Проект ${String(announcement.project_id).slice(0, 8)}`}
            </span>
            <span className="text-xs px-2.5 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-900">
              {announcement.workspace_name || `Workspace ${String(announcement.workspace_id).slice(0, 8)}`}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100">{announcement.title}</h1>
          <p className="text-zinc-700 dark:text-zinc-300 mt-3 whitespace-pre-wrap text-sm leading-relaxed">
            {announcement.content}
          </p>

          {Array.isArray(announcement.files) && announcement.files.length > 0 && (
            <div className="mt-5">
              <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-2">Прикреплённые материалы</h2>
              <div className="flex flex-wrap gap-2">
                {announcement.files.map((file) => (
                  <a
                    key={file.id}
                    href={file.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-violet-600 dark:text-violet-400 hover:border-violet-500 text-xs"
                  >
                    <FiPaperclip size={12} />
                    {file.original_filename || 'Файл'}
                  </a>
                ))}
              </div>
            </div>
          )}

          {!!announcement.questions?.length && (
            <div className="mt-5">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">Вопросы к кандидату</h2>
              <ul className="space-y-2">
                {announcement.questions.map((q, i) => (
                  <li
                    key={i}
                    className="text-sm text-zinc-700 dark:text-zinc-300 bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg p-3"
                  >
                    {q}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!announcement.has_user_application && !canUpdateStatuses && (
            <form onSubmit={handleApply} className="mt-6 border-t border-zinc-200 dark:border-zinc-800 pt-5 space-y-3.5">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <FiUserPlus className="text-violet-600 dark:text-violet-400" size={16} />
                Откликнуться на позицию
              </h3>
              <textarea
                value={applyForm.content}
                onChange={(e) => setApplyForm((prev) => ({ ...prev, content: e.target.value }))}
                rows={4}
                className={inputCls}
                placeholder="Опишите ваш опыт, компетенции и ответы на вопросы выше..."
                required
              />
              <textarea
                value={applyForm.linksText}
                onChange={(e) => setApplyForm((prev) => ({ ...prev, linksText: e.target.value }))}
                rows={2}
                className={inputCls}
                placeholder="Ссылки на GitHub, публикации или портфолио (по одной на строку)"
              />
              <div>
                <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5 flex items-center gap-1.5">
                  <FiPaperclip size={13} />
                  Прикрепить файлы (резюме, портфолио, до 15 МБ)
                </label>
                <input
                  type="file"
                  multiple
                  onChange={handleAttachFiles}
                  disabled={isUploadingFiles || isSubmitting}
                  className="block w-full text-xs text-zinc-600 dark:text-zinc-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-zinc-200 dark:file:border-zinc-700 file:bg-zinc-100 dark:file:bg-zinc-800 file:text-zinc-800 dark:file:text-zinc-200 hover:file:bg-zinc-200"
                />
                {isUploadingFiles && <p className="text-xs text-violet-600 dark:text-violet-400 mt-1">Загрузка...</p>}
                {attachedFiles.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {attachedFiles.map((file) => (
                      <li
                        key={file.id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-700 dark:text-zinc-200"
                      >
                        <span className="truncate">{file.name}</span>
                        <button
                          type="button"
                          onClick={() => removeAttachedFile(file.id)}
                          className="text-zinc-400 hover:text-red-500 shrink-0"
                        >
                          <FiX size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <button
                type="submit"
                disabled={isSubmitting || isUploadingFiles}
                className="px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold"
              >
                {isSubmitting ? 'Отправка...' : 'Отправить отклик'}
              </button>
            </form>
          )}

          {!canUpdateStatuses && announcement.has_user_application && (
            <div className="mt-6 border-t border-zinc-200 dark:border-zinc-800 pt-4 text-emerald-600 dark:text-emerald-400 text-sm font-medium inline-flex items-center gap-2">
              <FiCheck size={16} />
              Вы уже отправили отклик на эту позицию
            </div>
          )}
        </div>

        {!isGlobalView && (
          <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-4">Отклики и голосование</h2>
            {loadingApps ? (
              <p className="text-xs text-zinc-500">Загрузка откликов...</p>
            ) : sortedApplications.length === 0 ? (
              <p className="text-xs text-zinc-500">Пока нет откликов</p>
            ) : (
              <div className="space-y-3">
                {sortedApplications.map((app) => (
                  <div
                    key={app.id}
                    className="border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 bg-zinc-50 dark:bg-[#18181b]"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <p className="text-zinc-900 dark:text-zinc-100 text-sm font-semibold">
                          {app.user?.name} {app.user?.lastname}
                          {app.user?.username ? ` (@${app.user.username})` : ''}
                        </p>
                        <p className="text-xs text-zinc-500">Статус: {getStatusLabel(app.status)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleVote(app.id, app.user_vote === 'like' ? 'remove' : 'like')}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 border tabular-nums ${
                            app.user_vote === 'like'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                              : 'bg-white dark:bg-[#111114] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          <FiThumbsUp size={12} /> {app.likes_count}
                        </button>
                        <button
                          onClick={() => handleVote(app.id, app.user_vote === 'dislike' ? 'remove' : 'dislike')}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 border tabular-nums ${
                            app.user_vote === 'dislike'
                              ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40'
                              : 'bg-white dark:bg-[#111114] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          <FiThumbsDown size={12} /> {app.dislikes_count}
                        </button>
                      </div>
                    </div>

                    <p className="text-zinc-700 dark:text-zinc-300 text-sm mt-3 whitespace-pre-wrap">{app.content}</p>

                    {!!app.links?.length && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {app.links.map((link, i) => (
                          <a
                            key={`${app.id}-${i}`}
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs px-2 py-1 rounded bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-violet-600 dark:text-violet-400 hover:underline break-all"
                          >
                            {link}
                          </a>
                        ))}
                      </div>
                    )}

                    {Array.isArray(app.files) && app.files.length > 0 && (
                      <div className="mt-3">
                        <p className="text-xs text-zinc-500 mb-1">Вложения:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {app.files.map((file) => (
                            <a
                              key={file.id}
                              href={file.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs px-2.5 py-1 rounded bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1"
                            >
                              <FiPaperclip size={11} />
                              {file.original_filename || 'Файл'}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {canUpdateStatuses && (
                      <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap gap-2">
                        <button
                          disabled={statusUpdatingId === app.id || sendingInviteId === app.id}
                          onClick={() => handleApprove(app)}
                          className="px-3 py-1.5 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 inline-flex items-center gap-1"
                        >
                          <FiCheck size={13} />
                          {sendingInviteId === app.id ? 'Отправка...' : 'Принять'}
                        </button>
                        <button
                          disabled={statusUpdatingId === app.id}
                          onClick={() => handleReject(app)}
                          className="px-3 py-1.5 text-xs font-medium rounded-md bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 disabled:opacity-50 inline-flex items-center gap-1"
                        >
                          <FiX size={13} /> Отклонить
                        </button>
                        {String(app.user_id) === String(currentUserId) && (
                          <button
                            disabled={deletingApplicationId === app.id}
                            onClick={() => handleDeleteApplication(app)}
                            className="px-3 py-1.5 text-xs rounded-md bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 disabled:opacity-50"
                          >
                            {deletingApplicationId === app.id ? 'Удаление...' : 'Отозвать'}
                          </button>
                        )}
                        <button
                          disabled={statusUpdatingId === app.id}
                          onClick={() => handleStatusUpdate(app.id, 'withdrawn')}
                          className="px-3 py-1.5 text-xs rounded-md bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 disabled:opacity-50"
                        >
                          Снять
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Header>
  );
}
