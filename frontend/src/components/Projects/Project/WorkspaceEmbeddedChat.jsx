import React, { useEffect, useState, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { FiSend, FiExternalLink, FiMessageSquare, FiHash, FiRefreshCw } from 'react-icons/fi';
import { chatAPI, channelAPI } from '../../../services/api';
import { fetchMessages, setCurrentChat } from '../../../store/slices/chatSlice';

export default function WorkspaceEmbeddedChat({ workspace, project, participants = [] }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { profile } = useSelector((state) => state.profile);
  const myUserId = profile?.user_id || profile?.id;

  const chat = workspace?.chat;
  const chatId = chat?.id;
  const reduxMessages = useSelector((state) => (chatId ? state.chat.messages[chatId] : null));

  const [localMessages, setLocalMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [channel, setChannel] = useState(project?.channel || project?.project_channel || null);
  const bottomRef = useRef(null);

  const messages = Array.isArray(reduxMessages) && reduxMessages.length > 0 ? reduxMessages : localMessages;

  // Load workspace chat messages
  useEffect(() => {
    if (!chatId) return;
    let mounted = true;
    setLoading(true);
    dispatch(fetchMessages({ chatId, limit: 40, offset: 0 }))
      .unwrap()
      .then((res) => {
        if (mounted && Array.isArray(res?.messages)) {
          setLocalMessages(res.messages);
        }
      })
      .catch(async () => {
        try {
          const { data } = await chatAPI.getMessages(chatId, 40, 0);
          if (mounted) setLocalMessages(Array.isArray(data) ? data : []);
        } catch {
          /* ignore */
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [chatId, dispatch]);

  // Load project channel if exists
  useEffect(() => {
    if (!project?.id) return;
    let mounted = true;
    channelAPI
      .getProjectChannel(project.id)
      .then(({ data }) => {
        if (mounted && data) setChannel(data);
      })
      .catch(() => {
        /* 404 when no channel yet */
      });
    return () => {
      mounted = false;
    };
  }, [project?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const participantsById = React.useMemo(() => {
    const map = {};
    participants.forEach((p) => {
      map[p.user_id] = [p.name, p.lastname].filter(Boolean).join(' ') || p.username || `ID ${p.user_id}`;
    });
    return map;
  }, [participants]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim() || !chatId || sending) return;
    const content = text.trim();
    setText('');
    setSending(true);
    try {
      const { data } = await chatAPI.sendTextMessage(chatId, { content });
      if (data) {
        setLocalMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));
      }
    } catch (err) {
      console.error('Failed to send workspace chat message:', err);
      setText(content);
    } finally {
      setSending(false);
    }
  };

  const openFullChat = (targetChat) => {
    if (!targetChat?.id) return;
    dispatch(setCurrentChat({ ...targetChat, type: targetChat.type || 'group' }));
    navigate('/chats');
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#0d101b] border border-gray-200 dark:border-gray-800 shadow-lg flex flex-col h-[520px]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#111524] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-purple-600/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <FiMessageSquare size={17} />
            </div>
            <div className="min-w-0">
              <h4 className="font-bold text-sm text-gray-900 dark:text-white truncate">
                {chat?.name || 'Чат рабочего пространства'}
              </h4>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Живой чат команды • {participants.length} участн.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {chatId && (
              <>
                <button
                  onClick={() => dispatch(fetchMessages({ chatId, limit: 40, offset: 0 }))}
                  className="p-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-purple-500"
                  title="Обновить"
                >
                  <FiRefreshCw size={13} />
                </button>
                <button
                  onClick={() => openFullChat(chat)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-medium"
                >
                  Полный чат <FiExternalLink size={12} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Messages */}
        {!chatId ? (
          <div className="flex-1 flex items-center justify-center text-sm text-gray-500 p-6">
            Чат для этого пространства ещё не инициализирован.
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/40 dark:bg-[#090c14]">
              {loading && messages.length === 0 ? (
                <div className="text-center text-xs text-gray-400 py-10">Загрузка сообщений...</div>
              ) : messages.length === 0 ? (
                <div className="text-center text-sm text-gray-500 py-14">
                  Начните обсуждение задач пространства здесь 👋
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = String(msg.sender_id) === String(myUserId);
                  const senderName =
                    msg.sender_name || participantsById[msg.sender_id] || `Участник #${msg.sender_id}`;
                  return (
                    <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                      {!isMine && (
                        <span className="text-[11px] font-medium text-purple-600 dark:text-purple-400 ml-1 mb-0.5">
                          {senderName}
                        </span>
                      )}
                      <div
                        className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-sm whitespace-pre-wrap break-words ${
                          isMine
                            ? 'bg-purple-600 text-white rounded-br-sm'
                            : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-700 rounded-bl-sm'
                        }`}
                      >
                        {msg.content || (msg.attachments?.length ? `📎 Вложение (${msg.attachments.length})` : '')}
                        <div
                          className={`text-[10px] mt-1 text-right ${
                            isMine ? 'text-purple-200' : 'text-gray-400'
                          }`}
                        >
                          {msg.timestamp
                            ? new Date(msg.timestamp).toLocaleTimeString('ru-RU', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : ''}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <form
              onSubmit={handleSend}
              className="p-3 border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-[#111524] flex items-center gap-2"
            >
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Написать в чат команды..."
                className="flex-1 px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 border border-transparent focus:border-purple-500 text-sm text-gray-900 dark:text-white outline-none"
              />
              <button
                type="submit"
                disabled={!text.trim() || sending}
                className="p-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white transition-colors"
              >
                <FiSend size={16} />
              </button>
            </form>
          </>
        )}
      </div>

      {/* Project Channel shortcut */}
      {channel && (
        <button
          onClick={() => openFullChat({ ...channel, type: 'channel' })}
          className="w-full flex items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800 hover:border-purple-500/60 transition-all text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
              <FiHash size={18} />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-gray-900 dark:text-white truncate">
                {channel.name || 'Канал проекта'}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400">
                Официальный канал новостей проекта
              </div>
            </div>
          </div>
          <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 shrink-0">
            Открыть →
          </span>
        </button>
      )}
    </div>
  );
}
