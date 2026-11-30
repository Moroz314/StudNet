import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { FiArrowLeft, FiUpload } from 'react-icons/fi';
import Header from '../../ui/Header';
import { fetchProject } from '../../store/slices/projects';
import { feedAPI, filesAPI, formatApiError } from '../../services/api';

export default function PublishToFeed() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { currentProject } = useSelector((s) => s.projects);

  const [form, setForm] = useState({ description: '', github_url: '' });
  const [feedMediaFiles, setFeedMediaFiles] = useState([]);
  const [selectedFileIds, setSelectedFileIds] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [alreadyPublished, setAlreadyPublished] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!projectId) return;
    dispatch(fetchProject(projectId));
  }, [dispatch, projectId]);

  useEffect(() => {
    if (!currentProject) return;
    const firstGithub =
      Array.isArray(currentProject.github_links) && currentProject.github_links[0] ? currentProject.github_links[0] : '';
    setForm((prev) => ({
      description: prev.description || currentProject.description || '',
      github_url: prev.github_url || currentProject.feed_github_url || currentProject.github_url || firstGithub || '',
    }));
  }, [currentProject]);

  useEffect(() => {
    if (!projectId) return;
    const loadExistingFeedMedia = async () => {
      try {
        const { data } = await feedAPI.getPostByProject(projectId);
        setAlreadyPublished(true);
        if (data?.description) {
          setForm((prev) => ({
            description: data.description || prev.description,
            github_url: (Array.isArray(data.github_links) && data.github_links[0]) || prev.github_url,
          }));
        }
        const media = Array.isArray(data?.media_files) ? data.media_files : [];
        if (media.length === 0) return;
        setFeedMediaFiles(
          media.map((file) => ({
            id: file.id,
            original_filename: file.original_filename || file.filename || file.id,
          }))
        );
        setSelectedFileIds(media.map((file) => file.id));
      } catch {
        setAlreadyPublished(false);
      }
    };
    loadExistingFeedMedia();
  }, [projectId]);

  const feedCategory = currentProject?.category || '';

  const toggleFile = (fileId) => {
    setSelectedFileIds((prev) => (prev.includes(fileId) ? prev.filter((id) => id !== fileId) : [...prev, fileId]));
  };

  const handleUploadLocalFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    setErrorMsg('');
    try {
      const uploaded = [];
      for (const file of files) {
        const { data } = await filesAPI.uploadFile(file, 'project_post_file');
        uploaded.push({
          id: data.file_id,
          original_filename: data.original_filename || file.name,
        });
      }
      setFeedMediaFiles((prev) => [...prev, ...uploaded]);
      setSelectedFileIds((prev) => [...prev, ...uploaded.map((f) => f.id)]);
    } catch (error) {
      setErrorMsg(formatApiError(error, 'Не удалось загрузить один или несколько файлов'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!projectId) return;
    if (!form.description.trim()) {
      setErrorMsg('Заполните описание для публичной страницы');
      return;
    }
    if (selectedFileIds.length === 0) {
      setErrorMsg('Загрузите и выберите хотя бы один файл для карточки ленты');
      return;
    }

    try {
      setIsSubmitting(true);
      const trimmedGithubUrl = form.github_url?.trim();
      const payload = {
        description: form.description.trim(),
        media_file_ids: selectedFileIds,
        github_links: trimmedGithubUrl ? [trimmedGithubUrl] : null,
      };
      if (alreadyPublished) {
        await feedAPI.updatePost(projectId, payload);
      } else {
        await feedAPI.publishProject(projectId, payload);
      }
      navigate(`/feed/projects/${projectId}`);
    } catch (error) {
      setErrorMsg(formatApiError(error, 'Не удалось опубликовать страницу в ленте'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const filesList = useMemo(() => feedMediaFiles, [feedMediaFiles]);
  const inputCls =
    'w-full px-3.5 py-2.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none focus:border-violet-500 transition-colors';

  return (
    <Header>
      <div className="max-w-3xl mx-auto">
        <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-0.5">Публикация</div>
              <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                {alreadyPublished ? 'Обновление публикации в ленте' : 'Публикация проекта в ленту'}
              </h1>
              <p className="text-zinc-500 dark:text-zinc-400 text-xs mt-1">
                Материалы загружаются только для публичной витрины и не изменяют рабочее пространство.
              </p>
            </div>
            <Link
              to={`/projects/${projectId}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium self-start shrink-0"
            >
              <FiArrowLeft size={14} /> К проекту
            </Link>
          </div>

          {errorMsg && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-sm">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Название</label>
                <input
                  type="text"
                  value={currentProject?.name || ''}
                  disabled
                  className={`${inputCls} opacity-70 cursor-not-allowed`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Категория</label>
                <input
                  type="text"
                  value={feedCategory}
                  disabled
                  className={`${inputCls} opacity-70 cursor-not-allowed`}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Публичное описание *
              </label>
              <textarea
                rows={5}
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                className={inputCls}
                placeholder="Опишите постановку задачи, методологию и результаты..."
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                GitHub репозиторий (опционально)
              </label>
              <input
                type="url"
                value={form.github_url}
                onChange={(e) => setForm((prev) => ({ ...prev, github_url: e.target.value }))}
                className={inputCls}
                placeholder="https://github.com/owner/repo"
              />
              <p className="text-xs text-zinc-500 mt-1">
                Содержимое репозитория и README.md отобразятся на странице проекта.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Материалы карточки (скриншоты, PDF, презентации)
              </label>
              <label className="flex items-center justify-center gap-2 px-4 py-4 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#18181b] hover:border-violet-500 text-sm text-zinc-600 dark:text-zinc-300 cursor-pointer transition-colors">
                <FiUpload size={15} />
                <span>{uploading ? 'Загрузка файлов...' : 'Выберите файлы для загрузки'}</span>
                <input type="file" multiple onChange={handleUploadLocalFiles} className="hidden" disabled={uploading} />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Выбранные файлы ({selectedFileIds.length})
              </label>
              {filesList.length === 0 ? (
                <p className="text-xs text-zinc-500">Файлов пока нет. Загрузите хотя бы один файл выше.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto">
                  {filesList.map((file) => (
                    <label
                      key={file.id}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedFileIds.includes(file.id)}
                        onChange={() => toggleFile(file.id)}
                        className="rounded border-zinc-300 dark:border-zinc-700 text-violet-600"
                      />
                      <span className="text-xs text-zinc-800 dark:text-zinc-200 truncate">
                        {file.original_filename || file.id}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => navigate(`/projects/${projectId}`)}
                className="px-5 py-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={isSubmitting || uploading}
                className="flex-1 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {isSubmitting ? 'Публикация...' : alreadyPublished ? 'Сохранить изменения' : 'Опубликовать в ленте'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Header>
  );
}
