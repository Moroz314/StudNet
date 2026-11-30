import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  FiArrowLeft,
  FiDownload,
  FiExternalLink,
  FiFileText,
  FiFolder,
  FiHeart,
  FiMessageSquare,
  FiX,
} from 'react-icons/fi';
import Header from '../../ui/Header';
import {
  createFeedComment,
  deleteFeedComment,
  fetchFeedProjectComments,
  fetchFeedProjectDetail,
  toggleFeedCommentLike,
  toggleFeedProjectLike,
  updateFeedComment,
} from '../../store/slices/feed';
import { channelAPI, githubAPI, formatApiError } from '../../services/api';

const TEXT_MIME_PREFIXES = ['text/', 'application/json', 'application/xml', 'application/javascript'];
const IMAGE_MIME_PREFIX = 'image/';

function isImageFile(mime) {
  return mime && mime.toLowerCase().startsWith(IMAGE_MIME_PREFIX);
}

function isTextFile(mime) {
  if (!mime) return false;
  const m = mime.toLowerCase();
  return TEXT_MIME_PREFIXES.some((p) => m.startsWith(p));
}

function parseGitHubRepo(url) {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    if (!u.hostname.includes('github.com')) return null;
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    return { owner: parts[0], repo: parts[1].replace(/\.git$/i, '') };
  } catch {
    return null;
  }
}

