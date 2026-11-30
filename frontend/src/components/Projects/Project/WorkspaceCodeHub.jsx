import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  FaGithub,
  FaFolder,
  FaFileCode,
  FaCode,
  FaPlus,
  FaTrash,
  FaExternalLinkAlt,
  FaCopy,
  FaCheck,
  FaCodeBranch,
  FaStar,
  FaArrowLeft,
  FaSearch,
  FaEdit,
} from 'react-icons/fa';
import { FiX } from 'react-icons/fi';
import { githubAPI, studioAPI } from '../../../services/api';
import { updateWorkspace, fetchProject } from '../../../store/slices/projects';

const LANGUAGES = [
  'javascript',
  'typescript',
  'python',
  'sql',
  'bash',
  'json',
  'yaml',
  'dockerfile',
  'css',
  'html',
  'go',
  'rust',
  'cpp',
  'java',
];

export default function WorkspaceCodeHub({ projectId, workspaceId, workspace }) {
  const dispatch = useDispatch();
  const { profile } = useSelector((state) => state.profile);
  const githubToken = profile?.github_access_token || null;

  const [subTab, setSubTab] = useState('github'); // github | snippets

  // --- GitHub Repositories ---
  const repositories = useMemo(() => {
    const raw = workspace?.github_links || [];
    return raw
      .map((item, idx) => {
        const url = typeof item === 'string' ? item : item?.link || item?.url || '';
        const cleaned = url.replace(/\/+$/, '').replace(/\.git$/, '');
        const match = cleaned.match(/github\.com\/([^/]+)\/([^/]+)/i);
        if (!match) return null;
        return {
          id: `gh-${idx}`,
          url: cleaned,
          owner: match[1],
          name: match[2],
          rawIndex: idx,
        };
      })
      .filter(Boolean);
  }, [workspace?.github_links]);

  const [addingRepo, setAddingRepo] = useState(false);
  const [newRepoUrl, setNewRepoUrl] = useState('');
  const [repoError, setRepoError] = useState('');

  const [selectedRepo, setSelectedRepo] = useState(null);
  const [repoMeta, setRepoMeta] = useState(null);
  const [branches, setBranches] = useState([]);
  const [activeBranch, setActiveBranch] = useState('main');
  const [repoContents, setRepoContents] = useState([]);
  const [currentPath, setCurrentPath] = useState('');
  const [loadingRepo, setLoadingRepo] = useState(false);
  const [viewingFile, setViewingFile] = useState(null);
  const [fileContent, setFileContent] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [commits, setCommits] = useState([]);
  const [showCommits, setShowCommits] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // --- Team Snippets Vault ---
  const [snippets, setSnippets] = useState([]);
  const [snippetsLoading, setSnippetsLoading] = useState(false);
  const [snippetSearch, setSnippetSearch] = useState('');
  const [snippetLangFilter, setSnippetLangFilter] = useState('all');
  const [snippetModalOpen, setSnippetModalOpen] = useState(false);
  const [editingSnippet, setEditingSnippet] = useState(null);
  const [snippetForm, setSnippetForm] = useState({
    title: '',
    language: 'javascript',
    description: '',
    code: '',
    tags: '',
  });
  const [savingSnippet, setSavingSnippet] = useState(false);
  const [copiedSnippetId, setCopiedSnippetId] = useState(null);

  const loadSnippets = useCallback(async () => {
    if (!projectId || !workspaceId) return;
    setSnippetsLoading(true);
    try {
      const { data } = await studioAPI.listSnippets(projectId, workspaceId);
      setSnippets(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load snippets:', err);
    } finally {
      setSnippetsLoading(false);
    }
  }, [projectId, workspaceId]);

  useEffect(() => {
    loadSnippets();
  }, [loadSnippets]);

  const fetchGithubJson = useCallback(
    async (url) => {
      const res = await fetch(url, { headers: githubAPI.buildHeaders(githubToken) });
      if (!res.ok) {
        const txt = await res.text();
        if (res.status === 403) {
          throw new Error('Лимит запросов GitHub API. Подключите GitHub в профиле для увеличения лимита.');
        }
        if (res.status === 404) {
          throw new Error('Репозиторий не найден или является приватным (подключите GitHub в профиле).');
        }
        throw new Error(`GitHub ${res.status}: ${txt.slice(0, 140)}`);
      }
      return res.json();
    },
    [githubToken]
  );

  const loadDirectory = useCallback(
    async (repo, path = '', branch = null) => {
      setLoadingRepo(true);
      setRepoError('');
      setViewingFile(null);
      try {
        const refQuery = branch ? `?ref=${encodeURIComponent(branch)}` : '';
        const encodedPath = path ? `/${path.split('/').map(encodeURIComponent).join('/')}` : '';
        const data = await fetchGithubJson(
          `https://api.github.com/repos/${repo.owner}/${repo.name}/contents${encodedPath}${refQuery}`
        );
        const sorted = (Array.isArray(data) ? data : [data]).sort((a, b) => {
          if (a.type === 'dir' && b.type !== 'dir') return -1;
          if (a.type !== 'dir' && b.type === 'dir') return 1;
          return a.name.localeCompare(b.name);
        });
        setRepoContents(sorted);
        setCurrentPath(path);
      } catch (err) {
        setRepoError(err.message);
        setRepoContents([]);
      } finally {
        setLoadingRepo(false);
      }
    },
    [fetchGithubJson]
  );

  const handleOpenRepo = async (repo) => {
    setSelectedRepo(repo);
    setShowCommits(false);
    setRepoMeta(null);
    setBranches([]);
    setCommits([]);
    setLoadingRepo(true);
    setRepoError('');
    try {
      const meta = await fetchGithubJson(`https://api.github.com/repos/${repo.owner}/${repo.name}`);
      setRepoMeta(meta);
      const defBranch = meta.default_branch || 'main';
      setActiveBranch(defBranch);

      const [brList, commitList] = await Promise.allSettled([
        fetchGithubJson(`https://api.github.com/repos/${repo.owner}/${repo.name}/branches?per_page=30`),
        fetchGithubJson(`https://api.github.com/repos/${repo.owner}/${repo.name}/commits?sha=${encodeURIComponent(defBranch)}&per_page=15`),
      ]);
      if (brList.status === 'fulfilled' && Array.isArray(brList.value)) setBranches(brList.value);
      if (commitList.status === 'fulfilled' && Array.isArray(commitList.value)) setCommits(commitList.value);

      await loadDirectory(repo, '', defBranch);
    } catch (err) {
      setRepoError(err.message);
      setLoadingRepo(false);
    }
  };

  const handleBranchChange = async (nextBranch) => {
    setActiveBranch(nextBranch);
    if (!selectedRepo) return;
    await loadDirectory(selectedRepo, '', nextBranch);
    try {
      const c = await fetchGithubJson(
        `https://api.github.com/repos/${selectedRepo.owner}/${selectedRepo.name}/commits?sha=${encodeURIComponent(nextBranch)}&per_page=15`
      );
      if (Array.isArray(c)) setCommits(c);
    } catch {
      /* ignore */
    }
  };

  const handleOpenFile = async (file) => {
    if (!selectedRepo) return;
    setLoadingFile(true);
    setViewingFile(file);
    setFileContent('');
    try {
      const encodedPath = file.path.split('/').map(encodeURIComponent).join('/');
      const data = await fetchGithubJson(
        `https://api.github.com/repos/${selectedRepo.owner}/${selectedRepo.name}/contents/${encodedPath}?ref=${encodeURIComponent(activeBranch)}`
      );
      if (data.content && data.encoding === 'base64') {
        setFileContent(githubAPI.decodeBase64Utf8(data.content));
      } else {
        setFileContent('// Файл слишком большой или бинарный — откройте его на GitHub.');
      }
    } catch (err) {
      setFileContent(`// Ошибка загрузки файла: ${err.message}`);
    } finally {
      setLoadingFile(false);
    }
  };

  const handleAddRepo = async (e) => {
    e.preventDefault();
    const cleaned = newRepoUrl.trim().replace(/\/+$/, '');
    if (!/github\.com\/[^/]+\/[^/]+/i.test(cleaned)) {
      setRepoError('Введите корректную ссылку вида https://github.com/owner/repo');
      return;
    }
    const existing = (workspace?.github_links || []).map((l) => (typeof l === 'string' ? l : l?.url || l?.link)).filter(Boolean);
    if (existing.includes(cleaned)) {
      setRepoError('Этот репозиторий уже добавлен');
      return;
    }
    try {
      await dispatch(
        updateWorkspace({
          projectId,
          workspaceId,
          workspaceData: { github_links: [...existing, cleaned] },
        })
      ).unwrap();
      dispatch(fetchProject(projectId));
      setNewRepoUrl('');
      setAddingRepo(false);
      setRepoError('');
    } catch {
      setRepoError('Не удалось сохранить репозиторий');
    }
  };

  const handleRemoveRepo = async (repo) => {
    if (!window.confirm(`Отвязать репозиторий ${repo.owner}/${repo.name}?`)) return;
    const next = (workspace?.github_links || [])
      .filter((_, idx) => idx !== repo.rawIndex)
      .map((l) => (typeof l === 'string' ? l : l?.url || l?.link))
      .filter(Boolean);
    try {
      await dispatch(updateWorkspace({ projectId, workspaceId, workspaceData: { github_links: next } })).unwrap();
      dispatch(fetchProject(projectId));
      if (selectedRepo?.url === repo.url) setSelectedRepo(null);
    } catch (err) {
      console.error(err);
    }
  };

  const copyText = (text, id = null) => {
    navigator.clipboard.writeText(text || '');
    if (id) {
      setCopiedSnippetId(id);
      setTimeout(() => setCopiedSnippetId(null), 1800);
    } else {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  // Snippet CRUD
  const openSnippetModal = (snippet = null) => {
    setEditingSnippet(snippet);
    setSnippetForm(
      snippet
        ? {
            title: snippet.title || '',
            language: snippet.language || 'javascript',
            description: snippet.description || '',
            code: snippet.code || '',
            tags: (snippet.tags || []).join(', '),
          }
        : { title: '', language: 'javascript', description: '', code: '', tags: '' }
    );
    setSnippetModalOpen(true);
  };

  const handleSaveSnippet = async (e) => {
    e.preventDefault();
    if (!snippetForm.title.trim()) return;
    setSavingSnippet(true);
    const payload = {
      title: snippetForm.title.trim(),
      language: snippetForm.language,
      description: snippetForm.description.trim() || null,
      code: snippetForm.code,
      tags: snippetForm.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };
    try {
      if (editingSnippet) {
        const { data } = await studioAPI.updateSnippet(projectId, workspaceId, editingSnippet.id, payload);
        setSnippets((prev) => prev.map((s) => (s.id === data.id ? data : s)));
      } else {
        const { data } = await studioAPI.createSnippet(projectId, workspaceId, payload);
        setSnippets((prev) => [data, ...prev]);
      }
      setSnippetModalOpen(false);
    } catch (err) {
      console.error('Failed to save snippet:', err);
    } finally {
      setSavingSnippet(false);
    }
  };

  const handleDeleteSnippet = async (snippetId) => {
    if (!window.confirm('Удалить этот сниппет?')) return;
    try {
      await studioAPI.deleteSnippet(projectId, workspaceId, snippetId);
      setSnippets((prev) => prev.filter((s) => s.id !== snippetId));
    } catch (err) {
      console.error(err);
    }
  };

  const filteredSnippets = useMemo(() => {
    const q = snippetSearch.trim().toLowerCase();
    return snippets.filter((s) => {
      if (snippetLangFilter !== 'all' && s.language !== snippetLangFilter) return false;
      if (!q) return true;
      return (
        (s.title || '').toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q) ||
        (s.code || '').toLowerCase().includes(q) ||
        (s.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [snippets, snippetSearch, snippetLangFilter]);

  const pathSegments = currentPath ? currentPath.split('/').filter(Boolean) : [];
  const isMarkdownFile = viewingFile?.name?.toLowerCase().endsWith('.md');

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-gray-900/75 border border-gray-200 dark:border-gray-800 rounded-2xl p-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubTab('github')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              subTab === 'github'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            <FaGithub size={15} />
            GitHub Репозитории ({repositories.length})
          </button>
          <button
            onClick={() => setSubTab('snippets')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              subTab === 'snippets'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            <FaCode size={15} />
            Библиотека сниппетов ({snippets.length})
          </button>
        </div>

        {subTab === 'github' ? (
          <button
            onClick={() => setAddingRepo((v) => !v)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
          >
            <FaPlus size={11} /> Привязать репозиторий
          </button>
        ) : (
          <button
            onClick={() => openSnippetModal(null)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
          >
            <FaPlus size={11} /> Новый сниппет
          </button>
        )}
      </div>

      {/* GITHUB TAB */}
      {subTab === 'github' && (
        <div className="space-y-4">
          {addingRepo && (
            <form
              onSubmit={handleAddRepo}
              className="p-4 rounded-2xl bg-white dark:bg-gray-900 border border-purple-500/40 flex flex-col sm:flex-row gap-3"
            >
              <input
                type="url"
                required
                value={newRepoUrl}
                onChange={(e) => setNewRepoUrl(e.target.value)}
                placeholder="https://github.com/owner/repository"
                className="flex-1 px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium"
                >
                  Добавить
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddingRepo(false);
                    setRepoError('');
                  }}
                  className="px-3 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 text-sm"
                >
                  Отмена
                </button>
              </div>
            </form>
          )}

          {repoError && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 dark:text-red-400 text-sm">
              {repoError}
            </div>
          )}

          {!selectedRepo ? (
            repositories.length === 0 ? (
              <div className="p-12 text-center rounded-2xl bg-white dark:bg-gray-900/70 border border-gray-200 dark:border-gray-800">
                <FaGithub className="mx-auto text-4xl text-gray-400 mb-3" />
                <h4 className="text-base font-bold text-gray-900 dark:text-white mb-1">
                  Нет привязанных GitHub-репозиториев
                </h4>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                  Публичные репозитории работают сразу без авторизации, а для приватных подключите GitHub в профиле.
                </p>
                <button
                  onClick={() => setAddingRepo(true)}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium"
                >
                  Добавить первый репозиторий
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {repositories.map((repo) => (
                  <div
                    key={repo.id}
                    onClick={() => handleOpenRepo(repo)}
                    className="group p-5 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800 hover:border-purple-500/60 cursor-pointer transition-all hover:shadow-lg"
                  >
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-xl text-gray-800 dark:text-white shrink-0">
                          <FaGithub />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-gray-900 dark:text-white truncate">{repo.name}</div>
                          <div className="text-xs text-gray-500 truncate">{repo.owner}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <a
                          href={repo.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="p-1.5 text-gray-400 hover:text-purple-500"
                          title="Открыть на GitHub"
                        >
                          <FaExternalLinkAlt size={12} />
                        </a>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveRepo(repo);
                          }}
                          className="p-1.5 text-gray-400 hover:text-red-500"
                          title="Отвязать"
                        >
                          <FaTrash size={12} />
                        </button>
                      </div>
                    </div>
                    <div className="text-xs text-purple-600 dark:text-purple-400 font-medium group-hover:underline">
                      Открыть проводник кода →
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            /* Repo Explorer */
            <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#0d101b] border border-gray-200 dark:border-gray-800 shadow-lg">
              {/* Repo Top Bar */}
              <div className="p-4 border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#111524] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      setSelectedRepo(null);
                      setViewingFile(null);
                      setRepoError('');
                    }}
                    className="p-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:text-purple-500"
                  >
                    <FaArrowLeft size={13} />
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-gray-900 dark:text-white">
                        {selectedRepo.owner}/{selectedRepo.name}
                      </span>
                      {repoMeta?.stargazers_count != null && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center gap-1">
                          <FaStar size={10} /> {repoMeta.stargazers_count}
                        </span>
                      )}
                      {repoMeta?.language && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300">
                          {repoMeta.language}
                        </span>
                      )}
                    </div>
                    {repoMeta?.description && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{repoMeta.description}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {branches.length > 0 && (
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                      <FaCodeBranch size={12} className="text-purple-500" />
                      <select
                        value={activeBranch}
                        onChange={(e) => handleBranchChange(e.target.value)}
                        className="bg-transparent text-xs font-medium text-gray-800 dark:text-gray-200 outline-none"
                      >
                        {branches.map((b) => (
                          <option key={b.name} value={b.name} className="bg-white dark:bg-gray-900">
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <button
                    onClick={() => setShowCommits((v) => !v)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      showCommits
                        ? 'bg-purple-600 border-purple-600 text-white'
                        : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    Коммиты ({commits.length})
                  </button>
                  <a
                    href={`${selectedRepo.url}/tree/${encodeURIComponent(activeBranch)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-purple-500 flex items-center gap-1.5"
                  >
                    GitHub <FaExternalLinkAlt size={10} />
                  </a>
                </div>
              </div>

              {showCommits ? (
                <div className="p-4 divide-y divide-gray-200 dark:divide-gray-800 max-h-[60vh] overflow-y-auto">
                  {commits.map((c) => (
                    <a
                      key={c.sha}
                      href={c.html_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/40 px-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-gray-900 dark:text-white truncate">
                          {c.commit?.message?.split('\n')[0]}
                        </div>
                        <div className="text-xs text-gray-500 mt-0.5">
                          {c.commit?.author?.name} •{' '}
                          {c.commit?.author?.date ? new Date(c.commit.author.date).toLocaleString('ru-RU') : ''}
                        </div>
                      </div>
                      <span className="font-mono text-xs px-2 py-1 rounded bg-gray-100 dark:bg-gray-800 text-purple-600 dark:text-purple-400 shrink-0">
                        {c.sha?.slice(0, 7)}
                      </span>
                    </a>
                  ))}
                </div>
              ) : (
                <>
                  {/* Breadcrumbs */}
                  <div className="px-4 py-2 border-b border-gray-200 dark:border-gray-800 flex items-center gap-1.5 text-xs flex-wrap">
                    <button
                      onClick={() => loadDirectory(selectedRepo, '', activeBranch)}
                      className="font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                    >
                      {selectedRepo.name}
                    </button>
                    {pathSegments.map((seg, i) => {
                      const targetPath = pathSegments.slice(0, i + 1).join('/');
                      return (
                        <React.Fragment key={targetPath}>
                          <span className="text-gray-400">/</span>
                          <button
                            onClick={() => loadDirectory(selectedRepo, targetPath, activeBranch)}
                            className="text-gray-700 dark:text-gray-300 hover:text-purple-500"
                          >
                            {seg}
                          </button>
                        </React.Fragment>
                      );
                    })}
                    {viewingFile && (
                      <>
                        <span className="text-gray-400">/</span>
                        <span className="font-semibold text-gray-900 dark:text-white">{viewingFile.name}</span>
                      </>
                    )}
                  </div>

                  {/* File Viewer OR Directory Listing */}
                  {viewingFile ? (
                    <div>
                      <div className="px-4 py-2 bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
                        <button
                          onClick={() => setViewingFile(null)}
                          className="text-xs font-medium text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                        >
                          <FaArrowLeft size={10} /> Назад к файлам
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => copyText(fileContent)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-700 dark:text-gray-200"
                          >
                            {copiedCode ? <FaCheck className="text-emerald-500" /> : <FaCopy />}
                            {copiedCode ? 'Скопировано' : 'Копировать'}
                          </button>
                          <a
                            href={`${selectedRepo.url}/blob/${encodeURIComponent(activeBranch)}/${viewingFile.path}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-700 dark:text-gray-200 flex items-center gap-1"
                          >
                            На GitHub <FaExternalLinkAlt size={10} />
                          </a>
                        </div>
                      </div>
                      {loadingFile ? (
                        <div className="py-16 text-center text-gray-400 text-sm">Загрузка файла...</div>
                      ) : isMarkdownFile ? (
                        <div className="p-6 prose prose-sm dark:prose-invert max-w-none max-h-[62vh] overflow-y-auto">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{fileContent}</ReactMarkdown>
                        </div>
                      ) : (
                        <div className="max-h-[62vh] overflow-auto bg-[#0b0e17] text-gray-100 p-4 font-mono text-xs leading-6">
                          {fileContent.split('\n').map((line, idx) => (
                            <div key={idx} className="flex hover:bg-white/5">
                              <span className="w-10 text-right pr-4 select-none text-gray-600 shrink-0">
                                {idx + 1}
                              </span>
                              <span className="whitespace-pre">{line}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : loadingRepo ? (
                    <div className="py-16 text-center text-gray-400 text-sm">Загрузка структуры репозитория...</div>
                  ) : (
                    <div className="divide-y divide-gray-100 dark:divide-gray-800/80 max-h-[60vh] overflow-y-auto">
                      {currentPath && (
                        <button
                          onClick={() => {
                            const parent = pathSegments.slice(0, -1).join('/');
                            loadDirectory(selectedRepo, parent, activeBranch);
                          }}
                          className="w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm text-purple-600 dark:text-purple-400 hover:bg-gray-50 dark:hover:bg-gray-800/50"
                        >
                          <FaFolder /> ..
                        </button>
                      )}
                      {repoContents.map((item) => (
                        <button
                          key={item.sha || item.path}
                          onClick={() =>
                            item.type === 'dir'
                              ? loadDirectory(selectedRepo, item.path, activeBranch)
                              : handleOpenFile(item)
                          }
                          className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {item.type === 'dir' ? (
                              <FaFolder className="text-amber-500 shrink-0" />
                            ) : (
                              <FaFileCode className="text-blue-400 shrink-0" />
                            )}
                            <span className="text-sm text-gray-800 dark:text-gray-200 truncate">{item.name}</span>
                          </div>
                          {item.size > 0 && (
                            <span className="text-xs text-gray-400 font-mono">
                              {item.size > 1024 ? `${(item.size / 1024).toFixed(1)} KB` : `${item.size} B`}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* SNIPPETS VAULT TAB */}
      {subTab === 'snippets' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-xs" />
              <input
                type="text"
                value={snippetSearch}
                onChange={(e) => setSnippetSearch(e.target.value)}
                placeholder="Поиск по названию, коду или тегам..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
              />
            </div>
            <select
              value={snippetLangFilter}
              onChange={(e) => setSnippetLangFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-sm text-gray-800 dark:text-gray-200 outline-none"
            >
              <option value="all">Все языки</option>
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          {snippetsLoading ? (
            <div className="py-12 text-center text-gray-400">Загрузка сниппетов...</div>
          ) : filteredSnippets.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-white dark:bg-gray-900/70 border border-gray-200 dark:border-gray-800">
              <FaCode className="mx-auto text-4xl text-purple-500/50 mb-3" />
              <h4 className="text-base font-bold text-gray-900 dark:text-white mb-1">
                Хранилище командных сниппетов пусто
              </h4>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                Сохраняйте полезные SQL-запросы, Docker-команды, конфиги и фрагменты кода для всей команды.
              </p>
              <button
                onClick={() => openSnippetModal(null)}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium"
              >
                Создать первый сниппет
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredSnippets.map((sn) => (
                <div
                  key={sn.id}
                  className="rounded-2xl overflow-hidden bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex flex-col shadow-sm"
                >
                  <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-800 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-sm text-gray-900 dark:text-white truncate">{sn.title}</h4>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300">
                          {sn.language}
                        </span>
                      </div>
                      {sn.description && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{sn.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => copyText(sn.code, sn.id)}
                        className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 hover:text-purple-500"
                        title="Копировать код"
                      >
                        {copiedSnippetId === sn.id ? <FaCheck className="text-emerald-500" size={13} /> : <FaCopy size={13} />}
                      </button>
                      <button
                        onClick={() => openSnippetModal(sn)}
                        className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 hover:text-blue-500"
                        title="Редактировать"
                      >
                        <FaEdit size={13} />
                      </button>
                      <button
                        onClick={() => handleDeleteSnippet(sn.id)}
                        className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 hover:text-red-500"
                        title="Удалить"
                      >
                        <FaTrash size={13} />
                      </button>
                    </div>
                  </div>
                  <pre className="p-4 bg-[#0b0e17] text-gray-100 font-mono text-xs overflow-x-auto max-h-60 leading-5">
                    <code>{sn.code}</code>
                  </pre>
                  {((sn.tags && sn.tags.length > 0) || sn.creator_name) && (
                    <div className="px-4 py-2 bg-gray-50 dark:bg-gray-900/60 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between gap-2 text-[11px] text-gray-500">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(sn.tags || []).map((t) => (
                          <span key={t} className="px-1.5 py-0.5 rounded bg-gray-200/70 dark:bg-gray-800">
                            #{t}
                          </span>
                        ))}
                      </div>
                      {sn.creator_name && <span className="shrink-0">{sn.creator_name}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Snippet Modal */}
      {snippetModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                {editingSnippet ? 'Редактировать сниппет' : 'Новый код-сниппет'}
              </h3>
              <button onClick={() => setSnippetModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveSnippet} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Название *</label>
                  <input
                    required
                    value={snippetForm.title}
                    onChange={(e) => setSnippetForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Например: Docker deploy script"
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Язык</label>
                  <select
                    value={snippetForm.language}
                    onChange={(e) => setSnippetForm((p) => ({ ...p, language: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Описание</label>
                <input
                  value={snippetForm.description}
                  onChange={(e) => setSnippetForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Краткое пояснение..."
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Код</label>
                <textarea
                  rows={10}
                  value={snippetForm.code}
                  onChange={(e) => setSnippetForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="Вставьте код..."
                  className="w-full p-3 rounded-xl bg-[#0b0e17] text-gray-100 border border-gray-700 font-mono text-xs outline-none focus:border-purple-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                  Теги (через запятую)
                </label>
                <input
                  value={snippetForm.tags}
                  onChange={(e) => setSnippetForm((p) => ({ ...p, tags: e.target.value }))}
                  placeholder="backend, deploy, sql"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSnippetModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-sm"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={savingSnippet}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium"
                >
                  {savingSnippet ? 'Сохранение...' : 'Сохранить'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
