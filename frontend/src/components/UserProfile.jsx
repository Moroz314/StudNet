import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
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
  FiCode,
  FiUserPlus,
  FiUserCheck,
  FiUserX,
  FiMessageSquare,
  FiSlash,
  FiGlobe,
  FiArrowRight,
  FiLayers,
} from 'react-icons/fi';
import Header from '../ui/Header';
import { fetchViewedProfile, clearViewedProfile } from '../store/slices/viewedProfile';
import { createChat, setCurrentChat } from '../store/slices/chatSlice';
import { profileAPI, relationshipsAPI, normalizeAssetUrl, formatApiError } from '../services/api';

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

export default function UserProfile() {
  const { userId: urlUserId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const userId =
    urlUserId ||
    location.state?.userId ||
    (typeof location.state === 'number' || typeof location.state === 'string' ? location.state : null);

  const { profile: myProfile } = useSelector((state) => state.profile);
  const myUserId = myProfile?.user_id || myProfile?.id;
  const onlineUsers = useSelector((state) => state.chat.onlineUsers || {});
  const { profile, isLoading, error } = useSelector((state) => state.viewedProfile);

  const [avatarError, setAvatarError] = useState(false);
  const [userProjects, setUserProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [relStatus, setRelStatus] = useState(null);
  const [relLoading, setRelLoading] = useState(false);
  const [relMessage, setRelMessage] = useState('');

  const isOwnProfile = userId && myUserId && String(userId) === String(myUserId);
  const isOnline = Boolean(userId && onlineUsers[String(userId)] === 'online');

  const loadRelationship = useCallback(async () => {
    if (!userId || isOwnProfile) return;
    try {
      const { data } = await relationshipsAPI.getRelationshipStatus(userId);
      setRelStatus(data);
    } catch {
      setRelStatus(null);
    }
  }, [userId, isOwnProfile]);

  useEffect(() => {
    setAvatarError(false);
    setRelMessage('');
    if (!userId) return;

    dispatch(fetchViewedProfile(userId));
    loadRelationship();

    setProjectsLoading(true);
    profileAPI
      .getUserProjects(userId, 0, 50)
      .then(({ data }) => setUserProjects(Array.isArray(data?.items) ? data.items : []))
      .catch(() => setUserProjects([]))
      .finally(() => setProjectsLoading(false));

    return () => {
      dispatch(clearViewedProfile());
    };
  }, [userId, dispatch, loadRelationship]);

  const handleStartChat = async () => {
    if (!userId) return;
    try {
      const chat = await dispatch(
        createChat({
          type: 'private',
          user_ids: [Number(userId)],
        })
      ).unwrap();
      if (chat) {
        dispatch(setCurrentChat(chat));
        navigate('/chats');
      }
    } catch (err) {
      setRelMessage(formatApiError(err, 'Не удалось открыть чат'));
    }
  };

  const handleRelAction = async (action) => {
    if (!userId || relLoading) return;
    setRelLoading(true);
    setRelMessage('');
    try {
      if (action === 'add') await relationshipsAPI.sendFriendRequest(Number(userId));
      else if (action === 'accept') await relationshipsAPI.acceptFriendRequest(Number(userId));
      else if (action === 'cancel') await relationshipsAPI.cancelFriendRequest(Number(userId));
      else if (action === 'remove') await relationshipsAPI.removeFriend(Number(userId));
      else if (action === 'block') await relationshipsAPI.blockUser(Number(userId));
      else if (action === 'unblock') await relationshipsAPI.unblockUser(Number(userId));
      await loadRelationship();
    } catch (err) {
      setRelMessage(formatApiError(err));
    } finally {
      setRelLoading(false);
    }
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

  if (error || !profile) {
    return (
      <Header>
        <div className="max-w-md mx-auto mt-14 p-8 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-center">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-2">Профиль не найден</h2>
          <p className="text-sm text-red-500 mb-6">{error ? formatApiError(error) : 'Пользователь не существует'}</p>
          <button
            onClick={() => navigate(-1)}
            className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium"
          >
            Вернуться назад
          </button>
        </div>
      </Header>
    );
  }

  const fullName = [profile.name, profile.lastname].filter(Boolean).join(' ') || profile.username || 'Пользователь';
  const initials = fullName.slice(0, 2).toUpperCase();
  const avatar = normalizeAssetUrl(profile.avatar_url || profile.avatar_path || '');
  const socials = parseSocialLinks(profile.links);

  const statusType = relStatus?.status || 'none';
  const isFriend = statusType === 'friend' || statusType === 'accepted';
  const isIncoming = statusType === 'pending' && String(relStatus?.action_user_id) === String(userId);
  const isOutgoing = statusType === 'pending' && !isIncoming;

  return (
    <Header>
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Main Profile Card */}
        <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-7">
          <div className="flex flex-col lg:flex-row items-start justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 flex-1 min-w-0">
              <div className="relative shrink-0">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-zinc-900 dark:bg-violet-600/20 border border-zinc-200 dark:border-violet-500/30 text-white dark:text-violet-300 text-2xl font-bold flex items-center justify-center overflow-hidden">
                  {avatar && !avatarError ? (
                    <img
                      src={avatar}
                      alt={fullName}
                      onError={() => setAvatarError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>
                {isOnline && (
                  <span
                    className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#111114]"
                    title="В сети"
                  />
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">{fullName}</h1>
                  {profile.username && (
                    <span className="px-2.5 py-0.5 rounded-md bg-violet-500/10 border border-violet-500/20 text-violet-700 dark:text-violet-300 text-xs font-mono">
                      @{profile.username}
                    </span>
                  )}
                  {isOnline && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" /> в сети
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

                {profile.info && (
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-2xl">{profile.info}</p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  {socials.github && (
                    <a
                      href={socials.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-violet-500"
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
                    >
                      <FiGlobe size={16} />
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Social Actions */}
            {!isOwnProfile && (
              <div className="flex flex-col gap-2 w-full lg:w-56 shrink-0">
                <button
                  onClick={handleStartChat}
                  className="w-full px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                >
                  <FiMessageSquare size={15} /> Написать сообщение
                </button>

                {isFriend ? (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('remove')}
                    className="w-full px-4 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 hover:bg-red-500/10 hover:border-red-500/30 text-emerald-700 dark:text-emerald-400 hover:text-red-500 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                  >
                    <FiUserCheck size={15} /> В друзьях (удалить)
                  </button>
                ) : isIncoming ? (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('accept')}
                    className="w-full px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium flex items-center justify-center gap-2"
                  >
                    <FiUserCheck size={15} /> Принять заявку
                  </button>
                ) : isOutgoing ? (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('cancel')}
                    className="w-full px-4 py-2 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 hover:border-red-500/40 text-zinc-700 dark:text-zinc-200 text-sm font-medium flex items-center justify-center gap-2"
                  >
                    <FiUserX size={15} /> Отменить заявку
                  </button>
                ) : statusType === 'blocked' ? (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('unblock')}
                    className="w-full px-4 py-2 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 text-sm font-medium flex items-center justify-center gap-2"
                  >
                    Разблокировать
                  </button>
                ) : (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('add')}
                    className="w-full px-4 py-2 rounded-lg bg-zinc-100 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 hover:border-violet-500 text-zinc-800 dark:text-zinc-100 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                  >
                    <FiUserPlus size={15} /> Добавить в друзья
                  </button>
                )}

                {statusType !== 'blocked' && (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('block')}
                    className="w-full px-4 py-2 rounded-lg text-xs font-medium text-zinc-500 hover:text-red-500 hover:bg-red-500/10 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <FiSlash size={12} /> Заблокировать
                  </button>
                )}

                {relMessage && <p className="text-xs text-red-500 text-center">{relMessage}</p>}
              </div>
            )}
          </div>
        </div>

        {/* Interests & Skills */}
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

        {/* Projects */}
        <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-5">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-4 tabular-nums">
            Проекты ({userProjects.length})
          </h2>
          {projectsLoading ? (
            <p className="text-sm text-zinc-400 text-center py-6">Загрузка проектов...</p>
          ) : userProjects.length === 0 ? (
            <p className="text-sm text-zinc-500 text-center py-6">Проекты пока не добавлены</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {userProjects.map((project) => {
                const clickable = Boolean(project.is_published_in_feed && project.project_id);
                return (
                  <div
                    key={project.project_id}
                    onClick={() => clickable && navigate(`/feed/projects/${project.project_id}`)}
                    className={`p-4 rounded-xl bg-zinc-50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 transition-colors ${
                      clickable ? 'hover:border-violet-500/60 cursor-pointer' : 'opacity-80'
                    }`}
                  >
                    <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 mb-1 truncate">
                      {project.name}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mb-3">
                      {project.description || 'Описание отсутствует'}
                    </p>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-violet-400">
                      {clickable ? (
                        <>
                          Открыть в ленте <FiArrowRight size={12} />
                        </>
                      ) : (
                        'Приватный проект'
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Header>
  );
}
