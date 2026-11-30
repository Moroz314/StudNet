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
      <div className="rounded-xl overflow-hidden bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 flex flex-col h-[500px]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181b] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <FiMessageSquare size={15} />
            </div>
            <div className="min-w-0">
              <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                {chat?.name || 'Чат рабочего пространства'}
              </h4>
              <p className="text-xs text-zinc-500">
                Командный чат · {participants.length} участн.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {chatId && (
              <>
                <button
                  onClick={() => dispatch(fetchMessages({ chatId, limit: 40, offset: 0 }))}
                  className="p-2 rounded-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  title="Обновить"
                >
                  <FiRefreshCw size={13} />
                </button>
                <button
                  onClick={() => openFullChat(chat)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium"
                >
                  Открыть <FiExternalLink size={12} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Messages */}
        {!chatId ? (
          <div className="flex-1 flex items-center justify-center text-xs text-zinc-500 p-6">
            Чат для этого пространства ещё не инициализирован.
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#f7f7f9] dark:bg-[#09090b]">
              {loading && messages.length === 0 ? (
                <div className="text-center text-xs text-zinc-500 py-10">Загрузка сообщений...</div>
              ) : messages.length === 0 ? (
                <div className="text-center text-xs text-zinc-500 py-14">
                  Сообщений пока нет. Начните обсуждение задач пространства.
                </div>
              ) : (
                messages.map((msg) => {
                  const senderUid = msg.user_id ?? msg.sender_id;
                  const isMine = String(senderUid) === String(myUserId);
                  const senderName =
                    msg.sender_name ||
                    [msg.name, msg.lastname].filter(Boolean).join(' ') ||
                    msg.username ||
                    participantsById[senderUid] ||
                    `Участник #${senderUid}`;
                  const ts = msg.created_at ?? msg.timestamp;
                  return (
                    <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                      {!isMine && (
                        <span className="text-[11px] font-medium text-zinc-500 ml-1 mb-0.5">
                          {senderName}
                        </span>
                      )}
                      <div
                        className={`max-w-[82%] px-3.5 py-2 rounded-xl text-sm whitespace-pre-wrap break-words ${
                          isMine
                            ? 'bg-violet-600 text-white rounded-br-sm'
                            : 'bg-white dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-bl-sm'
                        }`}
                      >
                        {msg.content || (msg.media_urls?.length || msg.attachments?.length ? `Вложение (${msg.media_urls?.length || msg.attachments?.length})` : '')}
                        <div
                          className={`text-[10px] font-mono tabular-nums mt-1 text-right ${
                            isMine ? 'text-violet-200' : 'text-zinc-400'
                          }`}
                        >
                          {ts
                            ? new Date(ts).toLocaleTimeString('ru-RU', {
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
              className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] flex items-center gap-2"
            >
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Написать в чат команды..."
                className="flex-1 px-3.5 py-2 rounded-lg bg-zinc-50 dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-800 focus:border-violet-500 text-sm text-zinc-900 dark:text-zinc-100 outline-none"
              />
              <button
                type="submit"
                disabled={!text.trim() || sending}
                className="p-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white transition-colors"
              >
                <FiSend size={15} />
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
