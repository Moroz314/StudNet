import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchChats,
  fetchMessages,
  sendMessage as sendMessageThunk,
  setCurrentChat,
  messageReceived,
  messageEdited,
  messageDeleted,
  messageReactionUpdated,
  messagePinnedUpdated,
  setPinnedForChat,
  chatMarkedAsRead,
  setMessagesForChat,
} from '../store/slices/chatSlice';
import { useWebSocket } from './useWebSocket';
import { chatAPI, channelAPI } from '../services/api';

export const useChat = () => {
  const dispatch = useDispatch();
  const ws = useWebSocket();
  const wsRef = useRef(ws);
  wsRef.current = ws;
  const {
    chats,
    currentChat,
    messages,
    hasMoreByChat,
    pinnedByChat,
    typingUsers,
    onlineUsers,
    loading,
    messagesLoading,
    error,
  } = useSelector((state) => state.chat);
  const { profile } = useSelector((state) => state.profile);
  const typingStopTimerRef = useRef(null);
  const currentChatTypeRef = useRef(currentChat?.type);
  currentChatTypeRef.current = currentChat?.type;

  const getCurrentUserId = useCallback(() => {
    return profile?.user_id || profile?.id || null;
  }, [profile]);

  const loadChats = useCallback(() => {
    return dispatch(fetchChats());
  }, [dispatch]);

  const loadMessages = useCallback(
    async (chatId, limit = 50, offset = 0, chatType = null, prepend = false) => {
      if (!chatId) return;
      const effectiveType = chatType || currentChatTypeRef.current;
      if (effectiveType === 'channel') {
        try {
          const response = await channelAPI.getMessages(chatId, limit, offset);
          const raw = response.data?.messages || response.data || [];
          const ordered = [...raw].sort(
            (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
          );
          dispatch(setMessagesForChat({ chatId, messages: ordered }));
        } catch (err) {
          console.error('Failed to load channel messages:', err);
        }
        return;
      }

      dispatch(fetchMessages({ chatId, limit, offset, prepend }));

      // Also fetch server-persisted pinned messages on initial load
      if (!prepend && offset === 0) {
        try {
          const pinnedResp = await chatAPI.getPinnedMessages(chatId);
          dispatch(setPinnedForChat({ chatId, pinned: pinnedResp.data || [] }));
        } catch {
          // ignore if unavailable
        }
      }
    },
    [dispatch]
  );

  const selectChat = useCallback(
    (chat) => {
      dispatch(setCurrentChat(chat));
      if (!chat?.id) return;

      if (chat.type !== 'channel') {
        dispatch(chatMarkedAsRead({ chat_id: chat.id }));
        // Always persist via REST API so DB read_by updates reliably across page reloads
        chatAPI.markChatAsRead(chat.id, [], true).catch(() => {
          if (wsRef.current.isConnected) {
            wsRef.current.markChatAsRead(chat.id, [], true);
          }
        });
      }
    },
    [dispatch]
  );

  const sendMessage = useCallback(
    async (content, replyToMessageId = null, targetChat = null) => {
      const chat = targetChat || currentChat;
      if (!chat?.id || !content?.trim()) return null;

      const userId = getCurrentUserId();
      if (!userId) return null;

      if (chat.type === 'channel') {
        const resp = await channelAPI.sendTextMessage(chat.id, content.trim());
        const sent = resp.data;
        if (sent) {
          dispatch(messageReceived({ message: { ...sent, chat_id: chat.id }, currentUserId: userId }));
        }
        return sent;
      }

      return dispatch(
        sendMessageThunk({
          chatId: chat.id,
          content: content.trim(),
          userId,
          replyToMessageId,
        })
      ).unwrap();
    },
    [dispatch, currentChat, getCurrentUserId]
  );

  const editMessage = useCallback(
    async (messageId, newContent) => {
      if (!currentChat?.id || !messageId || !newContent?.trim()) return null;
      const resp = await chatAPI.editMessage(currentChat.id, messageId, newContent.trim());
      if (resp.data) {
        dispatch(messageEdited(resp.data));
      }
      return resp.data;
    },
    [currentChat?.id, dispatch]
  );

  const deleteMessage = useCallback(
    async (messageId) => {
      if (!currentChat?.id || !messageId) return false;
      await chatAPI.deleteMessage(currentChat.id, messageId);
      dispatch(messageDeleted({ message_id: messageId, chat_id: currentChat.id }));
      return true;
    },
    [currentChat?.id, dispatch]
  );

  const forwardMessages = useCallback(
    async (messageIds, targetChatIds) => {
      if (!currentChat?.id || !messageIds?.length || !targetChatIds?.length) return null;
      const resp = await chatAPI.forwardMessages(currentChat.id, {
        message_ids: messageIds,
        target_chat_ids: targetChatIds,
        include_original_info: true,
      });
      return resp.data;
    },
    [currentChat?.id]
  );

  const toggleReaction = useCallback(
    async (messageId, emoji) => {
      if (!currentChat?.id || !messageId || !emoji) return null;
      const resp = await chatAPI.toggleReaction(currentChat.id, messageId, emoji);
      if (resp.data) {
        dispatch(
          messageReactionUpdated({
            chat_id: currentChat.id,
            message_id: messageId,
            reactions: resp.data.reactions,
          })
        );
      }
      return resp.data;
    },
    [currentChat?.id, dispatch]
  );

  const togglePinMessage = useCallback(
    async (message) => {
      if (!currentChat?.id || !message?.id) return null;
      const nextPin = !message.is_pinned;
      const resp = nextPin
        ? await chatAPI.pinMessage(currentChat.id, message.id)
        : await chatAPI.unpinMessage(currentChat.id, message.id);
      if (resp.data) {
        dispatch(
          messagePinnedUpdated({
            chat_id: currentChat.id,
            message_id: message.id,
            is_pinned: nextPin,
            pinned_by: nextPin ? getCurrentUserId() : null,
            message: resp.data,
          })
        );
      }
      return resp.data;
    },
    [currentChat?.id, dispatch, getCurrentUserId]
  );

  const handleTyping = useCallback(
    (isTyping) => {
      if (!currentChat?.id || currentChat.type === 'channel' || !wsRef.current.isConnected) return;
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      if (isTyping) {
        wsRef.current.sendTyping(currentChat.id);
        typingStopTimerRef.current = setTimeout(() => {
          wsRef.current.sendStopTyping(currentChat.id);
        }, 2500);
      } else {
        wsRef.current.sendStopTyping(currentChat.id);
      }
    },
    [currentChat?.id, currentChat?.type]
  );

  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    };
  }, []);

  const markChatAsRead = useCallback(
    (chatId) => {
      if (!chatId) return;
      dispatch(chatMarkedAsRead({ chat_id: chatId }));
      chatAPI.markChatAsRead(chatId, [], true).catch(() => {
        if (wsRef.current.isConnected) {
          wsRef.current.markChatAsRead(chatId, [], true);
        }
      });
    },
    [dispatch]
  );

  return {
    chats,
    currentChat,
    messages,
    hasMoreByChat,
    pinnedByChat,
    typingUsers,
    onlineUsers,
    profile,
    isLoading: loading,
    messagesLoading,
    error,
    isWebSocketConnected: ws.isConnected,
    getCurrentUserId,
    loadChats,
    loadMessages,
    selectChat,
    sendMessage,
    editMessage,
    deleteMessage,
    forwardMessages,
    toggleReaction,
    togglePinMessage,
    handleTyping,
    markChatAsRead,
    markMessageAsRead: ws.markMessageAsRead,
  };
};
