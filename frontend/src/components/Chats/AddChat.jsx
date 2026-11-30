import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import Header from '../../ui/Header';
import { createChat, fetchChats } from '../../store/slices/chatSlice';
import { useUserSearch } from '../../hooks/useUserSearch';
import { normalizeAssetUrl } from '../../services/api';
import { FiArrowLeft, FiSearch, FiUsers, FiUser, FiCheck, FiX } from 'react-icons/fi';

export default function AddChat() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const profile = useSelector((state) => state.profile.profile);
  const currentUserId = profile?.user_id || profile?.id;

  const [chatType, setChatType] = useState('private');
  const [groupName, setGroupName] = useState('');
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const {
    searchQuery,
    setSearchQuery,
    results,
    isSearching,
    searchUsers,
    clearSearch,
  } = useUserSearch(currentUserId);

  useEffect(() => {
    if (searchQuery.trim().length >= 1) {
      searchUsers(searchQuery);
    } else {
      clearSearch();
    }
  }, [searchQuery, searchUsers, clearSearch]);

  const toggleUser = (user) => {
    setError('');
    if (chatType === 'private') {
      setSelectedUsers([user]);
    } else {
      setSelectedUsers((prev) =>
        prev.some((u) => u.user_id === user.user_id)
          ? prev.filter((u) => u.user_id !== user.user_id)
          : [...prev, user]
      );
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');

    if (chatType === 'private' && selectedUsers.length !== 1) {
      setError('Выберите собеседника для личного чата');
      return;
    }
    if (chatType === 'group' && !groupName.trim()) {
      setError('Введите название группового чата');
      return;
    }

    const peer = selectedUsers[0];
    const resolvedName =
      chatType === 'group'
        ? groupName.trim()
        : `${peer?.name || ''} ${peer?.lastname || ''}`.trim() || peer?.username || 'Личный чат';

    setSubmitting(true);
    try {
      await dispatch(
        createChat({
          data: { name: resolvedName, type: chatType },
          members: selectedUsers.map((u) => u.user_id),
        })
      ).unwrap();
      await dispatch(fetchChats());
      navigate('/chats');
    } catch (err) {
      setError(err?.message || 'Не удалось создать чат');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Header>
      <div className="max-w-2xl mx-auto py-4">
        <button
          onClick={() => navigate('/chats')}
          className="inline-flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 hover:text-purple-500 mb-5 transition-colors"
        >
          <FiArrowLeft className="w-4 h-4" />
          Назад к чатам
        </button>

        <div className="bg-white dark:bg-gray-900/90 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 shadow-xl">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-1">Новый чат</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
            Создайте личный диалог или групповой чат для команды
          </p>

          {/* Переключатель типа чата */}
          <div className="grid grid-cols-2 gap-3 mb-6">
            <button
              type="button"
              onClick={() => {
                setChatType('private');
                setSelectedUsers((prev) => prev.slice(0, 1));
                setError('');
              }}
              className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border text-sm font-semibold transition-all ${
                chatType === 'private'
                  ? 'bg-purple-600 text-white border-purple-500 shadow-lg shadow-purple-600/20'
                  : 'bg-gray-50 dark:bg-gray-800/60 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-purple-500/50'
              }`}
            >
              <FiUser className="w-4 h-4" />
              Личный чат
            </button>
            <button
              type="button"
              onClick={() => {
                setChatType('group');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border text-sm font-semibold transition-all ${
                chatType === 'group'
                  ? 'bg-purple-600 text-white border-purple-500 shadow-lg shadow-purple-600/20'
                  : 'bg-gray-50 dark:bg-gray-800/60 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-purple-500/50'
              }`}
            >
              <FiUsers className="w-4 h-4" />
              Групповой чат
            </button>
          </div>

          <form onSubmit={handleCreate} className="space-y-5">
            {chatType === 'group' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Название группы *
                </label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Например: Команда хакатона"
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white focus:outline-none focus:border-purple-500"
                />
              </div>
            )}

            {/* Выбранные пользователи */}
            {selectedUsers.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedUsers.map((u) => {
                  const fullName = `${u.name || ''} ${u.lastname || ''}`.trim() || u.username || `ID ${u.user_id}`;
                  return (
                    <span
                      key={u.user_id}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-600/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 text-xs font-medium"
                    >
                      {fullName}
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedUsers((prev) => prev.filter((item) => item.user_id !== u.user_id))
                        }
                        className="hover:text-red-500"
                      >
                        <FiX className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Поиск пользователей */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                {chatType === 'private' ? 'Найдите собеседника *' : 'Добавьте участников (опционально)'}
              </label>
              <div className="relative">
                <FiSearch className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Имя, фамилия или @username..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-800 divide-y divide-gray-100 dark:divide-gray-800">
                {isSearching ? (
                  <p className="p-4 text-center text-sm text-gray-500">Поиск...</p>
                ) : searchQuery.trim() && results.length === 0 ? (
                  <p className="p-4 text-center text-sm text-gray-500">Пользователи не найдены</p>
                ) : !searchQuery.trim() ? (
                  <p className="p-4 text-center text-xs text-gray-500">
                    Начните вводить имя или username для поиска
                  </p>
                ) : (
                  results.map((u) => {
                    const isSelected = selectedUsers.some((s) => s.user_id === u.user_id);
                    const fullName = `${u.name || ''} ${u.lastname || ''}`.trim() || u.username || 'Пользователь';
                    const avatar = normalizeAssetUrl(u.avatar_url || u.avatar_path);
                    const initials = (u.name?.[0] || u.username?.[0] || 'U').toUpperCase();
                    return (
                      <button
                        type="button"
                        key={u.user_id}
                        onClick={() => toggleUser(u)}
                        className={`w-full flex items-center gap-3 p-3 text-left transition-colors ${
                          isSelected
                            ? 'bg-purple-600/15'
                            : 'hover:bg-gray-50 dark:hover:bg-gray-800/70'
                        }`}
                      >
                        {avatar ? (
                          <img src={avatar} alt={fullName} className="w-10 h-10 rounded-full object-cover flex-shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-purple-600 text-white font-semibold flex items-center justify-center flex-shrink-0">
                            {initials}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{fullName}</p>
                          {u.username && (
                            <p className="text-xs text-gray-500 truncate">@{u.username}</p>
                          )}
                        </div>
                        {isSelected && (
                          <span className="w-6 h-6 rounded-full bg-purple-600 text-white flex items-center justify-center">
                            <FiCheck className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-500">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || (chatType === 'private' && selectedUsers.length !== 1)}
              className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-semibold transition-all shadow-lg shadow-purple-600/20"
            >
              {submitting ? 'Создание...' : chatType === 'private' ? 'Открыть диалог' : 'Создать группу'}
            </button>
          </form>
        </div>
      </div>
    </Header>
  );
}
