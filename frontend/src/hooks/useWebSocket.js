import { useEffect, useCallback, useRef, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { websocketService } from '../services/websocket';
import { chatAPI } from '../services/api';
import {
  setWsConnected,
  messageReceived,
  messageEdited,
  messageDeleted,
  messageReactionUpdated,
  messagePinnedUpdated,
  userTyping,
  userStopTyping,
  setPresenceSnapshot,
  userPresence,
  upsertChat,
  removeChat,
  clearChatMessages,
  markMessageAsRead,
  markAllMessagesAsReadInChat,
  updateMessageLikeState,
  fetchChats,
} from '../store/slices/chatSlice';

/**
 * ЕДИНСТВЕННЫЙ глобальный WebSocket-менеджер (вызывается 1 раз в App.jsx).
 * Исключает дублирование обработчиков, синхронизирует чаты, каналы, присутствие,
 * реакции, закрепления, совместную работу в Workspace Studio и уведомления.
 */
export const useGlobalWebSocket = (userId) => {
  const dispatch = useDispatch();
  const currentChatRef = useRef(null);
  const currentUserIdRef = useRef(userId);
  const typingTimersRef = useRef({});

  const currentChat = useSelector((state) => state.chat.currentChat);

  useEffect(() => {
    currentChatRef.current = currentChat;
  }, [currentChat]);

  useEffect(() => {
    currentUserIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      if (websocketService.isConnected()) {
        websocketService.disconnect();
      }
      dispatch(setWsConnected(false));
      return;
    }

    const unsubscribers = [];
    const bind = (event, handler) => {
      unsubscribers.push(websocketService.on(event, handler));
    };

    bind('connected', () => {
      dispatch(setWsConnected(true));
      // Refresh chats after reconnect so nothing missed while offline
      dispatch(fetchChats());
    });

    bind('disconnected', () => {
      dispatch(setWsConnected(false));
    });

    bind('presence_snapshot', (data) => {
      if (Array.isArray(data?.online_user_ids)) {
        dispatch(setPresenceSnapshot(data.online_user_ids));
      }
    });

    bind('user_presence', (data) => {
      if (data?.user_id != null) {
        dispatch(userPresence({ user_id: data.user_id, status: data.status }));
      }
    });

    bind('new_message', (message) => {
      if (!message?.chat_id) return;
      const myUid = currentUserIdRef.current;
      dispatch(messageReceived({ message, currentUserId: myUid }));

      // If this chat is actively open in the visible tab and message is from someone else, persist read state via REST
      const active = currentChatRef.current;
      if (
        active &&
        String(active.id) === String(message.chat_id) &&
        active.type !== 'channel' &&
        String(message.user_id) !== String(myUid) &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible'
      ) {
        chatAPI.markMessageAsRead(message.id).catch(() => {
          websocketService.markMessageAsRead(message.id, message.chat_id);
        });
      }

      // Clear typing indicator for sender who just sent a message
      dispatch(userStopTyping({ user_id: message.user_id, chat_id: message.chat_id }));
    });

    bind('channel_message', (payload) => {
      const msg = payload?.message || payload;
      const channelId = payload?.channel_id || msg?.chat_id;
      if (!msg || !channelId) return;
      dispatch(
        messageReceived({
          message: { ...msg, chat_id: channelId },
          currentUserId: currentUserIdRef.current,
        })
      );
    });

    bind('message_edited', (message) => {
      if (message?.id && message?.chat_id) {
        dispatch(messageEdited(message));
      }
    });

    bind('message_deleted', (data) => {
      if (data?.message_id && data?.chat_id) {
        dispatch(messageDeleted(data));
      }
    });

    bind('message_reaction', (data) => {
      if (data?.message_id && data?.chat_id) {
        dispatch(messageReactionUpdated(data));
      }
    });

    bind('message_pinned', (data) => {
      if (data?.message_id && data?.chat_id) {
        dispatch(messagePinnedUpdated(data));
      }
    });

    bind('message_liked', (data) => {
      if (!data?.message_id || !data?.chat_id) return;
      const isMe = String(data.user_id) === String(currentUserIdRef.current);
      dispatch(
        updateMessageLikeState({
          chatId: data.chat_id,
          messageId: data.message_id,
          isLiked: isMe ? true : undefined,
          likesCount: data.likes_count,
        })
      );
    });

    bind('message_unliked', (data) => {
      if (!data?.message_id || !data?.chat_id) return;
      const isMe = String(data.user_id) === String(currentUserIdRef.current);
      dispatch(
        updateMessageLikeState({
          chatId: data.chat_id,
          messageId: data.message_id,
          isLiked: isMe ? false : undefined,
          likesCount: data.likes_count,
        })
      );
    });

    bind('channel_message_liked', (data) => {
      if (!data?.message_id || !data?.channel_id) return;
      const isMe = String(data.user_id) === String(currentUserIdRef.current);
      dispatch(
        updateMessageLikeState({
          chatId: data.channel_id,
          messageId: data.message_id,
          isLiked: isMe ? true : undefined,
          likesCount: data.likes_count,
        })
      );
    });

    bind('channel_message_unliked', (data) => {
      if (!data?.message_id || !data?.channel_id) return;
      const isMe = String(data.user_id) === String(currentUserIdRef.current);
      dispatch(
        updateMessageLikeState({
          chatId: data.channel_id,
          messageId: data.message_id,
          isLiked: isMe ? false : undefined,
          likesCount: data.likes_count,
        })
      );
    });

    bind('user_typing', (data) => {
      if (!data?.chat_id || data?.user_id == null) return;
      if (String(data.user_id) === String(currentUserIdRef.current)) return;

      dispatch(userTyping(data));
      const key = `${data.chat_id}:${data.user_id}`;
      if (typingTimersRef.current[key]) clearTimeout(typingTimersRef.current[key]);
      // Safety auto-expire after 5s in case remote user disconnects mid-typing
      typingTimersRef.current[key] = setTimeout(() => {
        dispatch(userStopTyping({ chat_id: data.chat_id, user_id: data.user_id }));
        delete typingTimersRef.current[key];
      }, 5000);
    });

    bind('user_stop_typing', (data) => {
      if (!data?.chat_id || data?.user_id == null) return;
      const key = `${data.chat_id}:${data.user_id}`;
      if (typingTimersRef.current[key]) {
        clearTimeout(typingTimersRef.current[key]);
        delete typingTimersRef.current[key];
      }
      dispatch(userStopTyping(data));
    });

    bind('message_read', (data) => {
      if (data?.message_id && data?.user_id != null) {
        dispatch(
          markMessageAsRead({
            messageId: data.message_id,
            userId: data.user_id,
            chatId: data.chat_id,
          })
        );
      }
    });

    bind('messages_read', (data) => {
      if (data?.chat_id && data?.user_id != null) {
        dispatch(
          markAllMessagesAsReadInChat({
            chatId: data.chat_id,
            userId: data.user_id,
            readMessages: data.read_messages,
          })
        );
      }
    });

    bind('chat_created', (chat) => {
      if (chat?.id) dispatch(upsertChat(chat));
    });

    bind('chat_updated', (chat) => {
      if (chat?.id) dispatch(upsertChat(chat));
    });

    bind('chat_deleted', (data) => {
      if (data?.chat_id) dispatch(removeChat(data.chat_id));
    });

    bind('chat_cleared', (data) => {
      if (data?.chat_id) dispatch(clearChatMessages(data.chat_id));
    });

    bind('user_removed_from_chat', (data) => {
      if (data?.chat_id && String(data.removed_user_id) === String(currentUserIdRef.current)) {
        dispatch(removeChat(data.chat_id));
      }
    });

    bind('channel_deleted', (data) => {
      if (data?.channel_id) dispatch(removeChat(data.channel_id));
    });

    // Live Workspace Studio sync (Whiteboard, Wiki Docs, Polls)
    ['workspace_board_updated', 'workspace_board_deleted', 'workspace_doc_updated', 'workspace_doc_deleted', 'workspace_poll_updated'].forEach(
      (evtName) => {
        bind(evtName, (data) => {
          window.dispatchEvent(new CustomEvent('studnet:studio_event', { detail: { event: evtName, data } }));
        });
      }
    );

    // Live Notifications (friends, project invitations, announcements)
    ['friend_notification', 'project_invitation_received', 'project_participant_joined', 'announcement_created', 'application_created', 'application_status_changed'].forEach(
      (evtName) => {
        bind(evtName, (data) => {
          window.dispatchEvent(new CustomEvent('studnet:notification', { detail: { event: evtName, data } }));
        });
      }
    );

    // Connect now!
    websocketService.connect(userId, { resetAttempts: true });

    const handleOnline = () => {
      if (!websocketService.isConnected() && currentUserIdRef.current) {
        websocketService.connect(currentUserIdRef.current, { resetAttempts: true });
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && currentUserIdRef.current) {
        if (!websocketService.isConnected()) {
          websocketService.connect(currentUserIdRef.current, { resetAttempts: true });
        }
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      unsubscribers.forEach((unsub) => unsub());
      Object.values(typingTimersRef.current).forEach(clearTimeout);
      typingTimersRef.current = {};
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [userId, dispatch]);
};

/**
 * Лёгкий хук-аксессор к состоянию и методам WebSocket (БЕЗ создания дублирующих подписок).
 */
export const useWebSocket = () => {
  const isConnected = useSelector((state) => state.chat.wsConnected);

  const sendTyping = useCallback((chatId) => websocketService.sendTyping(chatId), []);
  const sendStopTyping = useCallback((chatId) => websocketService.sendStopTyping(chatId), []);
  const markMessageAsRead = useCallback((messageId, chatId) => websocketService.markMessageAsRead(messageId, chatId), []);
  const markChatAsRead = useCallback((chatId, ids = [], markAll = true) => websocketService.markChatAsRead(chatId, ids, markAll), []);
  const reactMessage = useCallback((messageId, chatId, emoji) => websocketService.reactMessage(messageId, chatId, emoji), []);
  const getPresence = useCallback((userId) => websocketService.getPresence(userId), []);

  return useMemo(
    () => ({
      isConnected,
      sendTyping,
      sendStopTyping,
      markMessageAsRead,
      markChatAsRead,
      reactMessage,
      getPresence,
    }),
    [isConnected, sendTyping, sendStopTyping, markMessageAsRead, markChatAsRead, reactMessage, getPresence]
  );
};
