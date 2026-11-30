import React, { useEffect, useMemo, useState, useCallback } from 'react';
import Header from '../ui/Header';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { useUserSearch } from '../hooks/useUserSearch';
import { normalizeAssetUrl, relationshipsAPI, formatApiError } from '../services/api';
import { createChat, setCurrentChat } from '../store/slices/chatSlice';
import {
  FaSearch,
  FaTimes,
  FaUserPlus,
  FaUserMinus,
  FaCommentDots,
  FaCheck,
  FaBan,
  FaUnlock,
} from 'react-icons/fa';

function getDisplayName(user) {
  const name = [user?.name, user?.lastname || user?.surname].filter(Boolean).join(' ').trim();
  if (name) return name;
  return user?.username ? `@${user.username}` : `ID ${user?.user_id ?? ''}`.trim();
}

function getInitials(user) {
  const first = (user?.name || user?.username || '').trim();
  const last = (user?.lastname || user?.surname || '').trim();
  return ((first[0] || '') + (last[0] || '')).toUpperCase() || 'U';
}

function normalizeUser(user) {
  return {
    user_id: user?.user_id ?? user?.id,
    username: user?.username || '',
    name: user?.name || '',
    lastname: user?.lastname || user?.surname || '',
    avatar_url: normalizeAssetUrl(user?.avatar_url || user?.avatar_path || ''),
    university: user?.university || '',
    faculty: user?.faculty || '',
    course: user?.course || '',
  };
}

function UserAvatar({ user, isOnline }) {
  const [err, setErr] = useState(false);
  return (
    <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white font-bold flex items-center justify-center overflow-hidden shrink-0">
      {user.avatar_url && !err ? (
        <img src={user.avatar_url} alt={getDisplayName(user)} onError={() => setErr(true)} className="w-full h-full object-cover" />
      ) : (
        <span>{getInitials(user)}</span>
      )}
      {isOnline && (
        <span className="absolute bottom-0.5 right-0.5 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#101423]" />
      )}
    </div>
  );
}