export default function FeedProjectDetails() {
  const { projectId } = useParams();
  const dispatch = useDispatch();
  const { selectedProject, commentsByProject, repliesByProject, commentsLoading, detailLoading, detailError } =
    useSelector((s) => s.feed);
  const { profile } = useSelector((s) => s.profile);
  const myUserId = profile?.user_id || profile?.id;
  const githubAccessToken = profile?.github_access_token || null;

  const [newComment, setNewComment] = useState('');
  const [replyingToId, setReplyingToId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [projectChannel, setProjectChannel] = useState(null);
  const [subscribing, setSubscribing] = useState(false);
  const [expandedReplies, setExpandedReplies] = useState(new Set());
  const [loadingReplies, setLoadingReplies] = useState(new Set());
  const [lightboxFile, setLightboxFile] = useState(null);
  const [textViewerFile, setTextViewerFile] = useState(null);
  const [textContent, setTextContent] = useState('');
  const [textLoading, setTextLoading] = useState(false);
  const [repoEntries, setRepoEntries] = useState([]);
  const [repoPath, setRepoPath] = useState('');
  const [repoLoading, setRepoLoading] = useState(false);
  const [repoError, setRepoError] = useState('');
  const [repoFileContent, setRepoFileContent] = useState('');
  const [repoFilePath, setRepoFilePath] = useState('');
  const [repoFileLoading, setRepoFileLoading] = useState(false);
  const [readmeContent, setReadmeContent] = useState('');
  const [readmeLoading, setReadmeLoading] = useState(false);

  const postId = selectedProject?.id;
  const files = useMemo(() => selectedProject?.media_files || [], [selectedProject?.media_files]);
  const githubUrl = useMemo(() => {
    const links = selectedProject?.github_links;
    if (Array.isArray(links) && links[0]) return links[0];
    return selectedProject?.github_url || selectedProject?.feed_github_url || '';
  }, [selectedProject]);
  const githubRepo = useMemo(() => parseGitHubRepo(githubUrl), [githubUrl]);

  useEffect(() => {
    if (!projectId) return;
    dispatch(fetchFeedProjectDetail(projectId));
  }, [dispatch, projectId]);

  useEffect(() => {
    if (!postId) return;
    dispatch(fetchFeedProjectComments({ postId, limit: 100, offset: 0, parent_id: null }));
  }, [dispatch, postId]);

  useEffect(() => {
    if (!selectedProject?.project_id) return;
    channelAPI
      .getProjectChannel(selectedProject.project_id)
      .then((r) => setProjectChannel(r?.data || null))
      .catch(() => setProjectChannel(null));
  }, [selectedProject?.project_id]);

  const commentsKey = postId ? String(postId) : String(projectId);
  const comments = useMemo(() => commentsByProject[commentsKey] || [], [commentsByProject, commentsKey]);
  const repliesMap = useMemo(() => repliesByProject[commentsKey] || {}, [repliesByProject, commentsKey]);

  const loadReplies = useCallback(
    async (parentId) => {
      if (!postId || loadingReplies.has(parentId)) return;
      setLoadingReplies((s) => new Set(s).add(parentId));
      try {
        await dispatch(fetchFeedProjectComments({ postId, limit: 100, offset: 0, parent_id: parentId }));
        setExpandedReplies((s) => new Set(s).add(parentId));
      } finally {
        setLoadingReplies((s) => {
          const next = new Set(s);
          next.delete(parentId);
          return next;
        });
      }
    },
    [dispatch, postId, loadingReplies]
  );

  const toggleReplies = (parentId) => {
    const replies = repliesMap[String(parentId)];
    if (replies && replies.length > 0) {
      setExpandedReplies((s) => {
        const next = new Set(s);
        if (next.has(parentId)) next.delete(parentId);
        else next.add(parentId);
        return next;
      });
      return;
    }
    loadReplies(parentId);
  };

  const handleLoadText = useCallback(async (file) => {
    const url = file.url || file.download_url || file.preview_url;
    if (!url) return;
    setTextViewerFile(file);
    setTextLoading(true);
    setTextContent('');
    try {
      const isPresigned = url.includes('X-Amz-Signature') || url.includes(':9000') || url.includes(':9100');
      const token = localStorage.getItem('token') || localStorage.getItem('access_token');
      const res = await fetch(url, {
        headers: !isPresigned && token ? { Authorization: `Bearer ${token}` } : {},
      });
      const t = await res.text();
      setTextContent(t);
    } catch {
      setTextContent('Не удалось загрузить содержимое файла.');
    } finally {
      setTextLoading(false);
    }
  }, []);

  const getFileUrl = (file) => file.url || file.download_url || file.preview_url || '#';
  const getFileName = (file) => file.original_filename || file.filename || file.id;
  const getMime = (file) => file.mime_type || file.content_type || '';

  const loadRepoPath = useCallback(
    async (path = '') => {
      if (!githubRepo) return;
      setRepoLoading(true);
      setRepoError('');
      try {
        const data = await githubAPI.getRepositoryContents(githubRepo.owner, githubRepo.repo, path, githubAccessToken);
        const list = Array.isArray(data) ? data : [];
        list.sort((a, b) => {
          if (a.type === b.type) return a.name.localeCompare(b.name);
          return a.type === 'dir' ? -1 : 1;
        });
        setRepoEntries(list);
        setRepoPath(path);
      } catch {
        setRepoError('Не удалось загрузить содержимое репозитория');
        setRepoEntries([]);
      } finally {
        setRepoLoading(false);
      }
    },
    [githubRepo, githubAccessToken]
  );

  const openRepoFile = useCallback(
    async (path) => {
      if (!githubRepo) return;
      setRepoFileLoading(true);
      setRepoFilePath(path);
      setRepoFileContent('');
      try {
        const data = await githubAPI.getFileContent(githubRepo.owner, githubRepo.repo, path, githubAccessToken);
        setRepoFileContent(data?.decodedContent || '');
      } catch {
        setRepoFileContent('Не удалось открыть файл.');
      } finally {
        setRepoFileLoading(false);
      }
    },
    [githubRepo, githubAccessToken]
  );

  useEffect(() => {
    if (!githubRepo) return;
    loadRepoPath('');
  }, [githubRepo, loadRepoPath]);

  useEffect(() => {
    if (!githubRepo) return;
    const loadReadme = async () => {
      setReadmeLoading(true);
      setReadmeContent('');
      try {
        const root = await githubAPI.getRepositoryContents(githubRepo.owner, githubRepo.repo, '', githubAccessToken);
        const readme = (Array.isArray(root) ? root : []).find(
          (x) => x.type === 'file' && String(x.name).toLowerCase() === 'readme.md'
        );
        if (!readme) return;
        const readmeData = await githubAPI.getFileContent(
          githubRepo.owner,
          githubRepo.repo,
          readme.path,
          githubAccessToken
        );
        setReadmeContent(readmeData?.decodedContent || '');
      } catch {
        setReadmeContent('');
      } finally {
        setReadmeLoading(false);
      }
    };
    loadReadme();
  }, [githubRepo, githubAccessToken]);

  const handleSubscribeChannel = async () => {
    if (!projectChannel?.id) return;
    try {
      setSubscribing(true);
      await channelAPI.subscribe(projectChannel.id);
      setProjectChannel((prev) =>
        prev ? { ...prev, is_subscribed: true, subscribers_count: (prev.subscribers_count || 0) + 1 } : prev
      );
    } catch {
      alert('Не удалось подписаться на канал проекта');
    } finally {
      setSubscribing(false);
    }
  };

  const cardCls = 'bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6';

  if (detailLoading) {
    return (
      <Header>
        <div className="max-w-5xl mx-auto py-12 text-center text-sm text-zinc-500">Загрузка публикации...</div>
      </Header>
    );
  }

  if (detailError || !selectedProject) {
    return (
      <Header>
        <div className="max-w-5xl mx-auto space-y-4">
          <Link
            to="/feed"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium"
          >
            <FiArrowLeft size={14} /> Назад в ленту
          </Link>
          <div className="bg-red-500/10 border border-red-500/25 rounded-xl p-6 text-sm text-red-600 dark:text-red-400">
            {formatApiError(
              { response: { status: 404, data: { detail: detailError?.detail || 'Публикация не найдена' } } },
              'Не удалось загрузить страницу проекта в ленте.'
            )}
          </div>
        </div>
      </Header>
    );
  }

  return (
    <Header>
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/feed"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#111114] hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium transition-colors"
          >
            <FiArrowLeft size={14} /> В ленту
          </Link>
          <button
            type="button"
            onClick={() =>
              dispatch(
                toggleFeedProjectLike({
                  projectId: selectedProject.id,
                  shouldLike: !selectedProject.is_liked_by_user,
                })
              )
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium tabular-nums transition-colors ${
              selectedProject.is_liked_by_user
                ? 'bg-violet-500/10 border-violet-500/30 text-violet-700 dark:text-violet-300'
                : 'bg-white dark:bg-[#111114] border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <FiHeart size={14} className={selectedProject.is_liked_by_user ? 'fill-current' : ''} />
            {selectedProject.is_liked_by_user ? 'В избранном' : 'Оценить'} ({selectedProject.likes_count || 0})
          </button>
        </div>

        <section className={cardCls}>
          <h1 className="text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100 break-words">
            {selectedProject.name}
          </h1>
          <p className="text-zinc-700 dark:text-zinc-300 mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed">
            {selectedProject.description || 'Описание отсутствует'}
          </p>
          {(selectedProject.tags || []).length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {(selectedProject.tags || []).map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-0.5 text-xs bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md text-zinc-700 dark:text-zinc-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </section>

        <section className={cardCls}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Канал проекта</h2>
            {projectChannel?.is_subscribed && (
              <span className="text-xs px-2.5 py-0.5 bg-emerald-500/10 border border-emerald-500/25 rounded-md text-emerald-700 dark:text-emerald-400 font-medium">
                Вы подписаны
              </span>
            )}
          </div>
          {projectChannel ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{projectChannel.name}</p>
                <p className="text-zinc-500 text-xs mt-0.5">
                  {projectChannel.description || 'Официальный канал обновлений проекта'}
                </p>
              </div>
              {projectChannel.is_subscribed ? (
                <Link
                  to="/chats"
                  state={{ openChat: { ...projectChannel, type: 'channel' } }}
                  className="px-4 py-2 bg-violet-600 hover:bg-violet-700 rounded-lg text-white text-xs font-semibold text-center shrink-0"
                >
                  Открыть канал
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={subscribing}
                  onClick={handleSubscribeChannel}
                  className="px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 rounded-lg text-white text-xs font-semibold shrink-0"
                >
                  {subscribing ? 'Подписка...' : 'Подписаться'}
                </button>
              )}
            </div>
          ) : (
            <p className="text-zinc-500 text-xs">Канал проекта пока не создан.</p>
          )}
        </section>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-3">Файлы и материалы</h2>
          {files.length === 0 ? (
            <p className="text-zinc-500 text-xs">Файлы не прикреплены.</p>
          ) : (
            (() => {
              const images = files.filter((f) => isImageFile(getMime(f)));
              const textFiles = files.filter((f) => isTextFile(getMime(f)));
              const others = files.filter((f) => !isImageFile(getMime(f)) && !isTextFile(getMime(f)));
              return (
                <div className="space-y-4">
                  {images.length > 0 && (
                    <div>
                      <p className="text-zinc-500 text-xs font-medium mb-2">Изображения</p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                        {images.map((file) => {
                          const url = getFileUrl(file);
                          return (
                            <div
                              key={file.id}
                              className="aspect-square rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 cursor-pointer hover:border-violet-500 transition-colors"
                              onClick={() => url && url !== '#' && setLightboxFile(file)}
                            >
                              <img src={url} alt={getFileName(file)} className="w-full h-full object-cover" />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {textFiles.length > 0 && (
                    <div>
                      <p className="text-zinc-500 text-xs font-medium mb-2">Документы</p>
                      <div className="space-y-2">
                        {textFiles.map((file) => (
                          <div
                            key={file.id}
                            className="flex items-center justify-between gap-2 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b]"
                          >
                            <span className="inline-flex items-center gap-2 text-zinc-800 dark:text-zinc-200 text-xs font-medium truncate flex-1">
                              <FiFileText size={14} className="text-zinc-400 shrink-0" />
                              <span className="truncate">{getFileName(file)}</span>
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleLoadText(file)}
                                className="px-2.5 py-1 bg-violet-600 hover:bg-violet-700 rounded-md text-xs text-white font-medium"
                              >
                                Просмотр
                              </button>
                              <a
                                href={getFileUrl(file)}
                                target="_blank"
                                rel="noopener noreferrer"
                                download={getFileName(file)}
                                className="px-2.5 py-1 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 rounded-md text-xs text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1"
                              >
                                <FiDownload size={12} /> Скачать
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {others.length > 0 && (
                    <div>
                      <p className="text-zinc-500 text-xs font-medium mb-2">Прочие файлы</p>
                      <div className="space-y-2">
                        {others.map((file) => (
                          <div
                            key={file.id}
                            className="flex items-center justify-between gap-2 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b]"
                          >
                            <span className="inline-flex items-center gap-2 text-zinc-800 dark:text-zinc-200 text-xs font-medium truncate flex-1">
                              <FiFileText size={14} className="text-zinc-400 shrink-0" />
                              <span className="truncate">{getFileName(file)}</span>
                            </span>
                            <a
                              href={getFileUrl(file)}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={getFileName(file)}
                              className="px-2.5 py-1 bg-violet-600 hover:bg-violet-700 rounded-md text-xs text-white font-medium inline-flex items-center gap-1 shrink-0"
                            >
                              <FiDownload size={12} /> Скачать
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </section>

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-3">Репозиторий GitHub</h2>
          {!githubUrl ? (
            <p className="text-zinc-500 text-xs">Репозиторий не указан.</p>
          ) : !githubRepo ? (
            <p className="text-red-500 text-xs">Некорректная ссылка на GitHub: {githubUrl}</p>
          ) : (
            <div className="space-y-4">
              <a
                href={githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-violet-600 dark:text-violet-400 hover:underline break-all"
              >
                {githubUrl} <FiExternalLink size={12} />
              </a>

              {readmeLoading ? (
                <p className="text-zinc-500 text-xs">Загрузка README...</p>
              ) : readmeContent ? (
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] p-4">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-3">README.md</h3>
                  <article className="prose prose-sm dark:prose-invert max-w-none prose-pre:bg-zinc-900 prose-pre:text-zinc-100">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{readmeContent}</ReactMarkdown>
                  </article>
                </div>
              ) : null}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] p-3">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-mono text-zinc-600 dark:text-zinc-400">/{repoPath}</p>
                    {repoPath && (
                      <button
                        type="button"
                        onClick={() => loadRepoPath(repoPath.split('/').slice(0, -1).join('/'))}
                        className="px-2 py-1 text-xs bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 rounded text-zinc-800 dark:text-zinc-200"
                      >
                        Наверх
                      </button>
                    )}
                  </div>
                  {repoLoading ? (
                    <p className="text-zinc-500 text-xs">Загрузка файлов...</p>
                  ) : repoError ? (
                    <p className="text-red-500 text-xs">{repoError}</p>
                  ) : (
                    <div className="space-y-0.5 max-h-80 overflow-auto">
                      {repoEntries.map((entry) => (
                        <button
                          key={entry.path}
                          type="button"
                          onClick={() => (entry.type === 'dir' ? loadRepoPath(entry.path) : openRepoFile(entry.path))}
                          className="w-full text-left px-2 py-1.5 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-xs text-zinc-800 dark:text-zinc-200 flex items-center gap-2"
                        >
                          {entry.type === 'dir' ? (
                            <FiFolder size={13} className="text-violet-500 shrink-0" />
                          ) : (
                            <FiFileText size={13} className="text-zinc-400 shrink-0" />
                          )}
                          <span className="truncate">{entry.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] p-3">
                  <p className="text-xs font-mono text-zinc-600 dark:text-zinc-400 mb-2 truncate">
                    {repoFilePath || 'Выберите файл'}
                  </p>
                  <div className="max-h-80 overflow-auto">
                    {repoFileLoading ? (
                      <p className="text-zinc-500 text-xs">Открытие файла...</p>
                    ) : repoFilePath ? (
                      <pre className="text-xs text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap font-mono">
                        {repoFileContent}
                      </pre>
                    ) : (
                      <p className="text-zinc-500 text-xs">Откройте файл из дерева слева для просмотра исходного кода.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {lightboxFile && (
          <div
            className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
            onClick={() => setLightboxFile(null)}
          >
            <img
              src={getFileUrl(lightboxFile)}
              alt={getFileName(lightboxFile)}
              className="max-w-full max-h-full object-contain"
              onClick={(e) => e.stopPropagation()}
            />
            <button
              type="button"
              className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 text-white hover:bg-white/20"
              onClick={() => setLightboxFile(null)}
            >
              <FiX size={20} />
            </button>
          </div>
        )}

        {textViewerFile && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-[#111114] rounded-xl border border-zinc-200 dark:border-zinc-800 w-full max-w-2xl max-h-[80vh] flex flex-col">
              <div className="flex items-center justify-between p-3.5 border-b border-zinc-200 dark:border-zinc-800">
                <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {getFileName(textViewerFile)}
                </span>
                <button
                  type="button"
                  className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  onClick={() => setTextViewerFile(null)}
                >
                  <FiX size={18} />
                </button>
              </div>
              <div className="p-4 overflow-auto flex-1">
                {textLoading ? (
                  <p className="text-xs text-zinc-500">Загрузка...</p>
                ) : (
                  <pre className="text-zinc-800 dark:text-zinc-200 text-xs whitespace-pre-wrap font-mono">
                    {textContent}
                  </pre>
                )}
              </div>
            </div>
          </div>
        )}

        <section className={cardCls}>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-3 flex items-center gap-2">
            <FiMessageSquare size={15} className="text-zinc-500" /> Обсуждение ({comments.length})
          </h2>
          <div className="space-y-2 mb-5">
            {replyingToId && (
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <span>Ответ на комментарий</span>
                <button
                  type="button"
                  className="text-violet-600 dark:text-violet-400 hover:underline"
                  onClick={() => {
                    setReplyingToId(null);
                    setReplyText('');
                  }}
                >
                  Отмена
                </button>
              </div>
            )}
            <textarea
              value={replyingToId ? replyText : newComment}
              onChange={(e) => (replyingToId ? setReplyText(e.target.value) : setNewComment(e.target.value))}
              rows={3}
              placeholder={replyingToId ? 'Написать ответ...' : 'Оставить рецензию или комментарий...'}
              className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 text-sm outline-none focus:border-violet-500"
            />
            <button
              type="button"
              onClick={async () => {
                const text = replyingToId ? replyText : newComment;
                if (!text.trim()) return;
                const parentId = replyingToId || undefined;
                await dispatch(createFeedComment({ postId, content: text.trim(), parent_id: parentId }));
                if (parentId) {
                  setExpandedReplies((s) => new Set(s).add(parentId));
                  setReplyingToId(null);
                  setReplyText('');
                } else {
                  setNewComment('');
                }
              }}
              className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-semibold transition-colors"
            >
              {replyingToId ? 'Отправить ответ' : 'Опубликовать'}
            </button>
          </div>

          {commentsLoading ? (
            <p className="text-zinc-500 text-xs">Загрузка комментариев...</p>
          ) : (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
              {comments.map((comment) => {
                const replies = repliesMap[String(comment.id)] || [];
                const expanded = expandedReplies.has(comment.id);
                const repliesLoaded = replies.length > 0 || loadingReplies.has(comment.id);
                const rc = comment.replies_count || 0;

                return (
                  <div
                    key={comment.id}
                    className="p-3.5 bg-zinc-50 dark:bg-[#18181b] rounded-lg border border-zinc-200 dark:border-zinc-800"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-zinc-900 dark:text-zinc-100 text-xs font-semibold">
                          {comment.user?.username ||
                            `${comment.user?.name || ''} ${comment.user?.lastname || ''}`.trim() ||
                            `user#${comment.user?.id || ''}`}
                        </p>
                        {editingCommentId === comment.id ? (
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="w-full mt-2 px-2.5 py-1.5 text-sm bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-700 rounded-md text-zinc-900 dark:text-zinc-100"
                          />
                        ) : (
                          <p className="text-zinc-700 dark:text-zinc-300 text-sm mt-1">{comment.content}</p>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 tabular-nums shrink-0">
                        {new Date(comment.created_at).toLocaleDateString('ru-RU')}
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-3 text-xs flex-wrap">
                      <button
                        type="button"
                        className={`inline-flex items-center gap-1 tabular-nums ${
                          comment.is_liked_by_user
                            ? 'text-violet-600 dark:text-violet-400 font-medium'
                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                        onClick={() =>
                          dispatch(
                            toggleFeedCommentLike({
                              commentId: comment.id,
                              shouldLike: !comment.is_liked_by_user,
                            })
                          )
                        }
                      >
                        <FiHeart size={12} className={comment.is_liked_by_user ? 'fill-current' : ''} />{' '}
                        {comment.likes_count || 0}
                      </button>
                      <button
                        type="button"
                        className="text-zinc-500 hover:text-violet-600 dark:hover:text-violet-400"
                        onClick={() => setReplyingToId(comment.id)}
                      >
                        Ответить
                      </button>
                      {String(comment.user?.id ?? comment.user?.user_id ?? comment.user_id) === String(myUserId) && (
                        <>
                          {editingCommentId === comment.id ? (
                            <>
                              <button
                                type="button"
                                className="text-violet-600 dark:text-violet-400 font-medium"
                                onClick={async () => {
                                  await dispatch(updateFeedComment({ commentId: comment.id, content: editingText }));
                                  setEditingCommentId(null);
                                  setEditingText('');
                                }}
                              >
                                Сохранить
                              </button>
                              <button
                                type="button"
                                className="text-zinc-500"
                                onClick={() => {
                                  setEditingCommentId(null);
                                  setEditingText('');
                                }}
                              >
                                Отмена
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                              onClick={() => {
                                setEditingCommentId(comment.id);
                                setEditingText(comment.content || '');
                              }}
                            >
                              Изменить
                            </button>
                          )}
                          <button
                            type="button"
                            className="text-red-500 hover:underline"
                            onClick={() => dispatch(deleteFeedComment(comment.id))}
                          >
                            Удалить
                          </button>
                        </>
                      )}
                    </div>

                    {rc > 0 && (
                      <div className="mt-2">
                        <button
                          type="button"
                          className="text-zinc-500 hover:text-violet-600 dark:hover:text-violet-400 text-xs font-medium"
                          onClick={() => toggleReplies(comment.id)}
                          disabled={loadingReplies.has(comment.id)}
                        >
                          {loadingReplies.has(comment.id)
                            ? 'Загрузка...'
                            : expanded
                              ? 'Скрыть ответы'
                              : `Показать ответы (${repliesLoaded ? replies.length : rc})`}
                        </button>
                        {expanded && replies.length > 0 && (
                          <div className="mt-2 ml-3 sm:ml-4 space-y-2 border-l-2 border-zinc-200 dark:border-zinc-800 pl-3">
                            {replies.map((r) => (
                              <div
                                key={r.id}
                                className="p-2.5 bg-white dark:bg-[#111114] rounded-lg border border-zinc-200 dark:border-zinc-800"
                              >
                                <p className="text-zinc-900 dark:text-zinc-100 text-xs font-semibold">
                                  {r.user?.username ||
                                    `${r.user?.name || ''} ${r.user?.lastname || ''}`.trim() ||
                                    `user#${r.user?.id || ''}`}
                                </p>
                                <p className="text-zinc-700 dark:text-zinc-300 text-sm mt-1">{r.content}</p>
                                <div className="mt-1.5 flex items-center gap-3 text-xs">
                                  <span className="text-zinc-500 tabular-nums">
                                    {new Date(r.created_at).toLocaleDateString('ru-RU')}
                                  </span>
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-1 text-zinc-500 hover:text-violet-600"
                                    onClick={() =>
                                      dispatch(
                                        toggleFeedCommentLike({
                                          commentId: r.id,
                                          shouldLike: !r.is_liked_by_user,
                                        })
                                      )
                                    }
                                  >
                                    <FiHeart size={11} className={r.is_liked_by_user ? 'fill-current text-violet-600' : ''} />{' '}
                                    {r.likes_count || 0}
                                  </button>
                                  <button
                                    type="button"
                                    className="text-zinc-500 hover:text-violet-600"
                                    onClick={() => setReplyingToId(comment.id)}
                                  >
                                    Ответить
                                  </button>
                                  {String(r.user?.id ?? r.user?.user_id ?? r.user_id) === String(myUserId) && (
                                    <button
                                      type="button"
                                      className="text-red-500"
                                      onClick={() => dispatch(deleteFeedComment(r.id))}
                                    >
                                      Удалить
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {comments.length === 0 && <p className="text-zinc-500 text-xs">Комментариев пока нет.</p>}
            </div>
          )}
        </section>
      </div>
    </Header>
  );
}
