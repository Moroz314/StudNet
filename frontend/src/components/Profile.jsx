import React, { useEffect, useState, useCallback, useRef } from 'react';
import Header from '../ui/Header';
import {
  FaGithub,
  FaTelegram,
  FaVk,
  FaInstagram,
  FaUniversity,
  FaBook,
  FaGraduationCap,
} from 'react-icons/fa';
import {
  FiX,
  FiCode,
  FiLayers,
  FiCheck,
  FiLogOut,
  FiEdit2,
  FiCamera,
  FiTrash2,
  FiGlobe,
  FiPlus,
  FiArrowRight,
} from 'react-icons/fi';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchProfile,
  updateProfile,
  uploadAvatar,
  deleteAvatar,
  clearProfile,
} from '../store/slices/profile';
import { logout } from '../store/slices/auth';
import { resetChatState } from '../store/slices/chatSlice';
import { resetProjectsState } from '../store/slices/projects';
import { normalizeAssetUrl, profileAPI, projectsAPI, formatApiError } from '../services/api';
import { Link, useNavigate } from 'react-router-dom';

const GITHUB_CLIENT_ID = import.meta.env.VITE_GITHUB_CLIENT_ID || '';

function parseSocialLinks(links = []) {
  const result = { github: null, telegram: null, vk: null, instagram: null, other: [] };
  (Array.isArray(links) ? links : []).forEach((raw) => {
    const url = typeof raw === 'string' ? raw.trim() : '';
    if (!url || url === '#') return;
    const lower = url.toLowerCase();
    if (lower.includes('github.com') || lower.includes('github.io')) result.github = url;
    else if (lower.includes('t.me') || lower.includes('telegram')) result.telegram = url;
    else if (lower.includes('vk.com')) result.vk = url;
    else if (lower.includes('instagram.com')) result.instagram = url;
    else result.other.push(url);
  });
  return result;
}

