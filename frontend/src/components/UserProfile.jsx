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
  FaCode,
  FaGraduationCap,
  FaUserPlus,
  FaUserCheck,
  FaUserTimes,
  FaCommentDots,
  FaBan,
  FaGlobe,
} from 'react-icons/fa';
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

  const userId = urlUserId || location.state?.userId || (typeof location.state === 'number' || typeof location.state === 'string' ? location.state : null);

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
  const isOnline = Boolean(userId && onlineUsers[Number(userId)]);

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
          <div className="w-10 h-10 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-gray-500">Загрузка профиля...</p>
        </div>
      </Header>
    );
  }

  if (error || !profile) {
    return (
      <Header>
        <div className="max-w-md mx-auto mt-14 p-8 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-center">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Профиль не найден</h2>
          <p className="text-sm text-red-500 mb-6">{error ? formatApiError(error) : 'Пользователь не существует'}</p>
          <button
            onClick={() => navigate(-1)}
            className="px-5 py-2.5 rounded-xl bg-purple-600 text-white text-sm font-semibold"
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
  const isIncoming = statusType === 'pending' && String(relStatus?.action_user_id) === String(userId);
  const isOutgoing = statusType === 'pending' && !isIncoming;

  return (
    <Header>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Main Profile Card */}
        <div className="rounded-3xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col lg:flex-row items-start justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 flex-1 min-w-0">
              <div className="relative shrink-0">
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white text-3xl font-bold flex items-center justify-center overflow-hidden ring-4 ring-purple-500/20 shadow-lg">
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
                    className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-emerald-500 ring-4 ring-white dark:ring-[#101423]"
                    title="В сети"
                  />
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white">{fullName}</h1>
                  {profile.username && (
                    <span className="px-3 py-1 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300 text-xs font-semibold">
                      @{profile.username}
                    </span>
                  )}
                  {isOnline && (
                    <span className="text-xs font-semibold text-emerald-500">● в сети</span>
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

                {profile.info && (
                  <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed max-w-2xl">{profile.info}</p>
                )}

                <div className="flex items-center gap-3 pt-1">
                  {socials.github && (
                    <a href={socials.github} target="_blank" rel="noopener noreferrer" className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:text-purple-500">
                      <FaGithub size={18} />
                    </a>
                  )}
                  {socials.telegram && (
                    <a href={socials.telegram} target="_blank" rel="noopener noreferrer" className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-sky-500">
                      <FaTelegram size={18} />
                    </a>
                  )}
                  {socials.vk && (
                    <a href={socials.vk} target="_blank" rel="noopener noreferrer" className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-blue-500">
                      <FaVk size={18} />
                    </a>
                  )}
                  {socials.instagram && (
                    <a href={socials.instagram} target="_blank" rel="noopener noreferrer" className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-pink-500">
                      <FaInstagram size={18} />
                    </a>
                  )}
                  {socials.other.map((u, i) => (
                    <a key={i} href={u} target="_blank" rel="noopener noreferrer" className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-purple-500">
                      <FaGlobe size={16} />
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Social Actions */}
            {!isOwnProfile && (
              <div className="flex flex-col gap-2.5 w-full lg:w-56 shrink-0">
                <button
                  onClick={handleStartChat}
                  className="w-full px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <FaCommentDots size={15} /> Написать сообщение
                </button>

                {statusType === 'accepted' ? (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('remove')}
                    className="w-full px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-red-500/15 text-emerald-600 dark:text-emerald-400 hover:text-red-500 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <FaUserCheck size={14} /> В друзьях (удалить)
                  </button>
                ) : isIncoming ? (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('accept')}
                    className="w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    <FaUserCheck size={14} /> Принять заявку
                  </button>
                ) : isOutgoing ? (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('cancel')}
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    <FaUserTimes size={14} /> Отменить заявку
                  </button>
                ) : statusType === 'blocked' ? (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('unblock')}
                    className="w-full px-4 py-2.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    Разблокировать
                  </button>
                ) : (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('add')}
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-purple-600 hover:text-white text-gray-800 dark:text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <FaUserPlus size={14} /> Добавить в друзья
                  </button>
                )}

                {statusType !== 'blocked' && (
                  <button
                    disabled={relLoading}
                    onClick={() => handleRelAction('block')}
                    className="w-full px-4 py-2 rounded-xl text-xs font-medium text-gray-500 hover:text-red-500 hover:bg-red-500/10 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <FaBan size={11} /> Заблокировать
                  </button>
                )}

                {relMessage && <p className="text-xs text-red-500 text-center">{relMessage}</p>}
              </div>
            )}
          </div>
        </div>

        {/* Interests & Skills */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-6">
            <h2 className="text-base font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
              <FaCode className="text-purple-500" /> Интересы
            </h2>
            <div className="flex flex-wrap gap-2">
              {(profile.interests || []).length > 0 ? (
                profile.interests.map((item, idx) => (
                  <span key={idx} className="px-3 py-1 rounded-full bg-purple-500/12 text-purple-600 dark:text-purple-300 text-xs font-semibold">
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
              <FaCode className="text-blue-500" /> Навыки
            </h2>
            <div className="flex flex-wrap gap-2">
              {(profile.skills || []).length > 0 ? (
                profile.skills.map((item, idx) => (
                  <span key={idx} className="px-3 py-1 rounded-full bg-blue-500/12 text-blue-600 dark:text-blue-300 text-xs font-semibold">
                    {item}
                  </span>
                ))
              ) : (
                <span className="text-xs text-gray-500">Не указаны</span>
              )}
            </div>
          </div>
        </div>

        {/* Projects */}
        <div className="rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-6">
          <h2 className="text-base font-bold text-gray-900 dark:text-white mb-5">Проекты ({userProjects.length})</h2>
          {projectsLoading ? (
            <p className="text-sm text-gray-400 text-center py-6">Загрузка проектов...</p>
          ) : userProjects.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-6">Проекты пока не добавлены</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {userProjects.map((project) => {
                const clickable = Boolean(project.is_published_in_feed && project.project_id);
                return (
                  <div
                    key={project.project_id}
                    onClick={() => clickable && navigate(`/feed/projects/${project.project_id}`)}
                    className={`p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 transition-all ${
                      clickable ? 'hover:border-purple-500/60 cursor-pointer' : 'opacity-80'
                    }`}
                  >
                    <h3 className="font-bold text-sm text-gray-900 dark:text-white mb-1 truncate">{project.name}</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mb-3">
                      {project.description || 'Описание отсутствует'}
                    </p>
                    <span className="text-xs font-semibold text-purple-600 dark:text-purple-400">
                      {clickable ? 'Открыть в ленте →' : 'Приватный проект'}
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
