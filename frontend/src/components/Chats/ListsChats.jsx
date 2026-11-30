import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  FiSearch,
  FiPlus,
  FiUsers,
  FiHash,
  FiMessageCircle,
  FiRefreshCw,
  FiX,
} from 'react-icons/fi';
import { IoCheckmarkOutline, IoCheckmarkDoneOutline } from 'react-icons/io5';
import { useChat } from '../../hooks/useChat';
import { channelAPI, normalizeAssetUrl } from '../../services/api';

const FILTER_TABS = [
  { id: 'all', label: 'Все' },
  { id: 'private', label: 'Личные' },
  { id: 'group', label: 'Группы' },
  { id: 'channel', label: 'Каналы' },
  { id: 'unread', label: 'Новые' },
];

function formatChatTime(ts) {
  if (!ts) return '';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear()
  ) {
    return 'Вчера';
  }
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

export default function ListsChats({ onChatSelect }) {
  const {
    chats,
    currentChat,
    typingUsers,
    onlineUsers,
    selectChat,
    loadChats,
    isLoading,
    error,
    isWebSocketConnected,
    getCurrentUserId,
  } = useChat();

  const [channels, setChannels] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('all');

  const currentUserId = getCurrentUserId();

  useEffect(() => {
    let active = true;
    const loadChannels = async () => {
      try {
        const [subRes, adminRes] = await Promise.allSettled([
          channelAPI.getMyChannels(100, 0),
          channelAPI.getMyAdminChannels(100, 0),
        ]);
        if (!active) return;

        const subList =
          subRes.status === 'fulfilled' && Array.isArray(subRes.value?.data) ? subRes.value.data : [];
        const adminList =
          adminRes.status === 'fulfilled' && Array.isArray(adminRes.value?.data) ? adminRes.value.data : [];

        const mergedMap = new Map();
        [...subList, ...adminList].forEach((ch) => {
          if (ch?.id) {
            mergedMap.set(String(ch.id), { ...ch, type: 'channel' });
          }
        });
        setChannels(Array.from(mergedMap.values()));
      } catch {
        // ignore
      }
    };
    loadChannels();
    return () => {
      active = false;
    };
  }, []);

  const allItems = useMemo(() => {
    const byId = new Map();
    (chats || []).forEach((c) => {
      if (c?.id) byId.set(String(c.id), c);
    });
    (channels || []).forEach((ch) => {
      const key = String(ch.id);
      if (byId.has(key)) {
        byId.set(key, { ...byId.get(key), ...ch, type: 'channel' });
      } else {
        byId.set(key, { ...ch, type: 'channel', unread_count: 0 });
      }
    });
    const list = Array.from(byId.values());
    list.sort((a, b) => {
      const tA = new Date(a.last_message_time || a.updated_at || a.created_at || 0).getTime();
      const tB = new Date(b.last_message_time || b.updated_at || b.created_at || 0).getTime();
      return tB - tA;
    });
    return list;
  }, [chats, channels]);

  const unreadTotal = useMemo(
    () => allItems.reduce((sum, c) => sum + (c.type !== 'channel' ? Number(c.unread_count || 0) : 0), 0),
    [allItems]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (activeTab === 'private' && item.type !== 'private') return false;
      if (activeTab === 'group' && item.type !== 'group') return false;
      if (activeTab === 'channel' && item.type !== 'channel') return false;
      if (activeTab === 'unread' && !(item.unread_count > 0 && item.type !== 'channel')) return false;

      if (!q) return true;
      const name = (item.name || item.displayName || '').toLowerCase();
      const lastMsg = (item.last_message || '').toLowerCase();
      return name.includes(q) || lastMsg.includes(q);
    });
  }, [allItems, activeTab, searchQuery]);

  const handleClickChat = (chat) => {
    selectChat(chat);
    onChatSelect?.(chat);
  };

  const isChatOnline = (chat) => {
    if (chat.type !== 'private') return false;
    if (chat.other_user_id != null && onlineUsers[String(chat.other_user_id)]) {
      return onlineUsers[String(chat.other_user_id)] === 'online';
    }
    return Boolean(chat.is_online);
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#111114] text-zinc-900 dark:text-zinc-100">
      {/* Шапка списка чатов */}
      <div className="px-4 pt-3.5 pb-3 border-b border-zinc-200 dark:border-zinc-800 space-y-3 flex-shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-bold tracking-tight">Чаты</h1>
            <span
              title={isWebSocketConnected ? 'Соединение активно' : 'Переподключение...'}
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                isWebSocketConnected
                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                  : 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isWebSocketConnected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {isWebSocketConnected ? 'Онлайн' : 'Сеть...'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => loadChats()}
              title="Обновить список"
              className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-[#18181b] transition-colors"
            >
              <FiRefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <Link
              to="/add_chat"
              title="Новый чат или группа"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium transition-colors"
            >
              <FiPlus className="w-3.5 h-3.5" />
              Новый
            </Link>
          </div>
        </div>

        {/* Поиск по чатам */}
        <div className="relative">
          <FiSearch className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск чатов и сообщений..."
            className="w-full pl-9 pr-8 py-2 text-sm rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 focus:border-violet-500 focus:outline-none transition-colors placeholder:text-zinc-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <FiX className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Фильтр-табы */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
          {FILTER_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1 ${
                  isActive
                    ? 'bg-violet-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-[#18181b]'
                }`}
              >
                {tab.label}
                {tab.id === 'unread' && unreadTotal > 0 && (
                  <span
                    className={`px-1.5 text-[10px] font-mono rounded ${
                      isActive ? 'bg-white/25 text-white' : 'bg-violet-600 text-white'
                    }`}
                  >
                    {unreadTotal > 99 ? '99+' : unreadTotal}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Список диалогов */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
        {error && (
          <div className="m-3 p-3 rounded-lg bg-red-500/10 border border-red-500/25 text-sm text-red-600 dark:text-red-400 flex items-center justify-between gap-2">
            <span className="truncate">{typeof error === 'string' ? error : 'Ошибка загрузки чатов'}</span>
            <button
              type="button"
              onClick={() => loadChats()}
              className="px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-medium flex-shrink-0 hover:bg-red-700"
            >
              Повтор
            </button>
          </div>
        )}

        {isLoading && allItems.length === 0 ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="flex items-center gap-3 animate-pulse">
                <div className="w-11 h-11 rounded-lg bg-zinc-200 dark:bg-zinc-800 flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-zinc-200 dark:bg-zinc-800 rounded w-1/2" />
                  <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded w-4/5" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center px-6 py-16 text-zinc-500 dark:text-zinc-400">
            <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-[#18181b] text-zinc-400 flex items-center justify-center mb-3">
              <FiMessageCircle className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">
              {searchQuery ? 'Ничего не найдено' : 'Чатов пока нет'}
            </p>
            <p className="text-xs text-zinc-500 mb-4">
              {searchQuery ? 'Попробуйте изменить запрос' : 'Начните общение с участниками StudNet'}
            </p>
            {!searchQuery && (
              <Link
                to="/add_chat"
                className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium transition-colors"
              >
                Создать первый чат
              </Link>
            )}
          </div>
        ) : (
          filteredItems.map((chat) => {
            const isSelected = currentChat && String(currentChat.id) === String(chat.id);
            const online = isChatOnline(chat);
            const chatTyping = typingUsers[String(chat.id)] || [];
            const avatar = normalizeAssetUrl(chat.avatar_url);
            const title = chat.name || chat.displayName || 'Чат';
            const initials = title
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0])
              .join('')
              .toUpperCase();
            const isOwnLast =
              currentUserId != null &&
              chat.last_message_sender_id != null &&
              String(chat.last_message_sender_id) === String(currentUserId);
            const unread = chat.type !== 'channel' ? Number(chat.unread_count || 0) : 0;

            return (
              <button
                key={chat.id}
                type="button"
                onClick={() => handleClickChat(chat)}
                className={`w-full flex items-center gap-3 px-3.5 py-3 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-violet-500/10 dark:bg-violet-500/15 border-l-2 border-l-violet-600'
                    : 'hover:bg-zinc-50 dark:hover:bg-[#18181b] border-l-2 border-l-transparent'
                }`}
              >
                {/* Аватар + статус онлайн */}
                <div className="relative flex-shrink-0">
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={title}
                      className="w-11 h-11 rounded-lg object-cover border border-zinc-200 dark:border-zinc-800"
                    />
                  ) : (
                    <div
                      className={`w-11 h-11 rounded-lg flex items-center justify-center font-semibold text-sm border ${
                        chat.type === 'channel'
                          ? 'bg-zinc-100 dark:bg-[#18181b] border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                          : chat.type === 'group'
                          ? 'bg-violet-500/10 border-violet-500/25 text-violet-700 dark:text-violet-300'
                          : 'bg-zinc-900 dark:bg-violet-600/20 border-zinc-800 dark:border-violet-500/30 text-white dark:text-violet-300'
                      }`}
                    >
                      {chat.type === 'channel' ? (
                        <FiHash className="w-4 h-4" />
                      ) : chat.type === 'group' ? (
                        <FiUsers className="w-4 h-4" />
                      ) : (
                        initials || 'Ч'
                      )}
                    </div>
                  )}
                  {online && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#111114]" />
                  )}
                </div>

                {/* Контент строки */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {chat.type === 'channel' && (
                        <FiHash className="w-3.5 h-3.5 text-zinc-400 flex-shrink-0" />
                      )}
                      {chat.type === 'group' && (
                        <FiUsers className="w-3.5 h-3.5 text-violet-500 flex-shrink-0" />
                      )}
                      <span className="font-semibold text-sm truncate text-zinc-900 dark:text-zinc-100">
                        {title}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {isOwnLast &&
                        (chat.last_message_is_read ? (
                          <IoCheckmarkDoneOutline className="w-4 h-4 text-sky-500" />
                        ) : (
                          <IoCheckmarkOutline className="w-4 h-4 text-zinc-400" />
                        ))}
                      <span className="text-[11px] font-mono text-zinc-400">
                        {formatChatTime(chat.last_message_time || chat.updated_at || chat.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {chatTyping.length > 0 ? (
                      <p className="text-xs font-medium text-violet-600 dark:text-violet-400 truncate animate-pulse">
                        {chatTyping.length === 1
                          ? `${chatTyping[0].display_name} печатает...`
                          : `${chatTyping.length} печатают...`}
                      </p>
                    ) : (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {isOwnLast && <span className="text-violet-600 dark:text-violet-400 mr-1">Вы:</span>}
                        {chat.last_message || (chat.type === 'channel' ? 'Канал проекта' : 'Нет сообщений')}
                      </p>
                    )}

                    {unread > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-violet-600 text-white text-[11px] font-mono font-semibold flex items-center justify-center flex-shrink-0 tabular-nums">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
