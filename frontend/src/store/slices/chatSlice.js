import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { chatAPI, formatApiError } from '../../services/api';

const sortChatsDesc = (chats) => {
  chats.sort((a, b) => {
    const timeA = new Date(a.last_message_time || a.updated_at || a.created_at || 0).getTime();
    const timeB = new Date(b.last_message_time || b.updated_at || b.created_at || 0).getTime();
    return timeB - timeA;
  });
};

const formatLastMessagePreview = (msg) => {
  if (!msg) return '';
  if (msg.content && msg.content.trim()) {
    return msg.content.length > 100 ? `${msg.content.slice(0, 100)}...` : msg.content;
  }
  if (msg.message_type === 'voice') return 'Голосовое сообщение';
  if (Array.isArray(msg.media_urls) && msg.media_urls.length > 0) return 'Вложение';
  return '';
};

// ============ ASYNC THUNKS ============

export const fetchChats = createAsyncThunk(
  'chat/fetchChats',
  async (_, { rejectWithValue }) => {
    try {
      const response = await chatAPI.getChats();
      return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
      return rejectWithValue(formatApiError(error, 'Не удалось загрузить чаты'));
    }
  }
);

export const fetchMessages = createAsyncThunk(
  'chat/fetchMessages',
  async ({ chatId, limit = 50, offset = 0, prepend = false }, { rejectWithValue }) => {
    try {
      const response = await chatAPI.getMessages(chatId, limit, offset);
      const raw = Array.isArray(response.data) ? response.data : [];
      // Backend returns newest-first (DESC); display oldest-first (ASC)
      const ordered = [...raw].sort(
        (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
      );
      return {
        chatId: String(chatId),
        messages: ordered,
        prepend,
        hasMore: raw.length >= limit,
      };
    } catch (error) {
      return rejectWithValue(formatApiError(error, 'Не удалось загрузить сообщения'));
    }
  }
);

export const sendMessage = createAsyncThunk(
  'chat/sendMessage',
  async ({ chatId, content, userId, replyToMessageId = null }, { rejectWithValue }) => {
    if (!userId) {
      return rejectWithValue('User ID is required to send message');
    }
    try {
      const response = await chatAPI.sendTextMessage(chatId, {
        content,
        reply_to_message_id: replyToMessageId,
        message_type: replyToMessageId ? 'reply' : 'text',
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(formatApiError(error, 'Не удалось отправить сообщение'));
    }
  }
);

export const createChat = createAsyncThunk(
  'chat/createChat',
  async (chatData, { rejectWithValue }) => {
    try {
      const chatType = chatData?.data?.type || chatData?.type || 'private';
      const chatName = (chatData?.data?.name || chatData?.name || 'Новый чат').trim();
      const rawMembers = Array.isArray(chatData?.members)
        ? chatData.members
        : Array.isArray(chatData?.user_ids)
          ? chatData.user_ids
          : [];
      const requestData = {
        data: {
          name: chatName,
          type: chatType,
        },
      };
      if (rawMembers.length > 0) {
        requestData.members = rawMembers.map(Number).filter((id) => !Number.isNaN(id));
      }
      const response = await chatAPI.createChat(requestData);
      return response.data;
    } catch (error) {
      return rejectWithValue({
        message: formatApiError(error, 'Ошибка создания чата'),
        status: error.response?.status || error.status,
      });
    }
  }
);

const initialState = {
  chats: [],
  currentChat: null,
  messages: {},        // { [chatId]: Message[] }
  hasMoreByChat: {},   // { [chatId]: boolean }
  pinnedByChat: {},    // { [chatId]: Message[] }
  typingUsers: {},     // { [chatId]: Array<{ user_id, display_name }> }
  onlineUsers: {},     // { [userId]: 'online' | 'offline' }
  wsConnected: false,
  loading: false,
  messagesLoading: false,
  error: null,
};

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    setWsConnected: (state, action) => {
      state.wsConnected = Boolean(action.payload);
    },

    setCurrentChat: (state, action) => {
      state.currentChat = action.payload;
      if (action.payload?.id) {
        const chat = state.chats.find((c) => String(c.id) === String(action.payload.id));
        if (chat) {
          chat.unread_count = 0;
        }
      }
    },

    upsertChat: (state, action) => {
      const incoming = action.payload;
      if (!incoming?.id) return;
      const idx = state.chats.findIndex((c) => String(c.id) === String(incoming.id));
      if (idx !== -1) {
        state.chats[idx] = { ...state.chats[idx], ...incoming };
      } else {
        state.chats.unshift({ unread_count: 0, ...incoming });
      }
      sortChatsDesc(state.chats);
      if (state.currentChat && String(state.currentChat.id) === String(incoming.id)) {
        state.currentChat = { ...state.currentChat, ...incoming };
      }
    },

    removeChat: (state, action) => {
      const chatId = String(action.payload);
      state.chats = state.chats.filter((c) => String(c.id) !== chatId);
      delete state.messages[chatId];
      delete state.pinnedByChat[chatId];
      delete state.typingUsers[chatId];
      if (state.currentChat && String(state.currentChat.id) === chatId) {
        state.currentChat = null;
      }
    },

    updateChatsFromWebSocket: (state, action) => {
      const { chatId, updatedChat } = action.payload || {};
      if (!chatId || !updatedChat) return;
      const idx = state.chats.findIndex((c) => String(c.id) === String(chatId));
      if (idx !== -1) {
        state.chats[idx] = {
          ...state.chats[idx],
          ...updatedChat,
        };
        sortChatsDesc(state.chats);
      }
      if (state.currentChat && String(state.currentChat.id) === String(chatId)) {
        state.currentChat = { ...state.currentChat, ...updatedChat };
      }
    },

    messageReceived: (state, action) => {
      const payload = action.payload;
      const message = payload?.message || payload;
      const currentUserId = payload?.currentUserId ?? null;
      if (!message?.chat_id) return;

      const chatKey = String(message.chat_id);
      if (!state.messages[chatKey]) {
        state.messages[chatKey] = [];
      }

      const existingIdx = state.messages[chatKey].findIndex((m) => String(m.id) === String(message.id));
      if (existingIdx !== -1) {
        state.messages[chatKey][existingIdx] = { ...state.messages[chatKey][existingIdx], ...message };
      } else {
        // Remove any matching optimistic pending message
        state.messages[chatKey] = state.messages[chatKey].filter(
          (m) => !(m.isPending && m.content === message.content)
        );
        state.messages[chatKey].push(message);
      }

      // Update chat list metadata & unread count accurately
      const chat = state.chats.find((c) => String(c.id) === chatKey);
      const isActiveChat = state.currentChat && String(state.currentChat.id) === chatKey;
      const isOwn = currentUserId != null && String(message.user_id) === String(currentUserId);

      if (chat) {
        chat.last_message = formatLastMessagePreview(message);
        chat.last_message_time = message.created_at;
        chat.last_message_sender_id = message.user_id;
        chat.last_message_type = message.message_type;
        chat.last_message_is_read = false;
        if (!isActiveChat && !isOwn) {
          chat.unread_count = (chat.unread_count || 0) + 1;
        }
        sortChatsDesc(state.chats);
      }
    },

    messageEdited: (state, action) => {
      const message = action.payload;
      if (!message?.chat_id) return;
      const chatKey = String(message.chat_id);
      const list = state.messages[chatKey];
      if (list) {
        const idx = list.findIndex((m) => String(m.id) === String(message.id));
        if (idx !== -1) {
          list[idx] = {
            ...list[idx],
            ...message,
            is_edited: true,
            // Preserve local user's like state if broadcast stripped it
            is_liked_by_user:
              message.is_liked_by_user !== undefined
                ? message.is_liked_by_user
                : list[idx].is_liked_by_user,
          };
        }
        // Update chat preview if this was the latest message
        if (idx === list.length - 1) {
          const chat = state.chats.find((c) => String(c.id) === chatKey);
          if (chat) chat.last_message = formatLastMessagePreview(list[idx]);
        }
      }
    },

    messageDeleted: (state, action) => {
      const { message_id, chat_id } = action.payload || {};
      const chatKey = String(chat_id);
      const list = state.messages[chatKey];
      if (list) {
        state.messages[chatKey] = list.filter((m) => String(m.id) !== String(message_id));
        const last = state.messages[chatKey][state.messages[chatKey].length - 1];
        const chat = state.chats.find((c) => String(c.id) === chatKey);
        if (chat) {
          chat.last_message = last ? formatLastMessagePreview(last) : null;
          chat.last_message_time = last ? last.created_at : chat.created_at;
        }
      }
      if (state.pinnedByChat[chatKey]) {
        state.pinnedByChat[chatKey] = state.pinnedByChat[chatKey].filter(
          (m) => String(m.id) !== String(message_id)
        );
      }
    },

    messageReactionUpdated: (state, action) => {
      const { chat_id, message_id, reactions } = action.payload || {};
      const chatKey = String(chat_id);
      const list = state.messages[chatKey];
      if (!list) return;
      const idx = list.findIndex((m) => String(m.id) === String(message_id));
      if (idx !== -1) {
        list[idx] = { ...list[idx], reactions: reactions || {} };
      }
    },

    messagePinnedUpdated: (state, action) => {
      const { chat_id, message_id, is_pinned, pinned_by, message } = action.payload || {};
      const chatKey = String(chat_id);
      const list = state.messages[chatKey];
      if (list) {
        const idx = list.findIndex((m) => String(m.id) === String(message_id));
        if (idx !== -1) {
          list[idx] = {
            ...list[idx],
            is_pinned: Boolean(is_pinned),
            pinned_by: is_pinned ? pinned_by : null,
          };
        }
      }
      const pinnedList = state.pinnedByChat[chatKey] || [];
      if (is_pinned && message) {
        if (!pinnedList.some((p) => String(p.id) === String(message_id))) {
          state.pinnedByChat[chatKey] = [message, ...pinnedList];
        }
      } else {
        state.pinnedByChat[chatKey] = pinnedList.filter((p) => String(p.id) !== String(message_id));
      }
    },

    setPinnedForChat: (state, action) => {
      const { chatId, pinned } = action.payload || {};
      state.pinnedByChat[String(chatId)] = Array.isArray(pinned) ? pinned : [];
    },

    userTyping: (state, action) => {
      const { user_id, chat_id, display_name, username } = action.payload || {};
      const key = String(chat_id);
      if (!state.typingUsers[key]) state.typingUsers[key] = [];
      if (!state.typingUsers[key].some((t) => String(t.user_id) === String(user_id))) {
        state.typingUsers[key].push({
          user_id,
          display_name: display_name || username || 'Собеседник',
        });
      }
    },

    userStopTyping: (state, action) => {
      const { user_id, chat_id } = action.payload || {};
      const key = String(chat_id);
      if (!state.typingUsers[key]) return;
      state.typingUsers[key] = state.typingUsers[key].filter(
        (t) => String(t.user_id) !== String(user_id)
      );
      if (state.typingUsers[key].length === 0) {
        delete state.typingUsers[key];
      }
    },

    setPresenceSnapshot: (state, action) => {
      const ids = Array.isArray(action.payload) ? action.payload : [];
      const next = {};
      ids.forEach((uid) => {
        next[String(uid)] = 'online';
      });
      state.onlineUsers = next;
      state.chats.forEach((c) => {
        if (c.type === 'private' && c.other_user_id != null) {
          c.is_online = Boolean(next[String(c.other_user_id)]);
        }
      });
    },

    userPresence: (state, action) => {
      const { user_id, status } = action.payload || {};
      if (user_id == null) return;
      state.onlineUsers[String(user_id)] = status;
      state.chats.forEach((c) => {
        if (c.type === 'private' && String(c.other_user_id) === String(user_id)) {
          c.is_online = status === 'online';
        }
      });
      if (
        state.currentChat?.type === 'private' &&
        String(state.currentChat?.other_user_id) === String(user_id)
      ) {
        state.currentChat.is_online = status === 'online';
      }
    },

    chatMarkedAsRead: (state, action) => {
      const { chat_id } = action.payload || {};
      const chat = state.chats.find((c) => String(c.id) === String(chat_id));
      if (chat) chat.unread_count = 0;
    },

    markMessageAsRead: (state, action) => {
      const { messageId, userId, chatId } = action.payload || {};
      const targetKeys = chatId ? [String(chatId)] : Object.keys(state.messages);
      targetKeys.forEach((key) => {
        const list = state.messages[key];
        if (!list) return;
        const msg = list.find((m) => String(m.id) === String(messageId));
        if (msg) {
          const readBy = { ...(msg.read_by || {}) };
          readBy[String(userId)] = { read_at: new Date().toISOString() };
          msg.read_by = readBy;
        }
      });
    },

    markAllMessagesAsReadInChat: (state, action) => {
      const { chatId, userId, readMessages } = action.payload || {};
      const chatKey = String(chatId);
      const list = state.messages[chatKey];
      const nowIso = new Date().toISOString();
      if (list) {
        const idSet = Array.isArray(readMessages) ? new Set(readMessages.map(String)) : null;
        list.forEach((m) => {
          if (String(m.user_id) === String(userId)) return; // Don't mark reader's own msgs
          if (idSet && !idSet.has(String(m.id))) return;
          m.read_by = {
            ...(m.read_by || {}),
            [String(userId)]: { read_at: nowIso },
          };
        });
      }
      const chat = state.chats.find((c) => String(c.id) === chatKey);
      if (chat && String(chat.last_message_sender_id) !== String(userId)) {
        chat.last_message_is_read = true;
      }
    },

    updateMessageReadStatus: (state, action) => {
      const { messageId, userId, chatId } = action.payload || {};
      const targetKeys = chatId ? [String(chatId)] : Object.keys(state.messages);
      targetKeys.forEach((key) => {
        const list = state.messages[key];
        if (!list) return;
        const msg = list.find((m) => String(m.id) === String(messageId));
        if (msg) {
          msg.read_by = {
            ...(msg.read_by || {}),
            [String(userId)]: { read_at: new Date().toISOString() },
          };
        }
      });
    },

    updateMessageLikeState: (state, action) => {
      const { chatId, messageId, isLiked, likesCount } = action.payload || {};
      const key = String(chatId);
      const list = state.messages[key];
      if (!Array.isArray(list)) return;
      const idx = list.findIndex((m) => String(m.id) === String(messageId));
      if (idx === -1) return;
      const msg = list[idx];
      let nextCount = likesCount !== undefined ? Number(likesCount) : Number(msg.likes_count || 0);
      if (likesCount === undefined && isLiked !== undefined) {
        if (isLiked && !msg.is_liked_by_user) nextCount += 1;
        if (!isLiked && msg.is_liked_by_user) nextCount = Math.max(0, nextCount - 1);
      }
      list[idx] = {
        ...msg,
        is_liked_by_user: isLiked !== undefined ? isLiked : msg.is_liked_by_user,
        likes_count: nextCount,
      };
    },

    clearError: (state) => {
      state.error = null;
    },

    clearChatMessages: (state, action) => {
      const chatId = String(action.payload);
      state.messages[chatId] = [];
      state.pinnedByChat[chatId] = [];
      const chat = state.chats.find((c) => String(c.id) === chatId);
      if (chat) {
        chat.last_message = null;
        chat.unread_count = 0;
      }
    },

    setMessagesForChat: (state, action) => {
      const { chatId, messages } = action.payload;
      state.messages[String(chatId)] = Array.isArray(messages) ? messages : [];
    },

    resetChatState: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchChats.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchChats.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        const incoming = action.payload.map((chat) => {
          const online =
            chat.type === 'private' && chat.other_user_id != null
              ? state.onlineUsers[String(chat.other_user_id)] === 'online' || Boolean(chat.is_online)
              : Boolean(chat.is_online);
          return {
            ...chat,
            is_online: online,
            displayName: chat.name || (chat.type === 'private' ? 'Приватный чат' : 'Групповой чат'),
          };
        });
        sortChatsDesc(incoming);
        state.chats = incoming;
      })
      .addCase(fetchChats.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error?.message || 'Ошибка загрузки чатов';
      })

      .addCase(fetchMessages.pending, (state) => {
        state.messagesLoading = true;
      })
      .addCase(fetchMessages.fulfilled, (state, action) => {
        state.messagesLoading = false;
        const { chatId, messages, prepend, hasMore } = action.payload;
        state.hasMoreByChat[chatId] = hasMore;
        if (prepend && Array.isArray(state.messages[chatId])) {
          const existingIds = new Set(state.messages[chatId].map((m) => String(m.id)));
          const older = messages.filter((m) => !existingIds.has(String(m.id)));
          state.messages[chatId] = [...older, ...state.messages[chatId]];
        } else {
          state.messages[chatId] = messages;
        }
      })
      .addCase(fetchMessages.rejected, (state) => {
        state.messagesLoading = false;
      })

      .addCase(sendMessage.fulfilled, (state, action) => {
        const message = action.payload;
        if (!message?.chat_id) return;
        const chatKey = String(message.chat_id);
        if (!state.messages[chatKey]) state.messages[chatKey] = [];
        if (!state.messages[chatKey].some((m) => String(m.id) === String(message.id))) {
          state.messages[chatKey].push(message);
        }
        const chat = state.chats.find((c) => String(c.id) === chatKey);
        if (chat) {
          chat.last_message = formatLastMessagePreview(message);
          chat.last_message_time = message.created_at;
          chat.last_message_sender_id = message.user_id;
          chat.last_message_type = message.message_type;
          chat.last_message_is_read = false;
          sortChatsDesc(state.chats);
        }
      })

      .addCase(createChat.fulfilled, (state, action) => {
        const chat = action.payload;
        if (!chat?.id) return;
        const idx = state.chats.findIndex((c) => String(c.id) === String(chat.id));
        if (idx !== -1) {
          state.chats[idx] = { ...state.chats[idx], ...chat };
        } else {
          state.chats.unshift({ unread_count: 0, ...chat });
        }
        sortChatsDesc(state.chats);
        state.currentChat = chat;
      });
  },
});

export const {
  setWsConnected,
  setCurrentChat,
  upsertChat,
  removeChat,
  messageReceived,
  messageEdited,
  messageDeleted,
  messageReactionUpdated,
  messagePinnedUpdated,
  setPinnedForChat,
  userTyping,
  userStopTyping,
  setPresenceSnapshot,
  userPresence,
  updateChatsFromWebSocket,
  chatMarkedAsRead,
  markMessageAsRead,
  markAllMessagesAsReadInChat,
  updateMessageReadStatus,
  clearError,
  clearChatMessages,
  setMessagesForChat,
  updateMessageLikeState,
  resetChatState,
} = chatSlice.actions;

export default chatSlice.reducer;
