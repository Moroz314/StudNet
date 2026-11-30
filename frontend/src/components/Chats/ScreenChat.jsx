import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import {
  FiArrowLeft,
  FiSearch,
  FiPaperclip,
  FiSend,
  FiSmile,
  FiMic,
  FiX,
  FiEdit2,
  FiTrash2,
  FiCopy,
  FiCheck,
  FiCornerUpLeft,
  FiCornerUpRight,
  FiInfo,
  FiUsers,
  FiChevronDown,
  FiChevronUp,
  FiDownload,
  FiFile,
  FiFileText,
  FiImage,
  FiUserPlus,
  FiLogOut,
  FiCheckSquare,
  FiShield,
  FiMessageSquare,
} from 'react-icons/fi';
import { TbPin, TbPinFilled } from 'react-icons/tb';
import { IoCheckmarkOutline, IoCheckmarkDoneOutline } from 'react-icons/io5';
import { useChat } from '../../hooks/useChat';
import { chatAPI, channelAPI, projectsAPI, searchAPI, normalizeAssetUrl } from '../../services/api';
import {
  messageReceived,
  upsertChat,
  removeChat,
  clearChatMessages,
} from '../../store/slices/chatSlice';
import VoiceMessagePlayer from './VoiceMessagePlayer';

const QUICK_REACTIONS = ['👍', '❤️', '🔥', '😂', '😮', '😢', '👏', '🎉'];
const EMOJI_PALETTE = [
  '😀', '😂', '🥰', '😎', '🤔', '😅', '🥳', '🤯',
  '👍', '👎', '❤️', '🔥', '🎉', '🚀', '💯', '👏',
  '🙌', '👀', '💡', '⚡', '✅', '❌', '📌', '💻',
  '🎯', '🏆', '📚', '☕', '🤝', '🙏', '✨', '💪',
];

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function formatDateDivider(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay = (a, b) =>
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear();

  if (sameDay(d, now)) return 'Сегодня';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, yesterday)) return 'Вчера';
  return d.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Форматирование текста: ссылки, **жирный**, `код`, ```блок кода```