export default function Friends() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const profile = useSelector((state) => state.profile.profile);
  const onlineUsers = useSelector((state) => state.chat.onlineUsers || {});
  const currentUserId = profile?.user_id || profile?.id;

  const [tab, setTab] = useState('friends'); // friends | incoming | outgoing | blocked | search
  const [friends, setFriends] = useState([]);
  const [pending, setPending] = useState({ incoming: [], outgoing: [] });
  const [blocked, setBlocked] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const {
    searchQuery,
    setSearchQuery,
    results,
    isSearching,
    error: searchError,
    totalCount,
    searchUsers,
    clearSearch,
  } = useUserSearch(currentUserId);

  const loadAll = useCallback(async () => {
    if (!currentUserId) return;
    setIsLoading(true);
    setError('');
    try {
      const [friendsRes, pendingRes, blockedRes] = await Promise.allSettled([
        relationshipsAPI.getFriends(),
        relationshipsAPI.getPendingRequests(),
        relationshipsAPI.getBlockedUsers(),
      ]);

      if (friendsRes.status === 'fulfilled') {
        const d = friendsRes.value.data;
        const arr = Array.isArray(d) ? d : d?.friends || d?.items || d?.profiles || [];
        setFriends(arr.map(normalizeUser));
      }
      if (pendingRes.status === 'fulfilled') {
        const d = pendingRes.value.data || {};
        setPending({
          incoming: (d.incoming || []).map(normalizeUser),
          outgoing: (d.outgoing || []).map(normalizeUser),
        });
      }
      if (blockedRes.status === 'fulfilled') {
        const d = blockedRes.value.data;
        const arr = Array.isArray(d) ? d : d?.blocked || d?.items || d?.users || [];
        setBlocked(arr.map(normalizeUser));
      }
    } catch (e) {
      setError(formatApiError(e, 'Не удалось загрузить друзей'));
    } finally {
      setIsLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (searchQuery) searchUsers(searchQuery);
  }, [searchQuery, searchUsers]);

  const friendIds = useMemo(() => new Set(friends.map((f) => String(f.user_id))), [friends]);

  const handleOpenChat = async (userId) => {
    try {
      const chat = await dispatch(createChat({ type: 'private', user_ids: [Number(userId)] })).unwrap();
      if (chat) {
        dispatch(setCurrentChat(chat));
        navigate('/chats');
      }
    } catch (e) {
      setError(formatApiError(e, 'Не удалось открыть чат'));
    }
  };

  const addFriend = async (user) => {
    try {
      await relationshipsAPI.sendFriendRequest(user.user_id);
      await loadAll();
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  const removeFriend = async (userId) => {
    if (!window.confirm('Удалить пользователя из друзей?')) return;
    try {
      await relationshipsAPI.removeFriend(userId);
      setFriends((prev) => prev.filter((f) => String(f.user_id) !== String(userId)));
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  const acceptRequest = async (userId) => {
    try {
      await relationshipsAPI.acceptFriendRequest(userId);
      await loadAll();
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  const rejectRequest = async (userId) => {
    try {
      await relationshipsAPI.rejectFriendRequest(userId);
      setPending((prev) => ({
        ...prev,
        incoming: prev.incoming.filter((u) => String(u.user_id) !== String(userId)),
      }));
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  const cancelRequest = async (userId) => {
    try {
      await relationshipsAPI.cancelFriendRequest(userId);
      setPending((prev) => ({
        ...prev,
        outgoing: prev.outgoing.filter((u) => String(u.user_id) !== String(userId)),
      }));
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  const unblockUser = async (userId) => {
    try {
      await relationshipsAPI.unblockUser(userId);
      setBlocked((prev) => prev.filter((u) => String(u.user_id) !== String(userId)));
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  const tabs = [
    { id: 'friends', label: `Друзья (${friends.length})` },
    { id: 'incoming', label: `Входящие (${pending.incoming.length})` },
    { id: 'outgoing', label: `Исходящие (${pending.outgoing.length})` },
    { id: 'blocked', label: `Чёрный список (${blocked.length})` },
    { id: 'search', label: 'Поиск людей' },
  ];

  return (
    <Header>
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white">Друзья и контакты</h1>
            <p className="text-sm text-gray-500">Находите единомышленников и общайтесь напрямую</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                tab === t.id
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-purple-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-sm">{error}</div>
        )}

        <div className="rounded-2xl bg-white dark:bg-[#101423] border border-gray-200 dark:border-gray-800 p-5 min-h-[55vh]">
          {tab === 'friends' && (
            isLoading ? (
              <div className="py-12 text-center text-gray-400">Загрузка...</div>
            ) : friends.length === 0 ? (
              <div className="text-center py-14">
                <p className="text-gray-500 mb-4">У вас пока нет друзей. Найдите коллег по проектам!</p>
                <button
                  onClick={() => setTab('search')}
                  className="px-5 py-2.5 rounded-xl bg-purple-600 text-white text-sm font-semibold"
                >
                  Найти людей
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {friends.map((f) => (
                  <div
                    key={f.user_id}
                    className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3"
                  >
                    <Link to={`/user_profile/${f.user_id}`} className="flex items-center gap-3 min-w-0 flex-1">
                      <UserAvatar user={f} isOnline={Boolean(onlineUsers[Number(f.user_id)])} />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-gray-900 dark:text-white truncate">{getDisplayName(f)}</div>
                        <div className="text-xs text-gray-500 truncate">{f.username ? `@${f.username}` : ''}</div>
                        <div className="text-[11px] text-gray-400 truncate">
                          {[f.university, f.faculty, f.course ? `${f.course} курс` : ''].filter(Boolean).join(' • ')}
                        </div>
                      </div>
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleOpenChat(f.user_id)}
                        className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold flex items-center gap-1.5"
                        title="Написать сообщение"
                      >
                        <FaCommentDots size={12} /> <span className="hidden sm:inline">Написать</span>
                      </button>
                      <button
                        onClick={() => removeFriend(f.user_id)}
                        className="p-2 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-colors"
                        title="Удалить из друзей"
                      >
                        <FaUserMinus size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'incoming' && (
            pending.incoming.length === 0 ? (
              <p className="text-center py-12 text-gray-500 text-sm">Входящих заявок нет</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pending.incoming.map((u) => (
                  <div
                    key={u.user_id}
                    className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3"
                  >
                    <Link to={`/user_profile/${u.user_id}`} className="flex items-center gap-3 min-w-0 flex-1">
                      <UserAvatar user={u} isOnline={Boolean(onlineUsers[Number(u.user_id)])} />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-gray-900 dark:text-white truncate">{getDisplayName(u)}</div>
                        <div className="text-xs text-gray-500 truncate">{u.username ? `@${u.username}` : ''}</div>
                      </div>
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => acceptRequest(u.user_id)}
                        className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1"
                      >
                        <FaCheck size={11} /> Принять
                      </button>
                      <button
                        onClick={() => rejectRequest(u.user_id)}
                        className="p-2 rounded-xl bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-red-500 hover:text-white"
                        title="Отклонить"
                      >
                        <FaTimes size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'outgoing' && (
            pending.outgoing.length === 0 ? (
              <p className="text-center py-12 text-gray-500 text-sm">Исходящих заявок нет</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pending.outgoing.map((u) => (
                  <div
                    key={u.user_id}
                    className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3"
                  >
                    <Link to={`/user_profile/${u.user_id}`} className="flex items-center gap-3 min-w-0 flex-1">
                      <UserAvatar user={u} />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-gray-900 dark:text-white truncate">{getDisplayName(u)}</div>
                        <div className="text-xs text-gray-500 truncate">{u.username ? `@${u.username}` : ''}</div>
                      </div>
                    </Link>
                    <button
                      onClick={() => cancelRequest(u.user_id)}
                      className="px-3 py-2 rounded-xl bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-red-500 hover:text-white text-xs font-semibold"
                    >
                      Отменить
                    </button>
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'blocked' && (
            blocked.length === 0 ? (
              <p className="text-center py-12 text-gray-500 text-sm flex flex-col items-center gap-2">
                <FaBan className="text-2xl opacity-40" /> Заблокированных пользователей нет
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {blocked.map((u) => (
                  <div
                    key={u.user_id}
                    className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar user={u} />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-gray-900 dark:text-white truncate">{getDisplayName(u)}</div>
                        <div className="text-xs text-gray-500 truncate">{u.username ? `@${u.username}` : ''}</div>
                      </div>
                    </div>
                    <button
                      onClick={() => unblockUser(u.user_id)}
                      className="px-3 py-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <FaUnlock size={11} /> Разблокировать
                    </button>
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'search' && (
            <div className="space-y-4">
              <div className="relative">
                <FaSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Введите имя, фамилию, никнейм или ВУЗ..."
                  className="w-full pl-11 pr-10 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white outline-none focus:border-purple-500"
                />
                {searchQuery && (
                  <button
                    onClick={clearSearch}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <FaTimes />
                  </button>
                )}
              </div>

              {isSearching ? (
                <div className="py-8 text-center text-gray-400 text-sm">Поиск...</div>
              ) : searchError ? (
                <div className="py-4 text-center text-red-500 text-sm">{searchError}</div>
              ) : searchQuery && results.length === 0 ? (
                <div className="py-10 text-center text-gray-500 text-sm">Ничего не найдено</div>
              ) : (
                <div className="space-y-2.5">
                  {searchQuery && <div className="text-xs text-gray-500">Найдено: {totalCount}</div>}
                  {results.map((raw) => {
                    const u = normalizeUser(raw);
                    const isFriend = friendIds.has(String(u.user_id));
                    const hasOutgoing = pending.outgoing.some((r) => String(r.user_id) === String(u.user_id));
                    const hasIncoming = pending.incoming.some((r) => String(r.user_id) === String(u.user_id));
                    return (
                      <div
                        key={u.user_id}
                        className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3"
                      >
                        <Link to={`/user_profile/${u.user_id}`} className="flex items-center gap-3 min-w-0 flex-1">
                          <UserAvatar user={u} isOnline={Boolean(onlineUsers[Number(u.user_id)])} />
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-gray-900 dark:text-white truncate">
                              {getDisplayName(u)}
                            </div>
                            <div className="text-xs text-gray-500 truncate">{u.username ? `@${u.username}` : ''}</div>
                            <div className="text-[11px] text-gray-400 truncate">
                              {[u.university, u.faculty, u.course ? `${u.course} курс` : ''].filter(Boolean).join(' • ')}
                            </div>
                          </div>
                        </Link>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleOpenChat(u.user_id)}
                            className="p-2 rounded-xl bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-purple-600 hover:text-white"
                            title="Написать"
                          >
                            <FaCommentDots size={13} />
                          </button>
                          {isFriend ? (
                            <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                              В друзьях
                            </span>
                          ) : hasIncoming ? (
                            <button
                              onClick={() => acceptRequest(u.user_id)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                            >
                              Принять
                            </button>
                          ) : hasOutgoing ? (
                            <button
                              onClick={() => cancelRequest(u.user_id)}
                              className="px-3 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-700 text-xs font-semibold"
                            >
                              Отменить
                            </button>
                          ) : (
                            <button
                              onClick={() => addFriend(u)}
                              className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold flex items-center gap-1"
                            >
                              <FaUserPlus size={12} /> В друзья
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Header>
  );
}
