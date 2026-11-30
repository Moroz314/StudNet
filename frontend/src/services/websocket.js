class WebSocketService {
  constructor() {
    this.socket = null;
    this.eventCallbacks = {};
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 12;
    this.reconnectInterval = 2000;
    this.reconnectDelayMultiplier = 1.5;
    this.maxReconnectDelay = 30000;

    const defaultHost =
      typeof window !== 'undefined' && window.location && window.location.hostname
        ? window.location.hostname
        : '136.234.4.160';
    const defaultProto =
      typeof window !== 'undefined' && window.location && window.location.protocol === 'https:'
        ? 'wss:'
        : 'ws:';

    this.baseURL = import.meta.env.VITE_WS_URL || `${defaultProto}//${defaultHost}:8000`;
    this.isManuallyDisconnecting = false;
    this.currentUserId = null;

    this._reconnectTimer = null;
    this._heartbeatTimer = null;
    this._pongWatchTimer = null;
    this._lastPongAt = 0;
    this.heartbeatIntervalMs = 25000;
    this.pongTimeoutMs = 70000;
  }

  _clearTimers() {
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
    if (this._pongWatchTimer) {
      clearInterval(this._pongWatchTimer);
      this._pongWatchTimer = null;
    }
  }

  _startHeartbeat() {
    this._lastPongAt = Date.now();
    this._heartbeatTimer = setInterval(() => {
      if (this.isConnected()) {
        this.send('ping', { ts: Date.now() });
      }
    }, this.heartbeatIntervalMs);

    this._pongWatchTimer = setInterval(() => {
      if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
      const age = Date.now() - this._lastPongAt;
      if (age > this.pongTimeoutMs) {
        try {
          // Use 4008 (timeout), NOT 4001 (auth error)
          this.socket.close(4008, 'Heartbeat timeout');
        } catch {
          // ignore
        }
      }
    }, 10000);
  }

  connect(userId, { resetAttempts = false } = {}) {
    if (!userId) return;

    const token = localStorage.getItem('token') || localStorage.getItem('access_token');
    if (!token) return;

    if (resetAttempts) {
      this.reconnectAttempts = 0;
    }

    // If switching users, close previous socket cleanly WITHOUT clearing listeners
    if (this.currentUserId && String(this.currentUserId) !== String(userId) && this.socket) {
      this._closeCurrentSocketSilently();
    }

    // Already connected or connecting for this user
    if (
      String(this.currentUserId) === String(userId) &&
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this._clearTimers();
    this.currentUserId = userId;
    this.isManuallyDisconnecting = false;

    try {
      const ua = typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : 'web';
      const wsUrl = `${this.baseURL}/ws?token=${encodeURIComponent(token)}&user_agent=${encodeURIComponent(ua)}`;
      const ws = new WebSocket(wsUrl);
      this.socket = ws;

      ws.onopen = () => {
        if (this.socket !== ws) return;
        this.reconnectAttempts = 0;
        this._clearTimers();
        this._startHeartbeat();
        this.emit('connected', { userId });
      };

      ws.onmessage = (event) => {
        if (this.socket !== ws) return;
        try {
          const message = JSON.parse(event.data);
          this._lastPongAt = Date.now();
          if (message?.event === 'pong') return;

          if (message?.event) {
            this.emit(message.event, message.data);
          } else if (message?.type) {
            // Backend relationship/friend notifications use {"type": "friend_notification", ...}
            this.emit(message.type, message);
          }
        } catch (err) {
          console.error('WS parse error:', err);
        }
      };

      ws.onclose = (event) => {
        if (this.socket !== ws) return;
        this._clearTimers();
        this.socket = null;
        this.emit('disconnected', { code: event.code, reason: event.reason });

        // Stop reconnecting on manual disconnect or explicit auth failures (4000/4001)
        if (this.isManuallyDisconnecting || event.code === 4000 || event.code === 4001 || event.code === 1000) {
          return;
        }

        if (this.reconnectAttempts < this.maxReconnectAttempts) {
          this.reconnectAttempts += 1;
          const delay = Math.min(
            this.maxReconnectDelay,
            Math.round(this.reconnectInterval * Math.pow(this.reconnectDelayMultiplier, this.reconnectAttempts - 1))
          );
          this._reconnectTimer = setTimeout(() => {
            if (!this.isManuallyDisconnecting && this.currentUserId) {
              this.connect(this.currentUserId);
            }
          }, delay);
        } else {
          this.emit('reconnect_failed', { attempts: this.reconnectAttempts });
        }
      };

      ws.onerror = () => {
        // onclose will handle cleanup and backoff reconnect
      };
    } catch (err) {
      console.error('Failed to create WebSocket:', err);
    }
  }

  _closeCurrentSocketSilently() {
    this._clearTimers();
    const oldSocket = this.socket;
    this.socket = null;
    if (oldSocket) {
      oldSocket.onopen = null;
      oldSocket.onmessage = null;
      oldSocket.onclose = null;
      oldSocket.onerror = null;
      try {
        if (oldSocket.readyState === WebSocket.OPEN || oldSocket.readyState === WebSocket.CONNECTING) {
          oldSocket.close(1000, 'Switching user');
        }
      } catch {
        // ignore
      }
    }
  }

  disconnect() {
    this.isManuallyDisconnecting = true;
    this.currentUserId = null;
    this.reconnectAttempts = 0;
    this._closeCurrentSocketSilently();
    // NEVER wipe this.eventCallbacks here — listeners are managed via on()/off()
    this.emit('disconnected', { code: 1000, reason: 'Client disconnect' });
  }

  send(event, data = {}) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      try {
        this.socket.send(JSON.stringify({ event, data }));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  sendTyping(chatId) {
    return this.send('user_typing', { chat_id: String(chatId) });
  }

  sendStopTyping(chatId) {
    return this.send('user_stop_typing', { chat_id: String(chatId) });
  }

  markMessageAsRead(messageId, chatId) {
    return this.send('message_read', { message_id: Number(messageId), chat_id: String(chatId) });
  }

  markChatAsRead(chatId, messageIds = [], markAll = true) {
    return this.send('messages_read', {
      chat_id: String(chatId),
      messages_read: messageIds,
      mark_all: markAll,
    });
  }

  likeMessage(messageId, chatId) {
    return this.send('like_message', { message_id: Number(messageId), chat_id: String(chatId) });
  }

  unlikeMessage(messageId, chatId) {
    return this.send('unlike_message', { message_id: Number(messageId), chat_id: String(chatId) });
  }

  reactMessage(messageId, chatId, emoji) {
    return this.send('react_message', {
      message_id: Number(messageId),
      chat_id: String(chatId),
      emoji,
    });
  }

  getPresence(userId) {
    return this.send('get_presence', { user_id: Number(userId) });
  }

  on(event, callback) {
    if (!this.eventCallbacks[event]) {
      this.eventCallbacks[event] = [];
    }
    if (!this.eventCallbacks[event].includes(callback)) {
      this.eventCallbacks[event].push(callback);
    }
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (!this.eventCallbacks[event]) return;
    this.eventCallbacks[event] = this.eventCallbacks[event].filter((cb) => cb !== callback);
  }

  emit(event, data) {
    const callbacks = this.eventCallbacks[event];
    if (!callbacks || callbacks.length === 0) return;
    // Iterate snapshot so unsubscribe inside callback is safe
    [...callbacks].forEach((cb) => {
      try {
        cb(data);
      } catch (err) {
        console.error(`WS handler error for "${event}":`, err);
      }
    });
  }

  isConnected() {
    return Boolean(this.socket && this.socket.readyState === WebSocket.OPEN);
  }
}

export const websocketService = new WebSocketService();
