from typing import Dict, List, Optional, Iterable
from fastapi import WebSocket
import uuid
import logging

logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self):
        self.user_connections: Dict[int, Dict[str, WebSocket]] = {}
        self.connection_user_map: Dict[str, int] = {}

    async def connect(self, websocket: WebSocket, user_id: int) -> str:
        await websocket.accept()

        connection_id = str(uuid.uuid4())

        if user_id not in self.user_connections:
            self.user_connections[user_id] = {}

        self.user_connections[user_id][connection_id] = websocket
        self.connection_user_map[connection_id] = user_id

        logger.info("User %s connected (connection_id=%s)", user_id, connection_id)
        return connection_id

    async def disconnect(self, user_id: int, connection_id: str) -> bool:
        user_connections = self.user_connections.get(user_id)

        if user_connections and connection_id in user_connections:
            ws = user_connections.pop(connection_id, None)
            if ws is not None:
                try:
                    await ws.close()
                except Exception:
                    pass

            if not user_connections:
                self.user_connections.pop(user_id, None)

        self.connection_user_map.pop(connection_id, None)
        logger.info("Connection %s closed for user %s", connection_id, user_id)
        return True

    def get_user_connections(self, user_id: int) -> List[WebSocket]:
        user_connections = self.user_connections.get(user_id, {})
        return list(user_connections.values())

    def is_user_online(self, user_id: int) -> bool:
        return bool(self.user_connections.get(user_id))

    def get_online_user_ids(self) -> List[int]:
        return [uid for uid, conns in self.user_connections.items() if conns]

    async def send_to_user(self, user_id: int, message: dict):
        """Отправить сообщение всем активным вкладкам пользователя, очищая мёртвые сокеты"""
        user_conns = self.user_connections.get(user_id)
        if not user_conns:
            return

        dead_ids: List[str] = []
        for conn_id, connection in list(user_conns.items()):
            try:
                await connection.send_json(message)
            except Exception as e:
                logger.debug("Pruning dead WS %s for user %s: %s", conn_id, user_id, e)
                dead_ids.append(conn_id)

        for conn_id in dead_ids:
            user_conns.pop(conn_id, None)
            self.connection_user_map.pop(conn_id, None)
        if not user_conns:
            self.user_connections.pop(user_id, None)

    async def send_to_chat(self, chat_user_ids: Iterable[int], message: dict, exclude_user_id: Optional[int] = None):
        """Отправить сообщение всем участникам чата (дедуплицировано)"""
        seen = set()
        for user_id in chat_user_ids:
            if user_id == exclude_user_id or user_id in seen:
                continue
            seen.add(user_id)
            await self.send_to_user(user_id, message)

    async def broadcast_to_users(self, user_ids: Iterable[int], message: dict, exclude_user_id: Optional[int] = None):
        """Алиас для рассылки событий рабочих пространств / проектов"""
        await self.send_to_chat(user_ids, message, exclude_user_id=exclude_user_id)


connection_manager = ConnectionManager()