export default function Profile() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const avatarInputRef = useRef(null);

  const { profile, isLoading, isSaving, avatarUploading, error } = useSelector((state) => state.profile);

  const [avatarError, setAvatarError] = useState(false);
  const [gitHubLoading, setGitHubLoading] = useState(false);
  const [gitHubError, setGitHubError] = useState('');
  const [userProjects, setUserProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editError, setEditError] = useState('');
  const [editForm, setEditForm] = useState({
    name: '',
    lastname: '',
    username: '',
    university: '',
    faculty: '',
    course: 1,
    info: '',
    github: '',
    telegram: '',
    vk: '',
    instagram: '',
    interestsText: '',
    skillsText: '',
  });

  const loadUserProjects = useCallback(async () => {
    try {
      setProjectsLoading(true);
      const response = await projectsAPI.getProjects({ limit: 50, offset: 0 });
      const payload = response?.data;
      setUserProjects(Array.isArray(payload) ? payload : payload?.projects || []);
    } catch {
      setUserProjects([]);
    } finally {
      setProjectsLoading(false);
    }
  }, []);

  const handleGitHubCode = useCallback(
    async (code) => {
      if (!code) return;
      try {
        setGitHubLoading(true);
        setGitHubError('');
        await profileAPI.getGitHub(code);
        await dispatch(fetchProfile()).unwrap();
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch (err) {
        setGitHubError(formatApiError(err, 'Ошибка подключения GitHub'));
      } finally {
        setGitHubLoading(false);
      }
    },
    [dispatch]
  );

  useEffect(() => {
    dispatch(fetchProfile());
    loadUserProjects();

    const code = new URLSearchParams(window.location.search).get('code');
    if (code) handleGitHubCode(code);
  }, [dispatch, loadUserProjects, handleGitHubCode]);

  useEffect(() => {
    setAvatarError(false);
  }, [profile?.avatar_url, profile?.avatar_path]);

  const openEditModal = () => {
    if (!profile) return;
    const socials = parseSocialLinks(profile.links);
    setEditError('');
    setEditForm({
      name: profile.name || '',
      lastname: profile.lastname || '',
      username: profile.username || '',
      university: profile.university || '',
      faculty: profile.faculty || '',
      course: profile.course || 1,
      info: profile.info || '',
      github: socials.github || '',
      telegram: socials.telegram || '',
      vk: socials.vk || '',
      instagram: socials.instagram || '',
      interestsText: (profile.interests || []).join(', '),
      skillsText: (profile.skills || []).join(', '),
    });
    setEditOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setEditError('');
    const links = [editForm.github, editForm.telegram, editForm.vk, editForm.instagram]
      .map((s) => s.trim())
      .filter(Boolean);
    const interests = editForm.interestsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const skills = editForm.skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await dispatch(
        updateProfile({
          name: editForm.name.trim(),
          lastname: editForm.lastname.trim(),
          username: editForm.username.trim().replace(/^@+/, ''),
          university: editForm.university.trim(),
          faculty: editForm.faculty.trim(),
          course: Number(editForm.course) || 1,
          info: editForm.info.trim(),
          links,
          interests,
          skills,
        })
      ).unwrap();
      setEditOpen(false);
    } catch (err) {
      setEditError(formatApiError(err, 'Не удалось сохранить изменения'));
    }
  };

  const handleAvatarFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setGitHubError('Размер аватара не должен превышать 5 МБ');
      return;
    }
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      await dispatch(uploadAvatar(fd)).unwrap();
      await dispatch(fetchProfile());
    } catch (err) {
      setGitHubError(formatApiError(err, 'Не удалось загрузить аватар'));
    }
  };

  const handleDeleteAvatar = async () => {
    if (!window.confirm('Удалить текущий аватар?')) return;
    try {
      await dispatch(deleteAvatar()).unwrap();
    } catch (err) {
      setGitHubError(formatApiError(err));
    }
  };

  const loginWithGitHub = () => {
    if (!GITHUB_CLIENT_ID) {
      setGitHubError('GitHub OAuth (VITE_GITHUB_CLIENT_ID) не настроен на сервере. Публичные репозитории работают и без него.');
      return;
    }
    setGitHubLoading(true);
    setGitHubError('');
    const redirectUri = encodeURIComponent(window.location.origin + window.location.pathname);
    window.location.assign(
      `https://github.com/login/oauth/authorize?client_id=${GITHUB_CLIENT_ID}&redirect_uri=${redirectUri}&scope=user:email%20repo`
    );
  };

  const handleLogout = () => {
    dispatch(logout());
    dispatch(clearProfile());
    dispatch(resetChatState());
    dispatch(resetProjectsState());
    navigate('/login');
  };

  if (isLoading && !profile) {
    return (
      <Header>
        <div className="py-20 text-center">
          <div className="w-8 h-8 border-2 border-violet-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-zinc-500">Загрузка профиля...</p>
        </div>
      </Header>
    );
  }

  if (!profile) {
    return (
      <Header>
        <div className="max-w-md mx-auto mt-14 p-8 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-center">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-2">Профиль не найден</h2>
          <p className="text-sm text-zinc-500 mb-6">{error ? formatApiError(error) : 'Войдите в аккаунт'}</p>
          <button
            onClick={() => navigate('/login')}
            className="w-full py-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-medium text-sm"
          >
            Войти
          </button>
        </div>
      </Header>
    );
  }

  const fullName = [profile.name, profile.lastname].filter(Boolean).join(' ') || profile.username || 'Пользователь';
  const initials = fullName.slice(0, 2).toUpperCase();
  const rawAvatar = normalizeAssetUrl(profile.avatar_url || profile.avatar_path || '');
  const socials = parseSocialLinks(profile.links);
  const gitHubConnected = Boolean(profile.github_access_token);

  const inputCls =
    'w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-violet-500';

  return (
    <Header>
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Profile Header Card */}
        <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-7">
          <div className="flex flex-col lg:flex-row items-start justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 flex-1 min-w-0">
              {/* Avatar */}
              <div className="relative group shrink-0">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-zinc-900 dark:bg-violet-600/20 border border-zinc-200 dark:border-violet-500/30 text-white dark:text-violet-300 text-2xl font-bold flex items-center justify-center overflow-hidden">
                  {rawAvatar && !avatarError ? (
                    <img
                      src={rawAvatar}
                      alt={fullName}
                      onError={() => setAvatarError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarFile}
                />
                <button
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarUploading}
                  className="absolute bottom-1.5 right-1.5 w-8 h-8 rounded-lg bg-violet-600 hover:bg-violet-700 text-white flex items-center justify-center shadow-sm transition-colors"
                  title="Загрузить новый аватар"
                >
                  <FiCamera size={14} />
                </button>
                {rawAvatar && !avatarError && (
                  <button
                    onClick={handleDeleteAvatar}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-md bg-zinc-900/75 hover:bg-red-600 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all"
                    title="Удалить аватар"
                  >
                    <FiTrash2 size={12} />
                  </button>
                )}
              </div>

              {/* Bio & Academic Meta */}
              <div className="flex-1 min-w-0 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 break-words">
                    {fullName}
                  </h1>
                  {profile.username && (
                    <span className="px-2.5 py-0.5 rounded-md bg-violet-500/10 border border-violet-500/20 text-violet-700 dark:text-violet-300 text-xs font-mono">
                      @{profile.username}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {profile.university && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-[#18181b] border border-zinc-200/70 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      <FaUniversity className="text-violet-600 dark:text-violet-400" size={12} /> {profile.university}
                    </span>
                  )}
                  {profile.faculty && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-[#18181b] border border-zinc-200/70 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      <FaGraduationCap className="text-zinc-500 dark:text-zinc-400" size={12} /> {profile.faculty}
                    </span>
                  )}
                  {profile.course ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-[#18181b] border border-zinc-200/70 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                      <FaBook className="text-zinc-500 dark:text-zinc-400" size={11} /> {profile.course} курс
                    </span>
                  ) : null}
                </div>

                <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-2xl">
                  {profile.info || 'Расскажите о себе, научных интересах и проектах — нажмите «Редактировать».'}
                </p>

                <div className="flex items-center gap-2 pt-1">
                  {socials.github && (
                    <a
                      href={socials.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-violet-500"
                      title="GitHub"
                    >
                      <FaGithub size={16} />
                    </a>
                  )}
                  {socials.telegram && (
                    <a
                      href={socials.telegram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sky-600 dark:text-sky-400 hover:border-violet-500"
                      title="Telegram"
                    >
                      <FaTelegram size={16} />
                    </a>
                  )}
                  {socials.vk && (
                    <a
                      href={socials.vk}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-blue-600 dark:text-blue-400 hover:border-violet-500"
                      title="VK"
                    >
                      <FaVk size={16} />
                    </a>
                  )}
                  {socials.instagram && (
                    <a
                      href={socials.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-pink-600 dark:text-pink-400 hover:border-violet-500"
                      title="Instagram"
                    >
                      <FaInstagram size={16} />
                    </a>
                  )}
                  {socials.other.map((u, i) => (
                    <a
                      key={i}
                      href={u}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-violet-600 dark:text-violet-400 hover:border-violet-500"
                      title={u}
                    >
                      <FiGlobe size={16} />
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2 w-full lg:w-56 shrink-0">
              <button
                onClick={openEditModal}
                className="w-full px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <FiEdit2 size={14} /> Редактировать
              </button>

              <button
                onClick={loginWithGitHub}
                disabled={gitHubLoading || gitHubConnected}
                className={`w-full px-4 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors border ${
                  gitHubConnected
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400 cursor-default'
                    : 'bg-zinc-50 dark:bg-[#18181b] border-zinc-200 dark:border-zinc-800 hover:border-violet-500 text-zinc-800 dark:text-zinc-100'
                }`}
              >
                {gitHubConnected ? (
                  <>
                    <FiCheck size={14} /> GitHub подключён
                  </>
                ) : (
                  <>
                    <FaGithub size={15} /> {gitHubLoading ? 'Подключение...' : 'Подключить GitHub'}
                  </>
                )}
              </button>

              <button
                onClick={handleLogout}
                className="w-full px-4 py-2 rounded-lg bg-red-500/10 hover:bg-red-600 text-red-600 dark:text-red-400 hover:text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <FiLogOut size={14} /> Выйти
              </button>

              {gitHubError && (
                <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 p-2.5 rounded-lg">
                  {gitHubError}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Skills & Interests */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-5">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3.5 flex items-center gap-2">
              <FiLayers className="text-violet-600 dark:text-violet-400" size={15} /> Области интересов
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(profile.interests || []).length > 0 ? (
                profile.interests.map((item, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-md bg-violet-500/10 border border-violet-500/20 text-violet-700 dark:text-violet-300 text-xs font-medium"
                  >
                    {item}
                  </span>
                ))
              ) : (
                <span className="text-xs text-zinc-500">Не указаны</span>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-5">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3.5 flex items-center gap-2">
              <FiCode className="text-violet-600 dark:text-violet-400" size={15} /> Навыки и стек
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(profile.skills || []).length > 0 ? (
                profile.skills.map((item, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-mono"
                  >
                    {item}
                  </span>
                ))
              ) : (
                <span className="text-xs text-zinc-500">Не указаны</span>
              )}
            </div>
          </div>
        </div>

        {/* User Projects */}
        <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              Мои проекты ({userProjects.length})
            </h2>
            <Link
              to="/projects/create"
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
            >
              <FiPlus size={13} /> Создать проект
            </Link>
          </div>
          {projectsLoading ? (
            <p className="text-sm text-zinc-400 py-6 text-center">Загрузка проектов...</p>
          ) : userProjects.length === 0 ? (
            <p className="text-sm text-zinc-500 py-6 text-center">У вас пока нет проектов.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {userProjects.map((project) => (
                <Link
                  key={project.id}
                  to={`/projects/${project.id}`}
                  className="p-4 rounded-xl bg-zinc-50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 hover:border-violet-500/60 transition-colors group"
                >
                  <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400 mb-1 truncate">
                    {project.name}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mb-3">
                    {project.description || 'Описание не заполнено'}
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-violet-400">
                    Открыть <FiArrowRight size={12} />
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* EDIT PROFILE MODAL */}
      {editOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-xl w-full max-w-2xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">Редактировать профиль</h3>
              <button onClick={() => setEditOpen(false)} className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200">
                <FiX size={20} />
              </button>
            </div>

            {editError && (
              <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Имя *</label>
                  <input
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Фамилия *</label>
                  <input
                    required
                    value={editForm.lastname}
                    onChange={(e) => setEditForm((p) => ({ ...p, lastname: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Никнейм *</label>
                  <input
                    required
                    value={editForm.username}
                    onChange={(e) => setEditForm((p) => ({ ...p, username: e.target.value }))}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">ВУЗ</label>
                  <input
                    value={editForm.university}
                    onChange={(e) => setEditForm((p) => ({ ...p, university: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Факультет</label>
                  <input
                    value={editForm.faculty}
                    onChange={(e) => setEditForm((p) => ({ ...p, faculty: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Курс</label>
                  <select
                    value={editForm.course}
                    onChange={(e) => setEditForm((p) => ({ ...p, course: Number(e.target.value) }))}
                    className={inputCls}
                  >
                    {[1, 2, 3, 4, 5, 6].map((c) => (
                      <option key={c} value={c}>
                        {c} курс
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">О себе</label>
                <textarea
                  rows={3}
                  value={editForm.info}
                  onChange={(e) => setEditForm((p) => ({ ...p, info: e.target.value }))}
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  placeholder="GitHub URL"
                  value={editForm.github}
                  onChange={(e) => setEditForm((p) => ({ ...p, github: e.target.value }))}
                  className={inputCls}
                />
                <input
                  placeholder="Telegram URL (https://t.me/...)"
                  value={editForm.telegram}
                  onChange={(e) => setEditForm((p) => ({ ...p, telegram: e.target.value }))}
                  className={inputCls}
                />
                <input
                  placeholder="VK URL"
                  value={editForm.vk}
                  onChange={(e) => setEditForm((p) => ({ ...p, vk: e.target.value }))}
                  className={inputCls}
                />
                <input
                  placeholder="Instagram URL"
                  value={editForm.instagram}
                  onChange={(e) => setEditForm((p) => ({ ...p, instagram: e.target.value }))}
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Интересы (через запятую)
                </label>
                <input
                  value={editForm.interestsText}
                  onChange={(e) => setEditForm((p) => ({ ...p, interestsText: e.target.value }))}
                  placeholder="AI, Web, Design, Bioinformatics"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Навыки (через запятую)
                </label>
                <input
                  value={editForm.skillsText}
                  onChange={(e) => setEditForm((p) => ({ ...p, skillsText: e.target.value }))}
                  placeholder="React, Python, FastAPI, PostgreSQL"
                  className={inputCls}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 rounded-lg bg-zinc-100 dark:bg-[#18181b] text-zinc-700 dark:text-zinc-200 text-sm font-medium"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium"
                >
                  {isSaving ? 'Сохранение...' : 'Сохранить'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Header>
  );
}
