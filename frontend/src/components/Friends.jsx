import React, { useEffect, useMemo, useState, useCallback } from 'react';
import Header from '../ui/Header';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { useUserSearch } from '../hooks/useUserSearch';
import { normalizeAssetUrl, relationshipsAPI, formatApiError } from '../services/api';
import { createChat, setCurrentChat } from '../store/slices/chatSlice';
import {
  FiSearch,
  FiX,
  FiUserPlus,
  FiUserMinus,
  FiMessageSquare,
  FiCheck,
  FiSlash,
  FiUnlock,
  FiUserCheck,
  FiUsers,
} from 'react-icons/fi';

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
    <div className="relative w-11 h-11 rounded-lg bg-zinc-900 dark:bg-violet-600/20 border border-zinc-200 dark:border-violet-500/25 text-white dark:text-violet-300 font-semibold text-sm flex items-center justify-center overflow-hidden shrink-0">
      {user.avatar_url && !err ? (
        <img
          src={user.avatar_url}
          alt={getDisplayName(user)}
          onError={() => setErr(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{getInitials(user)}</span>
      )}
      {isOnline && (
        <span
          className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#18181b]"
          title="В сети"
        />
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
  const [isLoading, setIsLoading] = useState(true);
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

  const isUserOnline = (userId) => onlineUsers[String(userId)] === 'online';

  const loadAll = useCallback(async () => {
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
      setError(formatApiError(e, 'Не удалось загрузить список контактов'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (searchQuery) searchUsers(searchQuery);
  }, [searchQuery, searchUsers]);

  const friendIds = useMemo(() => new Set(friends.map((f) => String(f.user_id))), [friends]);
  const incomingIds = useMemo(() => new Set(pending.incoming.map((u) => String(u.user_id))), [pending.incoming]);
  const outgoingIds = useMemo(() => new Set(pending.outgoing.map((u) => String(u.user_id))), [pending.outgoing]);
  const blockedIds = useMemo(() => new Set(blocked.map((u) => String(u.user_id))), [blocked]);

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
    { id: 'friends', label: 'Друзья', count: friends.length },
    { id: 'incoming', label: 'Входящие', count: pending.incoming.length },
    { id: 'outgoing', label: 'Исходящие', count: pending.outgoing.length },
    { id: 'blocked', label: 'Чёрный список', count: blocked.length },
    { id: 'search', label: 'Поиск людей', count: null },
  ];

  return (
    <Header>
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
              Сеть исследователей
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 mt-0.5">
              Друзья и контакты
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
              Находите коллег по факультету и проектам, управляйте заявками и переписывайтесь напрямую
            </p>
          </div>
          <button
            onClick={() => setTab('search')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium transition-colors self-start sm:self-auto"
          >
            <FiSearch size={15} /> Найти людей
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                tab === t.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-violet-500/60'
              }`}
            >
              <span>{t.label}</span>
              {t.count !== null && (
                <span
                  className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-md ${
                    tab === t.id
                      ? 'bg-white/20 text-white'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-sm">
            {error}
          </div>
        )}

        <div className="rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 min-h-[55vh]">
          {tab === 'friends' &&
            (isLoading ? (
              <div className="py-12 text-center text-zinc-400 text-sm">Загрузка списка друзей...</div>
            ) : friends.length === 0 ? (
              <div className="text-center py-14">
                <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 text-zinc-400 flex items-center justify-center mx-auto mb-3">
                  <FiUsers size={22} />
                </div>
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">Список друзей пока пуст</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
                  Найдите коллег по университету, кафедре или общим интересам.
                </p>
                <button
                  onClick={() => setTab('search')}
                  className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium transition-colors"
                >
                  Перейти к поиску
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {friends.map((f) => (
                  <div
                    key={f.user_id}
                    className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 hover:border-violet-500/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <Link to={`/user_profile/${f.user_id}`} className="flex items-center gap-3 min-w-0 flex-1">
                      <UserAvatar user={f} isOnline={isUserOnline(f.user_id)} />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                          {getDisplayName(f)}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate font-mono">
                          {f.username ? `@${f.username}` : ''}
                        </div>
                        {(f.university || f.faculty || f.course) && (
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {[f.university, f.faculty, f.course ? `${f.course} курс` : ''].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </div>
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        onClick={() => handleOpenChat(f.user_id)}
                        className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                        title="Написать сообщение"
                      >
                        <FiMessageSquare size={13} /> <span>Написать</span>
                      </button>
                      <button
                        onClick={() => removeFriend(f.user_id)}
                        className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#111114] text-zinc-500 hover:text-red-500 hover:border-red-500/40 transition-colors"
                        title="Удалить из друзей"
                      >
                        <FiUserMinus size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'incoming' &&
            (pending.incoming.length === 0 ? (
              <p className="text-center py-12 text-zinc-500 dark:text-zinc-400 text-sm">Входящих заявок нет</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pending.incoming.map((u) => (
                  <div
                    key={u.user_id}
                    className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <Link to={`/user_profile/${u.user_id}`} className="flex items-center gap-3 min-w-0 flex-1">
                      <UserAvatar user={u} isOnline={isUserOnline(u.user_id)} />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                          {getDisplayName(u)}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate font-mono">
                          {u.username ? `@${u.username}` : ''}
                        </div>
                      </div>
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        onClick={() => acceptRequest(u.user_id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1 transition-colors"
                      >
                        <FiCheck size={13} /> Принять
                      </button>
                      <button
                        onClick={() => rejectRequest(u.user_id)}
                        className="p-2 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-red-500 hover:text-white transition-colors"
                        title="Отклонить"
                      >
                        <FiX size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'outgoing' &&
            (pending.outgoing.length === 0 ? (
              <p className="text-center py-12 text-zinc-500 dark:text-zinc-400 text-sm">Исходящих заявок нет</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pending.outgoing.map((u) => (
                  <div
                    key={u.user_id}
                    className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3"
                  >
                    <Link to={`/user_profile/${u.user_id}`} className="flex items-center gap-3 min-w-0 flex-1">
                      <UserAvatar user={u} isOnline={isUserOnline(u.user_id)} />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                          {getDisplayName(u)}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate font-mono">
                          {u.username ? `@${u.username}` : ''}
                        </div>
                      </div>
                    </Link>
                    <button
                      onClick={() => cancelRequest(u.user_id)}
                      className="px-3 py-1.5 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-red-500 hover:text-white text-xs font-medium transition-colors shrink-0"
                    >
                      Отменить
                    </button>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'blocked' &&
            (blocked.length === 0 ? (
              <p className="text-center py-12 text-zinc-500 dark:text-zinc-400 text-sm flex flex-col items-center gap-2">
                <FiSlash className="text-2xl opacity-40" /> Заблокированных пользователей нет
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {blocked.map((u) => (
                  <div
                    key={u.user_id}
                    className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar user={u} />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                          {getDisplayName(u)}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate font-mono">
                          {u.username ? `@${u.username}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => unblockUser(u.user_id)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      <FiUnlock size={12} /> Разблокировать
                    </button>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'search' && (
            <div className="space-y-4">
              <div className="relative">
                <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Введите имя, фамилию, никнейм или университет..."
                  className="w-full pl-10 pr-10 py-2.5 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none focus:border-violet-500"
                />
                {searchQuery && (
                  <button
                    onClick={clearSearch}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  >
                    <FiX size={16} />
                  </button>
                )}
              </div>

              {isSearching ? (
                <div className="py-8 text-center text-zinc-400 text-sm">Поиск...</div>
              ) : searchError ? (
                <div className="py-4 text-center text-red-500 text-sm">{searchError}</div>
              ) : searchQuery && results.length === 0 ? (
                <div className="py-10 text-center text-zinc-500 dark:text-zinc-400 text-sm">Ничего не найдено</div>
              ) : (
                <div className="space-y-2.5">
                  {searchQuery && (
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Найдено: {totalCount}
                    </div>
                  )}
                  {results.map((raw) => {
                    const u = normalizeUser(raw);
                    const uid = String(u.user_id);
                    const isFriend = friendIds.has(uid);
                    const hasIncoming = incomingIds.has(uid);
                    const hasOutgoing = outgoingIds.has(uid);
                    const isBlocked = blockedIds.has(uid);
                    return (
                      <div
                        key={u.user_id}
                        className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <Link to={`/user_profile/${u.user_id}`} className="flex items-center gap-3 min-w-0 flex-1">
                          <UserAvatar user={u} isOnline={isUserOnline(u.user_id)} />
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                              {getDisplayName(u)}
                            </div>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate font-mono">
                              {u.username ? `@${u.username}` : ''}
                            </div>
                            {(u.university || u.faculty || u.course) && (
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                {[u.university, u.faculty, u.course ? `${u.course} курс` : ''].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </div>
                        </Link>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            onClick={() => handleOpenChat(u.user_id)}
                            className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#111114] text-zinc-600 dark:text-zinc-300 hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                            title="Написать"
                          >
                            <FiMessageSquare size={14} />
                          </button>
                          {isFriend ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-medium">
                              <FiUserCheck size={13} /> В друзьях
                            </span>
                          ) : isBlocked ? (
                            <button
                              onClick={() => unblockUser(u.user_id)}
                              className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-medium"
                            >
                              Заблокирован
                            </button>
                          ) : hasIncoming ? (
                            <button
                              onClick={() => acceptRequest(u.user_id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                            >
                              Принять заявку
                            </button>
                          ) : hasOutgoing ? (
                            <button
                              onClick={() => cancelRequest(u.user_id)}
                              className="px-3 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium"
                            >
                              Заявка отправлена
                            </button>
                          ) : (
                            <button
                              onClick={() => addFriend(u)}
                              className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                            >
                              <FiUserPlus size={13} /> Добавить в друзья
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
