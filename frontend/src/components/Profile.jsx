import React, { useEffect, useState, useCallback, useRef } from 'react';
import Header from '../ui/Header';
import {
  FaGithub,
  FaTelegram,
  FaVk,
  FaInstagram,
  FaUniversity,
  FaBook,
  FaCode,
  FaCheck,
  FaSignOutAlt,
  FaEdit,
  FaCamera,
  FaTrash,
  FaGraduationCap,
  FaGlobe,
} from 'react-icons/fa';
import { FiX } from 'react-icons/fi';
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

  // Edit profile modal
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
      setGitHubError('GitHub OAuth (VITE_GITHUB_CLIENT_ID) не настроен на сервере. Публичные репозитории работают и без него!');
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
          <div className="w-10 h-10 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-gray-500">Загрузка профиля...</p>
        </div>
      </Header>
    );
  }

  if (!profile) {
    return (
      <Header>
        <div className="max-w-md mx-auto mt-14 p-8 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-center">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Профиль не найден</h2>
          <p className="text-sm text-gray-500 mb-6">{error ? formatApiError(error) : 'Войдите в аккаунт'}</p>
          <button
            onClick={() => navigate('/login')}
            className="w-full py-2.5 rounded-xl bg-purple-600 text-white font-semibold"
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

  return (
    <Header>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Profile Header Card */}
        <div className="rounded-3xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col lg:flex-row items-start justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 flex-1 min-w-0">
              {/* Avatar with upload button */}
              <div className="relative group shrink-0">
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white text-3xl font-bold flex items-center justify-center overflow-hidden ring-4 ring-purple-500/20 shadow-lg">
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
                  className="absolute bottom-1.5 right-1.5 w-9 h-9 rounded-xl bg-purple-600 hover:bg-purple-700 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-105"
                  title="Загрузить новый аватар"
                >
                  <FaCamera size={14} />
                </button>
                {rawAvatar && !avatarError && (
                  <button
                    onClick={handleDeleteAvatar}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/60 hover:bg-red-600 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all"
                    title="Удалить аватар"
                  >
                    <FaTrash size={11} />
                  </button>
                )}
              </div>

              {/* Bio & Info */}
              <div className="flex-1 min-w-0 space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white break-words">
                    {fullName}
                  </h1>
                  {profile.username && (
                    <span className="px-3 py-1 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300 text-xs font-semibold">
                      @{profile.username}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {profile.university && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gray-100 dark:bg-gray-800/80 text-xs font-medium text-gray-700 dark:text-gray-300">
                      <FaUniversity className="text-purple-500" /> {profile.university}
                    </span>
                  )}
                  {profile.faculty && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gray-100 dark:bg-gray-800/80 text-xs font-medium text-gray-700 dark:text-gray-300">
                      <FaGraduationCap className="text-indigo-500" /> {profile.faculty}
                    </span>
                  )}
                  {profile.course ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gray-100 dark:bg-gray-800/80 text-xs font-medium text-gray-700 dark:text-gray-300">
                      <FaBook className="text-blue-500" /> {profile.course} курс
                    </span>
                  ) : null}
                </div>

                <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed max-w-2xl">
                  {profile.info || 'Расскажите о себе, своих целях и проектах — нажмите «Редактировать».'}
                </p>

                {/* Social Links */}
                <div className="flex items-center gap-3 pt-1">
                  {socials.github && (
                    <a
                      href={socials.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:text-purple-500"
                      title="GitHub"
                    >
                      <FaGithub size={18} />
                    </a>
                  )}
                  {socials.telegram && (
                    <a
                      href={socials.telegram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-sky-500 hover:scale-105 transition-transform"
                      title="Telegram"
                    >
                      <FaTelegram size={18} />
                    </a>
                  )}
                  {socials.vk && (
                    <a
                      href={socials.vk}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-blue-500 hover:scale-105 transition-transform"
                      title="VK"
                    >
                      <FaVk size={18} />
                    </a>
                  )}
                  {socials.instagram && (
                    <a
                      href={socials.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-pink-500 hover:scale-105 transition-transform"
                      title="Instagram"
                    >
                      <FaInstagram size={18} />
                    </a>
                  )}
                  {socials.other.map((u, i) => (
                    <a
                      key={i}
                      href={u}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-purple-500"
                      title={u}
                    >
                      <FaGlobe size={16} />
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2.5 w-full lg:w-56 shrink-0">
              <button
                onClick={openEditModal}
                className="w-full px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <FaEdit size={14} /> Редактировать
              </button>

              <button
                onClick={loginWithGitHub}
                disabled={gitHubLoading || gitHubConnected}
                className={`w-full px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                  gitHubConnected
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 cursor-default'
                    : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-800 dark:text-white'
                }`}
              >
                {gitHubConnected ? (
                  <>
                    <FaCheck /> GitHub подключён
                  </>
                ) : (
                  <>
                    <FaGithub /> {gitHubLoading ? 'Подключение...' : 'Подключить GitHub'}
                  </>
                )}
              </button>

              <button
                onClick={handleLogout}
                className="w-full px-4 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-600 text-red-500 hover:text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <FaSignOutAlt size={14} /> Выйти
              </button>

              {gitHubError && (
                <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 p-2.5 rounded-xl">
                  {gitHubError}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Skills & Interests */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-6">
            <h2 className="text-base font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
              <FaCode className="text-purple-500" /> Интересы
            </h2>
            <div className="flex flex-wrap gap-2">
              {(profile.interests || []).length > 0 ? (
                profile.interests.map((item, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1 rounded-full bg-purple-500/12 text-purple-600 dark:text-purple-300 text-xs font-semibold"
                  >
                    {item}
                  </span>
                ))
              ) : (
                <span className="text-xs text-gray-500">Не указаны</span>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-6">
            <h2 className="text-base font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
              <FaCode className="text-blue-500" /> Навыки и стек
            </h2>
            <div className="flex flex-wrap gap-2">
              {(profile.skills || []).length > 0 ? (
                profile.skills.map((item, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1 rounded-full bg-blue-500/12 text-blue-600 dark:text-blue-300 text-xs font-semibold"
                  >
                    {item}
                  </span>
                ))
              ) : (
                <span className="text-xs text-gray-500">Не указаны</span>
              )}
            </div>
          </div>
        </div>

        {/* User Projects */}
        <div className="rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base font-bold text-gray-900 dark:text-white">
              Мои проекты ({userProjects.length})
            </h2>
            <Link
              to="/projects/create"
              className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline"
            >
              + Создать проект
            </Link>
          </div>
          {projectsLoading ? (
            <p className="text-sm text-gray-400 py-6 text-center">Загрузка проектов...</p>
          ) : userProjects.length === 0 ? (
            <p className="text-sm text-gray-500 py-6 text-center">У вас пока нет проектов.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {userProjects.map((project) => (
                <Link
                  key={project.id}
                  to={`/projects/${project.id}`}
                  className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 hover:border-purple-500/60 transition-all group"
                >
                  <h3 className="font-bold text-sm text-gray-900 dark:text-white group-hover:text-purple-500 mb-1 truncate">
                    {project.name}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mb-3">
                    {project.description || 'Описание не заполнено'}
                  </p>
                  <span className="text-xs font-semibold text-purple-600 dark:text-purple-400">
                    Открыть →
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
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Редактировать профиль</h3>
              <button onClick={() => setEditOpen(false)} className="text-gray-400">
                <FiX size={20} />
              </button>
            </div>

            {editError && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Имя *</label>
                  <input
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Фамилия *</label>
                  <input
                    required
                    value={editForm.lastname}
                    onChange={(e) => setEditForm((p) => ({ ...p, lastname: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Никнейм *</label>
                  <input
                    required
                    value={editForm.username}
                    onChange={(e) => setEditForm((p) => ({ ...p, username: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">ВУЗ</label>
                  <input
                    value={editForm.university}
                    onChange={(e) => setEditForm((p) => ({ ...p, university: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Факультет</label>
                  <input
                    value={editForm.faculty}
                    onChange={(e) => setEditForm((p) => ({ ...p, faculty: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Курс</label>
                  <select
                    value={editForm.course}
                    onChange={(e) => setEditForm((p) => ({ ...p, course: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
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
                <label className="block text-xs font-medium text-gray-500 mb-1">О себе</label>
                <textarea
                  rows={3}
                  value={editForm.info}
                  onChange={(e) => setEditForm((p) => ({ ...p, info: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  placeholder="GitHub URL"
                  value={editForm.github}
                  onChange={(e) => setEditForm((p) => ({ ...p, github: e.target.value }))}
                  className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
                <input
                  placeholder="Telegram URL (https://t.me/...)"
                  value={editForm.telegram}
                  onChange={(e) => setEditForm((p) => ({ ...p, telegram: e.target.value }))}
                  className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
                <input
                  placeholder="VK URL"
                  value={editForm.vk}
                  onChange={(e) => setEditForm((p) => ({ ...p, vk: e.target.value }))}
                  className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
                <input
                  placeholder="Instagram URL"
                  value={editForm.instagram}
                  onChange={(e) => setEditForm((p) => ({ ...p, instagram: e.target.value }))}
                  className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Интересы (через запятую)</label>
                <input
                  value={editForm.interestsText}
                  onChange={(e) => setEditForm((p) => ({ ...p, interestsText: e.target.value }))}
                  placeholder="AI, Web, Design, Startup"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Навыки (через запятую)</label>
                <input
                  value={editForm.skillsText}
                  onChange={(e) => setEditForm((p) => ({ ...p, skillsText: e.target.value }))}
                  placeholder="React, Python, FastAPI, PostgreSQL"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-sm"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold"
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