function renderFormattedText(text, isOwn) {
  if (!text) return null;
  const codeBlockParts = text.split(/(```[\s\S]*?```)/g);
  return codeBlockParts.map((part, idx) => {
    if (part.startsWith('```') && part.endsWith('```') && part.length >= 6) {
      const code = part.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
      return (
        <pre
          key={idx}
          className={`my-1.5 p-2.5 rounded-lg text-xs font-mono overflow-x-auto ${
            isOwn ? 'bg-black/25 text-purple-50' : 'bg-gray-900 text-emerald-300'
          }`}
        >
          <code>{code}</code>
        </pre>
      );
    }

    const tokens = part.split(/(`[^`]+`|https?:\/\/[^\s]+|\*\*[^*]+\*\*)/g);
    return (
      <span key={idx} className="whitespace-pre-wrap break-words">
        {tokens.map((tok, tIdx) => {
          if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
            return (
              <code
                key={tIdx}
                className={`px-1.5 py-0.5 rounded font-mono text-[12px] ${
                  isOwn ? 'bg-white/20 text-white' : 'bg-gray-200 dark:bg-gray-800 text-purple-600 dark:text-purple-300'
                }`}
              >
                {tok.slice(1, -1)}
              </code>
            );
          }
          if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
            return <strong key={tIdx}>{tok.slice(2, -2)}</strong>;
          }
          if (/^https?:\/\//.test(tok)) {
            return (
              <a
                key={tIdx}
                href={tok}
                target="_blank"
                rel="noopener noreferrer"
                className={`underline break-all ${
                  isOwn ? 'text-purple-100 hover:text-white' : 'text-purple-600 dark:text-purple-400 hover:underline'
                }`}
              >
                {tok}
              </a>
            );
          }
          return tok;
        })}
      </span>
    );
  });
}

export default function ScreenChat({ onBack }) {
  const dispatch = useDispatch();
  const {
    chats,
    currentChat,
    messages,
    hasMoreByChat,
    pinnedByChat,
    typingUsers,
    onlineUsers,
    messagesLoading,
    loadMessages,
    sendMessage,
    editMessage,
    deleteMessage,
    forwardMessages,
    toggleReaction,
    togglePinMessage,
    handleTyping,
    markChatAsRead,
    getCurrentUserId,
  } = useChat();

  const currentUserId = getCurrentUserId();
  const chatId = currentChat?.id ? String(currentChat.id) : null;
  const chatMessages = useMemo(() => (chatId ? messages[chatId] || [] : []), [chatId, messages]);
  const pinnedList = useMemo(() => (chatId ? pinnedByChat[chatId] || [] : []), [chatId, pinnedByChat]);
  const hasMore = chatId ? Boolean(hasMoreByChat[chatId]) : false;
  const activeTyping = chatId ? typingUsers[chatId] || [] : [];

  // Composer state
  const [text, setText] = useState('');
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const recordSecondsRef = useRef(0);

  // Search inside chat
  const [showSearch, setShowSearch] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchMatches, setSearchMatches] = useState([]);
  const [searchIndex, setSearchIndex] = useState(0);
  const [isSearchingMsgs, setIsSearchingMsgs] = useState(false);

  // Pinned carousel index
  const [pinnedIdx, setPinnedIdx] = useState(0);

  // Selection, forward, reactions, lightbox, info drawer
  const [selectedIds, setSelectedIds] = useState([]);
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [forwardTargetIds, setForwardTargetIds] = useState([]);
  const [forwardSearch, setForwardSearch] = useState('');
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);
  const [lightboxMedia, setLightboxMedia] = useState(null);
  const [pdfModal, setPdfModal] = useState(null);

  // Info Drawer + Participants + Group edit
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [infoTab, setInfoTab] = useState('members'); // 'members' | 'media' | 'files' | 'pinned'
  const [participants, setParticipants] = useState([]);
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const [addMemberQuery, setAddMemberQuery] = useState('');
  const [addMemberResults, setAddMemberResults] = useState([]);
  const [editingGroup, setEditingGroup] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [groupDescDraft, setGroupDescDraft] = useState('');

  // Channel write permissions
  const [canWriteChannel, setCanWriteChannel] = useState(true);

  // Scroll management
  const scrollContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const prevChatIdRef = useRef(null);
  const prevMsgCountRef = useRef(0);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? '' : prev)), 2600);
  }, []);

  const isOwnMsg = useCallback(
    (msg) => currentUserId != null && String(msg.user_id) === String(currentUserId),
    [currentUserId]
  );

  // Load messages + mark chat read + reset local UI when switching chat
  useEffect(() => {
    if (!chatId) return;
    loadMessages(chatId, 50, 0, currentChat?.type, false);
    if (currentChat?.type !== 'channel') {
      markChatAsRead(chatId);
    }
    setReplyTo(null);
    setEditingMsg(null);
    setSelectedIds([]);
    setShowSearch(false);
    setSearchTerm('');
    setSearchMatches([]);
    setPinnedIdx(0);
    setReactionPickerMsgId(null);
    setShowEmojiPicker(false);
    setEditingGroup(false);
    setAttachedFiles([]);
    setText('');
    isNearBottomRef.current = true;
    prevMsgCountRef.current = 0;

    setTimeout(() => textareaRef.current?.focus(), 80);
  }, [chatId, currentChat?.type, loadMessages, markChatAsRead]);

  // Check channel write permission (admin/owner of project)
  useEffect(() => {
    if (currentChat?.type !== 'channel') {
      setCanWriteChannel(true);
      return;
    }
    if (String(currentChat.created_by) === String(currentUserId)) {
      setCanWriteChannel(true);
      return;
    }
    if (!currentChat.project_id) {
      setCanWriteChannel(false);
      return;
    }
    projectsAPI
      .getProjectParticipants(currentChat.project_id)
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : [];
        const me = list.find((p) => String(p.user_id) === String(currentUserId));
        setCanWriteChannel(Boolean(me && ['owner', 'admin'].includes(String(me.status).toLowerCase())));
      })
      .catch(() => setCanWriteChannel(false));
  }, [currentChat?.id, currentChat?.type, currentChat?.project_id, currentChat?.created_by, currentUserId]);

  // Load participants when opening Info drawer or switching group chat
  const loadParticipants = useCallback(async () => {
    if (!chatId || currentChat?.type === 'private') return;
    setParticipantsLoading(true);
    try {
      if (currentChat?.type === 'channel') {
        const res = await channelAPI.getChannel(chatId);
        setParticipants(res.data?.subscribers || []);
      } else {
        const res = await chatAPI.getChatParticipants(chatId);
        const list = Array.isArray(res.data) ? res.data : res.data?.participants || [];
        setParticipants(list);
      }
    } catch {
      setParticipants([]);
    } finally {
      setParticipantsLoading(false);
    }
  }, [chatId, currentChat?.type]);

  useEffect(() => {
    if (showInfoDrawer && currentChat?.type !== 'private') {
      loadParticipants();
    }
  }, [showInfoDrawer, currentChat?.type, loadParticipants]);

  // Search users to add to group
  useEffect(() => {
    const q = addMemberQuery.trim();
    if (!q || !showInfoDrawer) {
      setAddMemberResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await searchAPI.searchUsers(q, 1, 10);
        const profiles = res.data?.profiles || [];
        const existing = new Set(participants.map((p) => String(p.user_id)));
        setAddMemberResults(profiles.filter((u) => !existing.has(String(u.user_id))));
      } catch {
        setAddMemberResults([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [addMemberQuery, showInfoDrawer, participants]);

  // Smart auto-scroll (only when chat changes or user is near bottom when NEW message arrives)
  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  useEffect(() => {
    if (!chatId) return;
    const switchedChat = prevChatIdRef.current !== chatId;
    const grew = chatMessages.length > prevMsgCountRef.current;
    const lastMsg = chatMessages[chatMessages.length - 1];
    const lastIsOwn = lastMsg && isOwnMsg(lastMsg);

    if (switchedChat && chatMessages.length > 0) {
      prevChatIdRef.current = chatId;
      prevMsgCountRef.current = chatMessages.length;
      requestAnimationFrame(() => scrollToBottom(false));
      return;
    }

    if (grew && (isNearBottomRef.current || lastIsOwn)) {
      requestAnimationFrame(() => scrollToBottom(true));
    }
    prevChatIdRef.current = chatId;
    prevMsgCountRef.current = chatMessages.length;
  }, [chatId, chatMessages.length, isOwnMsg, scrollToBottom]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distFromBottom < 140;
    setShowScrollDown(distFromBottom > 320);
  };

  // Load older messages with preserved scroll offset
  const handleLoadOlder = async () => {
    if (!chatId || !hasMore || messagesLoading) return;
    const el = scrollContainerRef.current;
    const prevHeight = el?.scrollHeight || 0;
    await loadMessages(chatId, 50, chatMessages.length, currentChat?.type, true);
    requestAnimationFrame(() => {
      if (el) {
        el.scrollTop = el.scrollHeight - prevHeight;
      }
    });
  };

  // Jump & flash a message by ID
  const scrollToMessage = useCallback((messageId) => {
    const node = document.querySelector(`[data-msg-id="${messageId}"]`);
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(String(messageId));
      setTimeout(() => setHighlightedMsgId((prev) => (prev === String(messageId) ? null : prev)), 1800);
    } else {
      showToast('Сообщение выше в истории — подгрузите ранние сообщения');
    }
  }, [showToast]);

  // Search messages inside current chat
  const handleSearchMessages = async (e) => {
    e?.preventDefault();
    const q = searchTerm.trim();
    if (!q || !chatId) {
      setSearchMatches([]);
      return;
    }
    setIsSearchingMsgs(true);
    try {
      const res = await chatAPI.searchMessages(chatId, q, 50);
      const list = Array.isArray(res.data) ? res.data : [];
      setSearchMatches(list);
      setSearchIndex(0);
      if (list[0]?.id) {
        scrollToMessage(list[0].id);
      }
    } catch {
      // fallback client-side search in loaded messages
      const local = chatMessages.filter((m) => (m.content || '').toLowerCase().includes(q.toLowerCase()));
      setSearchMatches(local);
      setSearchIndex(0);
      if (local[0]?.id) scrollToMessage(local[0].id);
    } finally {
      setIsSearchingMsgs(false);
    }
  };

  const navigateSearchMatch = (delta) => {
    if (!searchMatches.length) return;
    const next = (searchIndex + delta + searchMatches.length) % searchMatches.length;
    setSearchIndex(next);
    scrollToMessage(searchMatches[next].id);
  };

  // Check read status cleanly
  const getReadInfo = useCallback(
    (msg) => {
      const rb = msg?.read_by;
      if (!rb || typeof rb !== 'object') return { isRead: false, readers: [] };
      const readers = Object.entries(rb)
        .filter(([uid]) => String(uid) !== String(msg.user_id))
        .map(([uid, info]) => ({
          uid,
          username: typeof info === 'object' ? info?.username : null,
          read_at: typeof info === 'object' ? info?.read_at : null,
        }));
      return { isRead: readers.length > 0, readers };
    },
    []
  );

  // Send message (text, media+caption, or save edit)
  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!chatId || isSending) return;
    const trimmed = text.trim();

    // Editing mode
    if (editingMsg) {
      if (!trimmed) return;
      setIsSending(true);
      try {
        await editMessage(editingMsg.id, trimmed);
        setEditingMsg(null);
        setText('');
        showToast('Сообщение изменено');
      } catch {
        showToast('Не удалось отредактировать сообщение');
      } finally {
        setIsSending(false);
      }
      return;
    }

    const hasFiles = attachedFiles.length > 0;
    if (!trimmed && !hasFiles) return;

    setIsSending(true);
    handleTyping(false);

    try {
      if (hasFiles) {
        const formData = new FormData();
        attachedFiles.forEach((item) => formData.append('files', item.file));
        const resp =
          currentChat.type === 'channel'
            ? await channelAPI.sendMediaMessage(chatId, formData, { caption: trimmed || null })
            : await chatAPI.sendMediaMessage(chatId, formData, {
                caption: trimmed || null,
                reply_to_message_id: replyTo?.id || null,
              });
        if (resp?.data) {
          dispatch(
            messageReceived({
              message: { ...resp.data, chat_id: chatId },
              currentUserId,
            })
          );
        }
        attachedFiles.forEach((f) => f.previewUrl && URL.revokeObjectURL(f.previewUrl));
        setAttachedFiles([]);
        setText('');
        setReplyTo(null);
      } else {
        await sendMessage(trimmed, replyTo?.id || null);
        setText('');
        setReplyTo(null);
      }
      setShowEmojiPicker(false);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    } catch (err) {
      showToast(err?.message || 'Ошибка отправки сообщения');
    } finally {
      setIsSending(false);
    }
  };

  // File attach helpers
  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []).map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
    }));
    if (incoming.length) {
      setAttachedFiles((prev) => [...prev, ...incoming].slice(0, 10));
    }
  };

  const removeAttachedFile = (id) => {
    setAttachedFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  };

  // Voice recording (MediaRecorder)
  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Браузер не поддерживает запись аудио');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      recordSecondsRef.current = 0;
      setRecordingSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.start();
      mediaRecorderRef.current = { recorder, stream, mimeType };
      setIsRecording(true);
      recordTimerRef.current = setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordingSeconds(recordSecondsRef.current);
      }, 1000);
    } catch {
      showToast('Нет доступа к микрофону');
    }
  };

  const stopVoiceRecording = (shouldSend) => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const recObj = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    setIsRecording(false);

    if (!recObj) return;
    const { recorder, stream, mimeType } = recObj;
    const duration = Math.max(1, recordSecondsRef.current);

    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      if (!shouldSend || audioChunksRef.current.length === 0 || !chatId) return;

      const blob = new Blob(audioChunksRef.current, { type: mimeType });
      const ext = mimeType.includes('ogg') ? 'ogg' : 'webm';
      const voiceFile = new File([blob], `voice_${Date.now()}.${ext}`, { type: mimeType });
      const formData = new FormData();
      formData.append('file', voiceFile);

      setIsSending(true);
      try {
        const resp = await chatAPI.sendVoiceMessage(chatId, formData, {
          duration,
          reply_to_message_id: replyTo?.id || null,
        });
        if (resp?.data) {
          dispatch(messageReceived({ message: { ...resp.data, chat_id: chatId }, currentUserId }));
        }
        setReplyTo(null);
      } catch {
        showToast('Не удалось отправить голосовое сообщение');
      } finally {
        setIsSending(false);
      }
    };

    if (recorder.state !== 'inactive') recorder.stop();
  };

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.stream?.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Message actions
  const handleCopy = (msg) => {
    if (!msg.content) return;
    navigator.clipboard?.writeText(msg.content);
    setCopiedId(msg.id);
    showToast('Скопировано');
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleStartEdit = (msg) => {
    setEditingMsg(msg);
    setReplyTo(null);
    setText(msg.content || '');
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const handleDeleteSingle = async (msg) => {
    if (!window.confirm('Удалить сообщение?')) return;
    try {
      await deleteMessage(msg.id);
      showToast('Сообщение удалено');
    } catch {
      showToast('Не удалось удалить сообщение');
    }
  };

  const handleBatchDelete = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Удалить выбранные сообщения (${selectedIds.length})?`)) return;
    for (const id of selectedIds) {
      try {
        await deleteMessage(id);
      } catch {
        // skip if not permitted
      }
    }
    setSelectedIds([]);
  };

  const handleConfirmForward = async () => {
    if (!forwardTargetIds.length || !selectedIds.length) return;
    try {
      await forwardMessages(selectedIds, forwardTargetIds);
      showToast(`Переслано в ${forwardTargetIds.length} чат(а)`);
      setShowForwardModal(false);
      setForwardTargetIds([]);
      setSelectedIds([]);
    } catch {
      showToast('Ошибка пересылки сообщений');
    }
  };

  // Group management actions
  const myParticipantRole = useMemo(() => {
    const me = participants.find((p) => String(p.user_id) === String(currentUserId));
    return me?.role || (String(currentChat?.created_by) === String(currentUserId) ? 'owner' : 'member');
  }, [participants, currentUserId, currentChat?.created_by]);

  const canManageGroup = currentChat?.type === 'group' && ['owner', 'admin'].includes(String(myParticipantRole).toLowerCase());

  const handleSaveGroupEdit = async () => {
    if (!groupNameDraft.trim() || !chatId) return;
    try {
      const res = await chatAPI.updateChat(chatId, {
        name: groupNameDraft.trim(),
        description: groupDescDraft.trim() || null,
      });
      if (res.data) dispatch(upsertChat(res.data));
      setEditingGroup(false);
      showToast('Настройки чата сохранены');
    } catch {
      showToast('Не удалось обновить чат');
    }
  };

  const handleAddMember = async (userId) => {
    try {
      await chatAPI.addUsersToChat(chatId, [userId]);
      setAddMemberQuery('');
      setAddMemberResults([]);
      await loadParticipants();
      showToast('Участник добавлен');
    } catch (err) {
      showToast(err?.message || 'Ошибка добавления участника');
    }
  };

  const handleKickMember = async (targetUserId) => {
    if (!window.confirm('Удалить участника из чата?')) return;
    try {
      await chatAPI.removeUserFromChat(chatId, targetUserId);
      await loadParticipants();
      showToast('Участник удалён');
    } catch (err) {
      showToast(err?.message || 'Не удалось удалить участника');
    }
  };

  const handleToggleAdmin = async (p) => {
    const nextRole = p.role === 'admin' ? 'member' : 'admin';
    try {
      await chatAPI.updateParticipantRole(chatId, p.user_id, nextRole);
      await loadParticipants();
      showToast(nextRole === 'admin' ? 'Назначен администратором' : 'Роль изменена на участника');
    } catch (err) {
      showToast(err?.message || 'Не удалось изменить роль');
    }
  };

  const handleClearHistory = async () => {
    if (!window.confirm('Очистить всю историю сообщений в этом чате?')) return;
    try {
      await chatAPI.clearChatHistory(chatId);
      dispatch(clearChatMessages(chatId));
      showToast('История очищена');
    } catch (err) {
      showToast(err?.message || 'Недостаточно прав для очистки истории');
    }
  };

  const handleLeaveOrDeleteChat = async (mode) => {
    const confirmText = mode === 'delete' ? 'Удалить этот чат безвозвратно?' : 'Покинуть этот групповой чат?';
    if (!window.confirm(confirmText)) return;
    try {
      if (mode === 'delete') {
        await chatAPI.deleteChat(chatId);
      } else {
        await chatAPI.leaveChat(chatId);
      }
      dispatch(removeChat(chatId));
      setShowInfoDrawer(false);
      onBack?.();
    } catch (err) {
      showToast(err?.message || 'Не удалось выполнить действие');
    }
  };

  // Shared media & files extracted from loaded messages
  const sharedMedia = useMemo(() => {
    const items = [];
    chatMessages.forEach((m) => {
      (m.media_urls || []).forEach((att) => {
        if ((att.type || '').startsWith('image/') || (att.type || '').startsWith('video/')) {
          items.push({ ...att, msgId: m.id, createdAt: m.created_at });
        }
      });
    });
    return items.reverse();
  }, [chatMessages]);

  const sharedFiles = useMemo(() => {
    const items = [];
    chatMessages.forEach((m) => {
      (m.media_urls || []).forEach((att) => {
        const t = att.type || '';
        if (!t.startsWith('image/') && !t.startsWith('video/') && m.message_type !== 'voice') {
          items.push({ ...att, msgId: m.id, createdAt: m.created_at });
        }
      });
    });
    return items.reverse();
  }, [chatMessages]);

  // Empty placeholder when no chat selected
  if (!currentChat) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#f7f7f9] dark:bg-[#09090b]">
        <div className="w-16 h-16 rounded-2xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center mb-4">
          <FiSend className="w-7 h-7 text-violet-600 dark:text-violet-400" />
        </div>
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-1.5">
          Выберите чат для общения
        </h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-sm">
          Отправляйте сообщения, голосовые заметки, файлы, реакции и работайте с командой в реальном времени.
        </p>
      </div>
    );
  }

  const peerOnline =
    currentChat.type === 'private' &&
    (currentChat.other_user_id != null
      ? onlineUsers[String(currentChat.other_user_id)] === 'online' || Boolean(currentChat.is_online)
      : Boolean(currentChat.is_online));

  const chatTitle = currentChat.name || currentChat.displayName || 'Чат';
  const chatAvatar = normalizeAssetUrl(currentChat.avatar_url);
  const currentPinned = pinnedList[pinnedIdx % Math.max(1, pinnedList.length)] || null;

  return (
    <div
      className="flex h-full min-h-0 relative bg-[#f7f7f9] dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFiles(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFiles(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFiles(false);
        if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
      }}
    >
      {/* Drag & drop overlay */}
      {isDraggingFiles && (
        <div className="absolute inset-0 z-40 bg-purple-600/20 backdrop-blur-sm border-2 border-dashed border-purple-500 flex items-center justify-center pointer-events-none">
          <div className="bg-white dark:bg-gray-900 px-6 py-4 rounded-2xl shadow-2xl border border-purple-500/40 text-center">
            <FiPaperclip className="w-8 h-8 text-purple-500 mx-auto mb-2" />
            <p className="font-semibold text-sm">Отпустите файлы, чтобы прикрепить к сообщению</p>
          </div>
        </div>
      )}

      {/* Toast notification */}
      {toastMsg && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-gray-900/90 dark:bg-white/95 text-white dark:text-gray-900 text-xs font-medium shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* Основная колонка диалога */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* TOP HEADER */}
        <div className="px-3 sm:px-4 py-2.5 bg-white dark:bg-[#111114] border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 sm:gap-3 flex-shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="lg:hidden p-2 -ml-1 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-[#18181b]"
            >
              <FiArrowLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setShowInfoDrawer((v) => !v)}
              className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-left group"
            >
              <div className="relative flex-shrink-0">
                {chatAvatar ? (
                  <img src={chatAvatar} alt={chatTitle} className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg object-cover border border-zinc-200 dark:border-zinc-800" />
                ) : (
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-zinc-900 dark:bg-violet-600/20 border border-zinc-800 dark:border-violet-500/30 text-white dark:text-violet-300 font-semibold flex items-center justify-center text-xs sm:text-sm">
                    {chatTitle.slice(0, 2).toUpperCase()}
                  </div>
                )}
                {peerOnline && (
                  <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#111114]" />
                )}
              </div>

              <div className="min-w-0">
                <h2 className="font-semibold text-sm sm:text-base truncate group-hover:text-purple-500 transition-colors">
                  {chatTitle}
                </h2>
                <div className="text-xs truncate">
                  {activeTyping.length > 0 ? (
                    <span className="text-purple-500 dark:text-purple-400 font-medium animate-pulse">
                      {activeTyping.length === 1
                        ? `${activeTyping[0].display_name} печатает...`
                        : `${activeTyping.map((t) => t.display_name).slice(0, 2).join(', ')} печатают...`}
                    </span>
                  ) : currentChat.type === 'private' ? (
                    <span className={peerOnline ? 'text-emerald-500 font-medium' : 'text-gray-400'}>
                      {peerOnline ? 'в сети' : 'был(а) недавно'}
                    </span>
                  ) : currentChat.type === 'channel' ? (
                    <span className="text-cyan-500">Канал проекта</span>
                  ) : (
                    <span className="text-gray-400">
                      {currentChat.participants_count || participants.length || 0} участн.
                    </span>
                  )}
                </div>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            {currentChat.type === 'private' && currentChat.other_user_id && (
              <Link
                to={`/user_profile/${currentChat.other_user_id}`}
                title="Открыть профиль"
                className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-xl text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              >
                Профиль
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setShowSearch((v) => !v);
                setSearchMatches([]);
              }}
              title="Поиск по чату"
              className={`p-2 rounded-xl transition-colors ${
                showSearch
                  ? 'bg-purple-600/15 text-purple-500'
                  : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              <FiSearch className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowInfoDrawer((v) => !v)}
              title="Информация о чате"
              className={`p-2 rounded-xl transition-colors ${
                showInfoDrawer
                  ? 'bg-purple-600/15 text-purple-500'
                  : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              <FiInfo className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* IN-CHAT SEARCH BAR */}
        {showSearch && (
          <form
            onSubmit={handleSearchMessages}
            className="px-4 py-2 bg-zinc-100 dark:bg-[#18181b] border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2 flex-shrink-0"
          >
            <FiSearch className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Найти сообщение в чате..."
              className="flex-1 bg-transparent text-sm focus:outline-none"
            />
            {isSearchingMsgs ? (
              <span className="text-xs text-gray-400">Поиск...</span>
            ) : searchMatches.length > 0 ? (
              <div className="flex items-center gap-1 text-xs text-gray-500">
                <span>
                  {searchIndex + 1} / {searchMatches.length}
                </span>
                <button
                  type="button"
                  onClick={() => navigateSearchMatch(-1)}
                  className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
                >
                  <FiChevronUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigateSearchMatch(1)}
                  className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
                >
                  <FiChevronDown className="w-4 h-4" />
                </button>
              </div>
            ) : searchTerm.trim() ? (
              <span className="text-xs text-gray-400">0 найдено</span>
            ) : null}
            <button
              type="submit"
              className="px-2.5 py-1 rounded-lg bg-purple-600 text-white text-xs font-medium hover:bg-purple-500"
            >
              Найти
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSearch(false);
                setSearchTerm('');
                setSearchMatches([]);
              }}
              className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            >
              <FiX className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* PINNED MESSAGE BAR (Telegram style) */}
        {currentPinned && (
          <div className="px-4 py-2 bg-white dark:bg-[#111114] border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                scrollToMessage(currentPinned.id);
                if (pinnedList.length > 1) {
                  setPinnedIdx((i) => (i + 1) % pinnedList.length);
                }
              }}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
            >
              <div className="w-1 h-8 rounded-full bg-violet-600 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-violet-600 dark:text-violet-400 flex items-center gap-1">
                  <TbPinFilled className="w-3.5 h-3.5" />
                  Закреплённое сообщение {pinnedList.length > 1 ? `(${(pinnedIdx % pinnedList.length) + 1}/${pinnedList.length})` : ''}
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 truncate">
                  {currentPinned.content || 'Вложение'}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => togglePinMessage(currentPinned)}
              title="Открепить"
              className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <FiX className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* MULTI-SELECT ACTION BAR */}
        {selectedIds.length > 0 && (
          <div className="px-4 py-2 bg-purple-600 text-white flex items-center justify-between gap-3 flex-shrink-0">
            <span className="text-sm font-medium">Выбрано: {selectedIds.length}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForwardModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-semibold"
              >
                <FiCornerUpRight className="w-3.5 h-3.5" />
                Переслать
              </button>
              <button
                type="button"
                onClick={handleBatchDelete}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-500/80 hover:bg-red-500 text-xs font-semibold"
              >
                <FiTrash2 className="w-3.5 h-3.5" />
                Удалить
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="p-1 rounded-lg hover:bg-white/20"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* MESSAGES LIST */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4 space-y-1 relative"
        >
          {hasMore && (
            <div className="flex justify-center pb-3">
              <button
                type="button"
                onClick={handleLoadOlder}
                disabled={messagesLoading}
                className="px-4 py-1.5 rounded-full text-xs font-medium bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-purple-500 text-gray-600 dark:text-gray-300 shadow-sm transition-colors"
              >
                {messagesLoading ? 'Загрузка...' : 'Загрузить ранние сообщения'}
              </button>
            </div>
          )}

          {messagesLoading && chatMessages.length === 0 ? (
            <div className="flex items-center justify-center py-20">
              <div className="animate-spin w-8 h-8 rounded-full border-2 border-purple-500 border-t-transparent" />
            </div>
          ) : chatMessages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center text-zinc-400">
              <div className="w-12 h-12 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center mb-3 text-violet-600 dark:text-violet-400">
                <FiMessageSquare size={22} />
              </div>
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">Сообщений пока нет</p>
              <p className="text-xs mt-1 text-zinc-500 dark:text-zinc-400">Напишите первое сообщение, чтобы начать диалог</p>
            </div>
          ) : (
            chatMessages.map((msg, idx) => {
              const own = isOwnMsg(msg);
              const prev = idx > 0 ? chatMessages[idx - 1] : null;
              const next = idx < chatMessages.length - 1 ? chatMessages[idx + 1] : null;

              const msgDate = new Date(msg.created_at || 0);
              const prevDate = prev ? new Date(prev.created_at || 0) : null;
              const showDateDivider =
                !prevDate ||
                msgDate.toDateString() !== prevDate.toDateString();

              const sameAuthorPrev =
                !showDateDivider &&
                prev &&
                String(prev.user_id) === String(msg.user_id) &&
                msgDate.getTime() - prevDate.getTime() < 3 * 60 * 1000;

              const sameAuthorNext =
                next &&
                String(next.user_id) === String(msg.user_id) &&
                new Date(next.created_at || 0).toDateString() === msgDate.toDateString() &&
                new Date(next.created_at || 0).getTime() - msgDate.getTime() < 3 * 60 * 1000;

              const senderName =
                `${msg.name || ''} ${msg.lastname || ''}`.trim() ||
                msg.username ||
                `Пользователь #${msg.user_id}`;
              const senderAvatar = normalizeAssetUrl(msg.avatar_url);
              const isSelected = selectedIds.includes(msg.id);
              const isHighlighted = highlightedMsgId === String(msg.id);
              const { isRead, readers } = getReadInfo(msg);
              const reactionsObj = msg.reactions || {};
              const reactionEntries = Object.entries(reactionsObj).filter(([, uids]) => Array.isArray(uids) && uids.length > 0);

              return (
                <React.Fragment key={msg.id}>
                  {showDateDivider && (
                    <div className="flex justify-center my-4">
                      <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-gray-200/80 dark:bg-gray-800/90 text-gray-600 dark:text-gray-300 shadow-sm">
                        {formatDateDivider(msg.created_at)}
                      </span>
                    </div>
                  )}

                  <div
                    data-msg-id={msg.id}
                    onClick={() => {
                      if (selectedIds.length > 0) {
                        setSelectedIds((prevSel) =>
                          prevSel.includes(msg.id)
                            ? prevSel.filter((i) => i !== msg.id)
                            : [...prevSel, msg.id]
                        );
                      }
                    }}
                    className={`group flex items-end gap-2 ${own ? 'justify-end' : 'justify-start'} ${
                      sameAuthorPrev ? 'mt-0.5' : 'mt-3'
                    } ${isSelected ? 'bg-purple-500/15 -mx-2 px-2 py-1 rounded-xl' : ''} ${
                      isHighlighted ? 'ring-2 ring-purple-500 bg-purple-500/15 -mx-2 px-2 py-1 rounded-xl transition-all' : ''
                    }`}
                  >
                    {/* Аватар собеседника в групповых/личных чатах */}
                    {!own && (
                      <div className="w-8 flex-shrink-0">
                        {!sameAuthorNext && (
                          senderAvatar ? (
                            <img src={senderAvatar} alt={senderName} className="w-8 h-8 rounded-full object-cover" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-white text-xs font-bold flex items-center justify-center">
                              {senderName[0]?.toUpperCase() || 'U'}
                            </div>
                          )
                        )}
                      </div>
                    )}

                    {/* Контейнер пузыря + быстрых кнопок */}
                    <div className={`relative max-w-[82%] sm:max-w-[70%] flex flex-col ${own ? 'items-end' : 'items-start'}`}>
                      {/* Hover Quick Action Toolbar */}
                      {selectedIds.length === 0 && (
                        <div
                          className={`opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute -top-8 z-20 flex items-center gap-0.5 px-1.5 py-1 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-lg ${
                            own ? 'right-0' : 'left-0'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReactionPickerMsgId((prevId) => (prevId === msg.id ? null : msg.id));
                            }}
                            title="Реакция"
                            className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-300"
                          >
                            <FiSmile className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReplyTo(msg);
                              setEditingMsg(null);
                              textareaRef.current?.focus();
                            }}
                            title="Ответить"
                            className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-300"
                          >
                            <FiCornerUpLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedIds([msg.id]);
                              setShowForwardModal(true);
                            }}
                            title="Переслать"
                            className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-300"
                          >
                            <FiCornerUpRight className="w-3.5 h-3.5" />
                          </button>
                          {currentChat.type !== 'channel' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                togglePinMessage(msg);
                              }}
                              title={msg.is_pinned ? 'Открепить' : 'Закрепить'}
                              className={`p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 ${
                                msg.is_pinned ? 'text-purple-500' : 'text-gray-500 dark:text-gray-300'
                              }`}
                            >
                              {msg.is_pinned ? <TbPinFilled className="w-3.5 h-3.5" /> : <TbPin className="w-3.5 h-3.5" />}
                            </button>
                          )}
                          {msg.content && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopy(msg);
                              }}
                              title="Копировать"
                              className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-300"
                            >
                              {copiedId === msg.id ? <FiCheck className="w-3.5 h-3.5 text-emerald-500" /> : <FiCopy className="w-3.5 h-3.5" />}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedIds([msg.id]);
                            }}
                            title="Выбрать"
                            className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-300"
                          >
                            <FiCheckSquare className="w-3.5 h-3.5" />
                          </button>
                          {own && msg.message_type !== 'voice' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStartEdit(msg);
                              }}
                              title="Редактировать"
                              className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-300"
                            >
                              <FiEdit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {(own || canManageGroup) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteSingle(msg);
                              }}
                              title="Удалить"
                              className="p-1 rounded-lg hover:bg-red-500/15 text-red-500"
                            >
                              <FiTrash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      {/* Quick emoji reaction popover */}
                      {reactionPickerMsgId === msg.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute -top-11 z-30 flex items-center gap-1 px-2 py-1 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-xl ${
                            own ? 'right-0' : 'left-0'
                          }`}
                        >
                          {QUICK_REACTIONS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                toggleReaction(msg.id, em);
                                setReactionPickerMsgId(null);
                              }}
                              className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 hover:scale-125 transition-transform text-base"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Message Bubble */}
                      <div
                        className={`px-3.5 py-2 shadow-sm text-sm leading-relaxed ${
                          own
                            ? `bg-violet-600 text-white rounded-2xl ${
                                !sameAuthorNext ? 'rounded-br-sm' : ''
                              }`
                            : `bg-white dark:bg-[#18181b] text-zinc-900 dark:text-zinc-100 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl ${
                                !sameAuthorNext ? 'rounded-bl-sm' : ''
                              }`
                        }`}
                      >
                        {/* Sender Name in Groups */}
                        {!own && !sameAuthorPrev && currentChat.type !== 'private' && (
                          <p className="text-xs font-semibold text-purple-500 dark:text-purple-400 mb-1">
                            {senderName}
                          </p>
                        )}

                        {/* Forwarded Header */}
                        {msg.is_forwarded && (
                          <div
                            className={`flex items-center gap-1 text-[11px] mb-1 ${
                              own ? 'text-purple-200' : 'text-purple-500 dark:text-purple-400'
                            }`}
                          >
                            <FiCornerUpRight className="w-3 h-3" />
                            <span>
                              Переслано
                              {msg.original_message_preview?.sender?.name
                                ? ` от ${msg.original_message_preview.sender.name}`
                                : msg.original_message_preview?.sender?.username
                                ? ` от @${msg.original_message_preview.sender.username}`
                                : ''}
                            </span>
                          </div>
                        )}

                        {/* Reply Quote */}
                        {msg.reply_to && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              scrollToMessage(msg.reply_to.id);
                            }}
                            className={`w-full text-left mb-1.5 pl-2.5 pr-2 py-1 rounded-lg border-l-2 text-xs transition-opacity hover:opacity-90 ${
                              own
                                ? 'bg-black/20 border-white/80 text-purple-100'
                                : 'bg-gray-100 dark:bg-gray-800/80 border-purple-500 text-gray-600 dark:text-gray-300'
                            }`}
                          >
                            <p className="font-semibold text-[11px] truncate">
                              {msg.reply_to.sender?.name || msg.reply_to.sender?.username || 'Сообщение'}
                            </p>
                            <p className="truncate opacity-80">
                              {msg.reply_to.content || 'Вложение'}
                            </p>
                          </button>
                        )}

                        {/* Voice Message */}
                        {msg.message_type === 'voice' && msg.media_urls?.[0]?.url && (
                          <VoiceMessagePlayer
                            url={normalizeAssetUrl(msg.media_urls[0].url)}
                            duration={msg.voice_duration || 0}
                            isOwn={own}
                          />
                        )}

                        {/* Media / File Attachments */}
                        {msg.message_type !== 'voice' && Array.isArray(msg.media_urls) && msg.media_urls.length > 0 && (
                          <div className="space-y-2 mb-1.5">
                            {msg.media_urls.map((att, aIdx) => {
                              const url = normalizeAssetUrl(att.url);
                              const mime = att.type || '';
                              if (mime.startsWith('image/')) {
                                return (
                                  <img
                                    key={aIdx}
                                    src={url}
                                    alt={att.filename || 'Фото'}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setLightboxMedia({ url, filename: att.filename });
                                    }}
                                    className="max-h-72 rounded-xl object-cover cursor-zoom-in hover:opacity-95 transition-opacity"
                                  />
                                );
                              }
                              if (mime.startsWith('video/')) {
                                return (
                                  <video
                                    key={aIdx}
                                    src={url}
                                    controls
                                    className="max-h-72 rounded-xl w-full bg-black"
                                  />
                                );
                              }
                              if (mime.startsWith('audio/')) {
                                return <VoiceMessagePlayer key={aIdx} url={url} duration={0} isOwn={own} />;
                              }
                              const isPdf = mime === 'application/pdf' || (att.filename || '').toLowerCase().endsWith('.pdf');
                              return (
                                <div
                                  key={aIdx}
                                  className={`flex items-center gap-2.5 p-2.5 rounded-xl ${
                                    own ? 'bg-black/20' : 'bg-gray-100 dark:bg-gray-800/80'
                                  }`}
                                >
                                  <div className="w-9 h-9 rounded-lg bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                                    {isPdf ? <FiFileText className="w-4 h-4" /> : <FiFile className="w-4 h-4" />}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-medium truncate">{att.filename || 'Файл'}</p>
                                    <p className="text-[10px] opacity-70">{formatFileSize(att.size)}</p>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    {isPdf && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setPdfModal({ url, title: att.filename || 'PDF' });
                                        }}
                                        className="px-2 py-1 text-[10px] rounded-lg bg-white/15 hover:bg-white/25"
                                      >
                                        Открыть
                                      </button>
                                    )}
                                    <a
                                      href={url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      download={att.filename}
                                      onClick={(e) => e.stopPropagation()}
                                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
                                      title="Скачать"
                                    >
                                      <FiDownload className="w-3.5 h-3.5" />
                                    </a>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Message Text */}
                        {msg.content && <div>{renderFormattedText(msg.content, own)}</div>}

                        {/* Timestamp + Edited + Read Receipts */}
                        <div
                          className={`flex items-center justify-end gap-1.5 mt-1 text-[10px] ${
                            own ? 'text-purple-200' : 'text-gray-400'
                          }`}
                        >
                          {msg.is_pinned && <TbPinFilled className="w-3 h-3 opacity-80" title="Закреплено" />}
                          {msg.is_edited && <span className="italic opacity-80">изменено</span>}
                          <span>{formatTime(msg.created_at)}</span>
                          {own && currentChat.type !== 'channel' && (
                            <span
                              title={
                                isRead
                                  ? readers.length > 0
                                    ? `Прочитали: ${readers.map((r) => r.username || `ID ${r.uid}`).join(', ')}`
                                    : 'Прочитано'
                                  : 'Доставлено'
                              }
                            >
                              {isRead ? (
                                <IoCheckmarkDoneOutline className="w-4 h-4 text-sky-300" />
                              ) : (
                                <IoCheckmarkOutline className="w-3.5 h-3.5 text-purple-200/80" />
                              )}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Multi-Emoji Reactions Row */}
                      {reactionEntries.length > 0 && (
                        <div className={`flex flex-wrap gap-1 mt-1 ${own ? 'justify-end' : 'justify-start'}`}>
                          {reactionEntries.map(([emoji, uids]) => {
                            const iReacted = uids.some((u) => String(u) === String(currentUserId));
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleReaction(msg.id, emoji);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-all ${
                                  iReacted
                                    ? 'bg-purple-600/20 border-purple-500/60 text-purple-600 dark:text-purple-300 font-semibold'
                                    : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-purple-400'
                                }`}
                              >
                                <span>{emoji}</span>
                                <span className="text-[11px]">{uids.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}

          {/* Floating Jump-to-Bottom button */}
          {showScrollDown && (
            <button
              type="button"
              onClick={() => scrollToBottom(true)}
              className="sticky bottom-3 float-right w-10 h-10 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-lg flex items-center justify-center text-gray-600 dark:text-gray-200 hover:text-purple-500 transition-transform hover:scale-105"
              title="К новым сообщениям"
            >
              <FiChevronDown className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* COMPOSER AREA */}
        {currentChat.type === 'channel' && !canWriteChannel ? (
          <div className="px-4 py-3 bg-white dark:bg-[#111114] border-t border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Только администраторы проекта могут публиковать сообщения в этом канале
          </div>
        ) : (
          <div className="bg-white dark:bg-[#111114] border-t border-zinc-200 dark:border-zinc-800 px-2.5 sm:px-4 py-2.5 flex-shrink-0 relative">
            {/* Reply / Edit Banner ABOVE Composer */}
            {(replyTo || editingMsg) && (
              <div className="mb-2 px-3 py-2 rounded-lg bg-zinc-100 dark:bg-[#18181b] border-l-4 border-violet-600 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                    {editingMsg
                      ? 'Редактирование сообщения'
                      : `Ответ на ${replyTo.name || replyTo.username || 'сообщение'}`}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {(editingMsg || replyTo).content || 'Вложение'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(null);
                    setEditingMsg(null);
                    if (editingMsg) setText('');
                  }}
                  className="p-1 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400"
                >
                  <FiX className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Attached Files Preview Strip */}
            {attachedFiles.length > 0 && (
              <div className="mb-2 flex items-center gap-2 overflow-x-auto pb-1">
                {attachedFiles.map((item) => (
                  <div
                    key={item.id}
                    className="relative flex-shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 max-w-[180px]"
                  >
                    {item.previewUrl ? (
                      <img src={item.previewUrl} alt="" className="w-9 h-9 rounded-lg object-cover" />
                    ) : (
                      <FiFile className="w-5 h-5 text-purple-500 flex-shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs truncate">{item.file.name}</p>
                      <p className="text-[10px] text-gray-400">{formatFileSize(item.file.size)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAttachedFile(item.id)}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center shadow"
                    >
                      <FiX className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Emoji Picker Popover */}
            {showEmojiPicker && (
              <div className="absolute bottom-full left-2 right-2 sm:right-auto sm:left-4 mb-2 p-2.5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 shadow-2xl grid grid-cols-8 gap-1 z-30">
                {EMOJI_PALETTE.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      setText((prev) => prev + em);
                      textareaRef.current?.focus();
                    }}
                    className="w-8 h-8 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-lg flex items-center justify-center transition-transform hover:scale-110"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            {/* Recording Bar OR Input Form */}
            {isRecording ? (
              <div className="flex items-center justify-between gap-3 py-1.5 px-3 rounded-xl bg-red-500/10 border border-red-500/30">
                <div className="flex items-center gap-2.5">
                  <span className="w-3 h-3 rounded-full bg-red-500 animate-ping" />
                  <span className="text-sm font-semibold text-red-500">
                    Запись голосового... {Math.floor(recordingSeconds / 60)}:
                    {(recordingSeconds % 60).toString().padStart(2, '0')}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(false)}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(true)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white flex items-center gap-1.5"
                  >
                    <FiSend className="w-3.5 h-3.5" />
                    Отправить
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) addFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                {!editingMsg && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Прикрепить файлы"
                    className="p-2.5 rounded-xl text-gray-500 dark:text-gray-400 hover:text-purple-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors flex-shrink-0"
                  >
                    <FiPaperclip className="w-5 h-5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowEmojiPicker((v) => !v)}
                  title="Эмодзи"
                  className={`p-2.5 rounded-xl transition-colors flex-shrink-0 ${
                    showEmojiPicker
                      ? 'bg-purple-600/15 text-purple-500'
                      : 'text-gray-500 dark:text-gray-400 hover:text-purple-500 hover:bg-gray-100 dark:hover:bg-gray-800'
                  }`}
                >
                  <FiSmile className="w-5 h-5" />
                </button>

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${Math.min(140, e.target.scrollHeight)}px`;
                    if (e.target.value.trim()) handleTyping(true);
                    else handleTyping(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit();
                    }
                    if (e.key === 'Escape' && (editingMsg || replyTo)) {
                      setEditingMsg(null);
                      setReplyTo(null);
                      if (editingMsg) setText('');
                    }
                  }}
                  placeholder={
                    attachedFiles.length > 0
                      ? 'Подпись к вложению...'
                      : 'Написать сообщение...'
                  }
                  className="flex-1 resize-none max-h-36 px-3.5 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800/80 border border-transparent focus:border-purple-500/60 focus:bg-white dark:focus:bg-gray-900 text-sm focus:outline-none transition-all placeholder-gray-500"
                />

                {text.trim() || attachedFiles.length > 0 || editingMsg ? (
                  <button
                    type="submit"
                    disabled={isSending}
                    className="p-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white shadow-md shadow-purple-600/25 transition-all flex-shrink-0"
                    title="Отправить"
                  >
                    <FiSend className="w-5 h-5" />
                  </button>
                ) : currentChat.type !== 'channel' ? (
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    title="Записать голосовое сообщение"
                    className="p-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-purple-600 hover:text-white text-gray-600 dark:text-gray-300 transition-colors flex-shrink-0"
                  >
                    <FiMic className="w-5 h-5" />
                  </button>
                ) : null}
              </form>
            )}
          </div>
        )}
      </div>

      {/* RIGHT DRAWER: CHAT INFO / MEDIA / FILES / MEMBERS */}
      {showInfoDrawer && (
        <div className="w-full sm:w-80 xl:w-96 flex-shrink-0 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] flex flex-col h-full absolute sm:static inset-0 z-30">
          <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
            <h3 className="font-semibold text-sm">Информация о чате</h3>
            <button
              type="button"
              onClick={() => setShowInfoDrawer(false)}
              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500"
            >
              <FiX className="w-4 h-4" />
            </button>
          </div>

          {/* Chat Summary */}
          <div className="p-4 border-b border-gray-200 dark:border-gray-800 text-center">
            {chatAvatar ? (
              <img src={chatAvatar} alt={chatTitle} className="w-16 h-16 rounded-full object-cover mx-auto mb-2" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 text-white text-xl font-bold flex items-center justify-center mx-auto mb-2">
                {chatTitle.slice(0, 2).toUpperCase()}
              </div>
            )}

            {editingGroup ? (
              <div className="space-y-2 mt-2 text-left">
                <input
                  type="text"
                  value={groupNameDraft}
                  onChange={(e) => setGroupNameDraft(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700"
                  placeholder="Название группы"
                />
                <textarea
                  rows={2}
                  value={groupDescDraft}
                  onChange={(e) => setGroupDescDraft(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 resize-none"
                  placeholder="Описание группы"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSaveGroupEdit}
                    className="flex-1 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold"
                  >
                    Сохранить
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingGroup(false)}
                    className="px-3 py-1.5 rounded-lg bg-gray-200 dark:bg-gray-800 text-xs"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h4 className="font-bold text-base truncate">{chatTitle}</h4>
                {currentChat.description && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{currentChat.description}</p>
                )}
                {canManageGroup && (
                  <button
                    type="button"
                    onClick={() => {
                      setGroupNameDraft(chatTitle);
                      setGroupDescDraft(currentChat.description || '');
                      setEditingGroup(true);
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-xs text-purple-500 hover:underline"
                  >
                    <FiEdit2 className="w-3 h-3" /> Изменить название / описание
                  </button>
                )}
              </>
            )}
          </div>

          {/* Tabs inside Info Drawer */}
          <div className="flex border-b border-gray-200 dark:border-gray-800 text-xs font-medium">
            {[
              { id: 'members', label: 'Участники', show: currentChat.type !== 'private' },
              { id: 'media', label: `Медиа (${sharedMedia.length})`, show: true },
              { id: 'files', label: `Файлы (${sharedFiles.length})`, show: true },
              { id: 'pinned', label: `Закреп. (${pinnedList.length})`, show: currentChat.type !== 'channel' },
            ]
              .filter((t) => t.show)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInfoTab(t.id)}
                  className={`flex-1 py-2.5 text-center border-b-2 transition-colors ${
                    infoTab === t.id
                      ? 'border-purple-500 text-purple-500'
                      : 'border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {infoTab === 'members' && currentChat.type !== 'private' && (
              <>
                {canManageGroup && (
                  <div className="space-y-2 pb-3 border-b border-gray-200 dark:border-gray-800">
                    <div className="relative">
                      <FiUserPlus className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={addMemberQuery}
                        onChange={(e) => setAddMemberQuery(e.target.value)}
                        placeholder="Добавить участника по имени..."
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-gray-100 dark:bg-gray-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
                      />
                    </div>
                    {addMemberResults.length > 0 && (
                      <div className="rounded-xl border border-gray-200 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-800 max-h-40 overflow-y-auto">
                        {addMemberResults.map((u) => (
                          <button
                            key={u.user_id}
                            type="button"
                            onClick={() => handleAddMember(u.user_id)}
                            className="w-full px-3 py-2 flex items-center justify-between text-xs hover:bg-purple-500/10"
                          >
                            <span className="truncate font-medium">
                              {`${u.name || ''} ${u.lastname || ''}`.trim() || u.username}
                            </span>
                            <span className="text-purple-500 font-semibold">+ Добавить</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {participantsLoading ? (
                  <p className="text-xs text-gray-400 text-center py-4">Загрузка участников...</p>
                ) : (
                  <div className="space-y-2">
                    {participants.map((p) => {
                      const pName = `${p.name || ''} ${p.lastname || ''}`.trim() || p.username || `ID ${p.user_id}`;
                      const pOnline = onlineUsers[String(p.user_id)] === 'online' || Boolean(p.is_online);
                      return (
                        <div key={p.user_id} className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800/60">
                          <Link to={`/user_profile/${p.user_id}`} className="flex items-center gap-2.5 min-w-0">
                            <div className="relative flex-shrink-0">
                              {normalizeAssetUrl(p.avatar_url) ? (
                                <img src={normalizeAssetUrl(p.avatar_url)} alt="" className="w-9 h-9 rounded-full object-cover" />
                              ) : (
                                <div className="w-9 h-9 rounded-full bg-purple-600 text-white text-xs font-bold flex items-center justify-center">
                                  {pName[0]?.toUpperCase() || 'U'}
                                </div>
                              )}
                              {pOnline && (
                                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-[#111114]" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{pName}</p>
                              <p className="text-[11px] text-gray-400 capitalize">{p.role || 'member'}</p>
                            </div>
                          </Link>
                          {canManageGroup && String(p.user_id) !== String(currentUserId) && p.role !== 'owner' && (
                            <div className="flex items-center gap-1">
                              {myParticipantRole === 'owner' && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleAdmin(p)}
                                  title={p.role === 'admin' ? 'Снять админа' : 'Сделать админом'}
                                  className="p-1.5 rounded-lg text-gray-400 hover:text-purple-500 hover:bg-purple-500/10"
                                >
                                  <FiShield className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleKickMember(p.user_id)}
                                title="Удалить из чата"
                                className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10"
                              >
                                <FiTrash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {infoTab === 'media' && (
              sharedMedia.length === 0 ? (
                <div className="text-center py-8 text-xs text-gray-400">
                  <FiImage className="w-7 h-7 mx-auto mb-2 opacity-50" />
                  Общих фото и видео пока нет
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {sharedMedia.map((m, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setLightboxMedia({ url: normalizeAssetUrl(m.url), filename: m.filename })}
                      className="aspect-square rounded-lg overflow-hidden bg-gray-800"
                    >
                      <img src={normalizeAssetUrl(m.url)} alt="" className="w-full h-full object-cover hover:scale-105 transition-transform" />
                    </button>
                  ))}
                </div>
              )
            )}

            {infoTab === 'files' && (
              sharedFiles.length === 0 ? (
                <div className="text-center py-8 text-xs text-gray-400">
                  <FiFile className="w-7 h-7 mx-auto mb-2 opacity-50" />
                  Файлов пока нет
                </div>
              ) : (
                <div className="space-y-2">
                  {sharedFiles.map((f, i) => (
                    <a
                      key={i}
                      href={normalizeAssetUrl(f.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 p-2.5 rounded-xl bg-gray-100 dark:bg-gray-800/70 hover:bg-purple-500/10 text-xs"
                    >
                      <FiFile className="w-4 h-4 text-purple-500 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{f.filename || 'Файл'}</p>
                        <p className="text-[10px] text-gray-400">{formatFileSize(f.size)}</p>
                      </div>
                      <FiDownload className="w-3.5 h-3.5 text-gray-400" />
                    </a>
                  ))}
                </div>
              )
            )}

            {infoTab === 'pinned' && (
              pinnedList.length === 0 ? (
                <p className="text-center py-8 text-xs text-gray-400">Закреплённых сообщений нет</p>
              ) : (
                <div className="space-y-2">
                  {pinnedList.map((pm) => (
                    <div
                      key={pm.id}
                      onClick={() => scrollToMessage(pm.id)}
                      className="p-3 rounded-xl bg-gray-100 dark:bg-gray-800/70 hover:bg-purple-500/10 cursor-pointer text-xs"
                    >
                      <p className="font-semibold text-violet-600 dark:text-violet-400 mb-0.5">{pm.name || pm.username}</p>
                      <p className="line-clamp-3">{pm.content || 'Вложение'}</p>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>

          {/* Danger / Utility Actions */}
          {currentChat.type !== 'channel' && (
            <div className="p-3 border-t border-gray-200 dark:border-gray-800 space-y-1.5 text-xs">
              {(currentChat.type === 'private' || canManageGroup) && (
                <button
                  type="button"
                  onClick={handleClearHistory}
                  className="w-full py-2 px-3 rounded-xl text-left text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 flex items-center gap-2 font-medium"
                >
                  <FiTrash2 className="w-4 h-4" /> Очистить историю сообщений
                </button>
              )}
              {currentChat.type === 'group' && (
                <button
                  type="button"
                  onClick={() => handleLeaveOrDeleteChat('leave')}
                  className="w-full py-2 px-3 rounded-xl text-left text-red-500 hover:bg-red-500/10 flex items-center gap-2 font-medium"
                >
                  <FiLogOut className="w-4 h-4" /> Покинуть группу
                </button>
              )}
              {(currentChat.type === 'private' || myParticipantRole === 'owner') && (
                <button
                  type="button"
                  onClick={() => handleLeaveOrDeleteChat('delete')}
                  className="w-full py-2 px-3 rounded-xl text-left text-red-500 hover:bg-red-500/10 flex items-center gap-2 font-medium"
                >
                  <FiTrash2 className="w-4 h-4" /> Удалить чат
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* FORWARD MODAL */}
      {showForwardModal && (
        <div
          onClick={() => setShowForwardModal(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
              <h3 className="font-bold text-base">Переслать ({selectedIds.length})</h3>
              <button type="button" onClick={() => setShowForwardModal(false)} className="text-gray-400 hover:text-white">
                <FiX className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 border-b border-gray-200 dark:border-gray-800">
              <input
                type="text"
                value={forwardSearch}
                onChange={(e) => setForwardSearch(e.target.value)}
                placeholder="Поиск чата..."
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-100 dark:bg-gray-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
              />
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
              {(chats || [])
                .filter((c) => c.type !== 'channel')
                .filter((c) => (c.name || '').toLowerCase().includes(forwardSearch.trim().toLowerCase()))
                .map((c) => {
                  const chosen = forwardTargetIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setForwardTargetIds((prev) =>
                          prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                        )
                      }
                      className={`w-full px-4 py-3 flex items-center justify-between text-sm ${
                        chosen ? 'bg-purple-600/15' : 'hover:bg-gray-50 dark:hover:bg-gray-800/70'
                      }`}
                    >
                      <span className="font-medium truncate">{c.name || 'Чат'}</span>
                      {chosen && <FiCheck className="w-4 h-4 text-purple-500" />}
                    </button>
                  );
                })}
            </div>
            <div className="p-4 border-t border-gray-200 dark:border-gray-800 flex gap-2">
              <button
                type="button"
                onClick={handleConfirmForward}
                disabled={forwardTargetIds.length === 0}
                className="flex-1 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-sm font-semibold"
              >
                Отправить ({forwardTargetIds.length})
              </button>
              <button
                type="button"
                onClick={() => setShowForwardModal(false)}
                className="px-4 py-2.5 rounded-xl bg-gray-200 dark:bg-gray-800 text-sm"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IMAGE LIGHTBOX */}
      {lightboxMedia && (
        <div
          onClick={() => setLightboxMedia(null)}
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
        >
          <div className="absolute top-4 right-4 flex items-center gap-2">
            <a
              href={lightboxMedia.url}
              download={lightboxMedia.filename || 'image'}
              onClick={(e) => e.stopPropagation()}
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white"
              title="Скачать"
            >
              <FiDownload className="w-5 h-5" />
            </a>
            <button
              type="button"
              onClick={() => setLightboxMedia(null)}
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white"
            >
              <FiX className="w-5 h-5" />
            </button>
          </div>
          <img
            src={lightboxMedia.url}
            alt={lightboxMedia.filename || ''}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] object-contain rounded-xl shadow-2xl"
          />
        </div>
      )}

      {/* PDF PREVIEW MODAL */}
      {pdfModal && (
        <div
          onClick={() => setPdfModal(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl h-[85vh] bg-white dark:bg-gray-900 rounded-2xl overflow-hidden flex flex-col border border-gray-700"
          >
            <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
              <span className="font-semibold text-sm truncate">{pdfModal.title}</span>
              <button type="button" onClick={() => setPdfModal(null)} className="p-1 text-gray-400 hover:text-white">
                <FiX className="w-5 h-5" />
              </button>
            </div>
            <iframe src={pdfModal.url} title={pdfModal.title} className="flex-1 w-full bg-white" />
          </div>
        </div>
      )}
    </div>
  );
}
