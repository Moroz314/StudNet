from fastapi import WebSocket, WebSocketDisconnect, HTTPException, Depends, status, UploadFile
from ..chat.schemas import *
from ...database.models import *
from ...database.core import get_db, SessionLocal
from ...database.repositories.user.chat import ChatRepository
from ...database.repositories.files import FileRepository
from ...database.redis.redis_presence import RedisPresence, UserStatus
from ...files.service import FileService
from ...files.schemas import FileType as GlobalFileType
from typing import Dict, List, Optional, Set
from datetime import datetime, UTC
from uuid import UUID
from ...websockets.connection import connection_manager
from ...users.auth.service.utils import verify_token
from sqlalchemy.orm import Session
import logging

logger = logging.getLogger(__name__)

AVATAR_URL_EXPIRY = 86400  # 24 часа
MEDIA_URL_EXPIRY = 3600  # 1 час


def build_chat_service(db: Session, user_id: int) -> "ChatService":
    chat_repo = ChatRepository(db)
    file_repo = FileRepository(db)
    presence_service = RedisPresence()
    file_service = FileService(session=db)

    return ChatService(
        chat_repo=chat_repo,
        file_repo=file_repo,
        presence_service=presence_service,
        file_service=file_service,
        user_id=user_id,
    )


def get_chat_service(
        db: Session = Depends(get_db),
        user_id: int = Depends(verify_token),
):
    return build_chat_service(db, user_id)


async def handle_ws_connection(websocket: WebSocket, user_id: int, device_info: dict = None):
    """
    Масштабируемый WebSocket-обработчик БЕЗ удержания DB-сессии на всё время жизни сокета.
    Открывает короткую SessionLocal() только на момент обработки конкретного события.
    """
    presence_service = RedisPresence()
    connection_id = await connection_manager.connect(websocket, user_id)

    try:
        await presence_service.user_connected(
            user_id=user_id,
            connection_id=str(connection_id),
            device_info=device_info
        )
    except Exception as exc:
        logger.warning("Redis presence connect error for user %s: %s", user_id, exc)

    # Сразу отправляем актуальный снимок онлайн-пользователей
    await connection_manager.send_to_user(user_id, {
        "event": "presence_snapshot",
        "data": {
            "online_user_ids": connection_manager.get_online_user_ids(),
            "timestamp": datetime.now(UTC).isoformat(),
        }
    })

    # Уведомляем контакты о переходе в онлайн (короткая DB-сессия)
    db_conn = SessionLocal()
    try:
        svc = build_chat_service(db_conn, user_id)
        await svc._notify_presence_change(user_id, UserStatus.ONLINE)
    except Exception as exc:
        logger.warning("Presence online broadcast error for user %s: %s", user_id, exc)
    finally:
        db_conn.close()

    try:
        while True:
            data = await websocket.receive_json()
            event_type = data.get("event")
            event_data = data.get("data") or {}

            # Быстрые события без обращения к БД
            if event_type == "ping":
                await connection_manager.send_to_user(user_id, {
                    "event": "pong",
                    "data": event_data,
                })
                continue

            if event_type == "subscribe_to_chats":
                await connection_manager.send_to_user(user_id, {
                    "event": "presence_snapshot",
                    "data": {
                        "online_user_ids": connection_manager.get_online_user_ids(),
                        "timestamp": datetime.now(UTC).isoformat(),
                    }
                })
                continue

            if event_type == "get_presence":
                target_user_id = event_data.get("user_id")
                if target_user_id is not None:
                    target_uid = int(target_user_id)
                    is_online = connection_manager.is_user_online(target_uid)
                    redis_presence = None
                    try:
                        redis_presence = await presence_service.get_user_presence_data(target_uid)
                    except Exception:
                        redis_presence = None
                    await connection_manager.send_to_user(user_id, {
                        "event": "user_presence",
                        "data": {
                            "user_id": target_uid,
                            "status": "online" if is_online else "offline",
                            "last_seen": redis_presence.get("last_seen") if isinstance(redis_presence, dict) else None,
                            "timestamp": datetime.now(UTC).isoformat(),
                        }
                    })
                continue

            # События, требующие БД — короткая изолированная сессия
            db_event = SessionLocal()
            try:
                svc = build_chat_service(db_event, user_id)
                await svc._handle_ws_event(user_id, data)
            except Exception as exc:
                try:
                    db_event.rollback()
                except Exception:
                    pass
                await connection_manager.send_to_user(user_id, {
                    "event": "error",
                    "data": {"message": str(exc)}
                })
            finally:
                db_event.close()

    except WebSocketDisconnect:
        logger.info("WebSocket disconnected for user %s", user_id)
    except Exception as e:
        logger.debug("WebSocket closed for user %s: %s", user_id, e)
    finally:
        await connection_manager.disconnect(user_id, connection_id)
        try:
            await presence_service.user_disconnected(connection_id)
        except Exception:
            pass

        if not connection_manager.is_user_online(user_id):
            try:
                await presence_service.set_user_offline(user_id)
            except Exception:
                pass
            db_disc = SessionLocal()
            try:
                svc = build_chat_service(db_disc, user_id)
                await svc._notify_presence_change(user_id, UserStatus.OFFLINE)
            except Exception:
                pass
            finally:
                db_disc.close()


class ChatService:
    def __init__(
            self,
            chat_repo: ChatRepository,
            file_repo: FileRepository,
            presence_service: RedisPresence,
            file_service: FileService,
            user_id: int
    ):
        self.file_service = file_service
        self.presence_service = presence_service
        self.chat_repo = chat_repo
        self.file_repo = file_repo
        self.user_id = user_id

    async def _get_avatar_url(self, avatar_file: Optional[FileMetadata]) -> Optional[str]:
        """Получение URL аватара через FileService"""
        if not avatar_file:
            return None
        try:
            return await self.file_service.get_file_url(
                file_id=avatar_file.id,
                user_id=self.user_id,
                expires_in=AVATAR_URL_EXPIRY
            )
        except Exception:
            return None

    async def _get_media_urls_batch(self, file_ids: List[UUID]) -> Dict[UUID, str]:
        """Получение URL для медиа-файлов batch-запросом"""
        if not file_ids:
            return {}
        return await self.file_service.get_file_urls_batch(
            file_ids=file_ids,
            user_id=self.user_id,
            expires_in=MEDIA_URL_EXPIRY
        )

    def _assert_can_write_in_chat(self, sender_id: int, chat_id: UUID) -> ChatParticipant:
        """Проверить участие и запретить обычным подписчикам писать в каналы"""
        participant = self.chat_repo.get_participant_info(sender_id, chat_id)
        if not participant:
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")
        if participant.chat and participant.chat.type == ChatRoomType.CHANNEL.value:
            if participant.role not in (UserRole.OWNER.value, UserRole.ADMIN.value):
                raise HTTPException(status_code=403, detail="Писать в канал могут только администраторы проекта")
        return participant

    # ============ REST ENDPOINTS ДЛЯ ОТПРАВКИ СООБЩЕНИЙ ============

    async def send_text_message_rest(self, message_data: MessageSend, sender_id: int) -> MessageDTO:
        """Отправить текстовое сообщение и разослать по WebSocket."""
        chat_id = message_data.chat_id
        self._assert_can_write_in_chat(sender_id, chat_id)

        content = (message_data.content or "").strip()
        if not content:
            raise HTTPException(status_code=400, detail="Сообщение не может быть пустым")

        message_dict = {
            "chat_id": chat_id,
            "user_id": sender_id,
            "content": content,
            "message_type": message_data.message_type.value if hasattr(message_data.message_type, 'value') else (message_data.message_type or MessageType.TEXT.value),
        }

        await self._process_message_references(message_dict, message_data, sender_id, chat_id)
        saved_message = self.chat_repo.message.save_message(message_dict)
        full_message = self.chat_repo.message.get_message_full(saved_message.id) or saved_message
        message_dto = await self._create_message_dto(full_message, sender_id)

        await self._notify_new_message(message_dto, chat_id, sender_id)
        return message_dto

    async def send_media_message_rest(
            self,
            chat_id: UUID,
            sender_id: int,
            files: List[UploadFile],
            caption: Optional[str] = None,
            reply_to_message_id: Optional[int] = None
    ) -> MessageDTO:
        """Отправить медиа-сообщение (фото, видео, аудио, файлы) в чат."""
        self._assert_can_write_in_chat(sender_id, chat_id)

        file_ids = []
        for file in files:
            upload_result = await self.file_service.upload_file(
                file=file,
                file_type=GlobalFileType.MESSAGE_ATTACHMENT,
                user_id=sender_id,
                metadata={
                    "chat_id": str(chat_id),
                    "sender_id": str(sender_id)
                },
                public=False
            )
            file_ids.append(upload_result.file_id)

        message_dict = {
            "chat_id": chat_id,
            "user_id": sender_id,
            "content": (caption or "").strip(),
            "message_type": MessageType.MEDIA.value,
        }

        if reply_to_message_id:
            await self._validate_reply_message(reply_to_message_id, chat_id, sender_id)
            message_dict.update({
                "reply_to_message_id": reply_to_message_id,
                "message_type": MessageType.REPLY.value
            })

        saved_message = self.chat_repo.message.save_media_message(message_dict, file_ids)
        full_message = self.chat_repo.message.get_message_full(saved_message.id) or saved_message
        message_dto = await self._create_message_dto(full_message, sender_id)

        await self._notify_new_message(message_dto, chat_id, sender_id)
        return message_dto

    async def send_voice_message_rest(
            self,
            chat_id: UUID,
            sender_id: int,
            file: UploadFile,
            duration: int = 0,
            reply_to_message_id: Optional[int] = None
    ) -> MessageDTO:
        """Отправить голосовое сообщение в чат (Telegram/WhatsApp style)."""
        self._assert_can_write_in_chat(sender_id, chat_id)

        upload_result = await self.file_service.upload_file(
            file=file,
            file_type=GlobalFileType.MESSAGE_ATTACHMENT,
            user_id=sender_id,
            metadata={
                "chat_id": str(chat_id),
                "sender_id": str(sender_id),
                "voice": "true",
                "duration": str(duration),
            },
            public=False
        )

        message_dict = {
            "chat_id": chat_id,
            "user_id": sender_id,
            "content": "",
            "message_type": MessageType.VOICE.value,
            "voice_duration": max(0, int(duration or 0)),
        }

        if reply_to_message_id:
            await self._validate_reply_message(reply_to_message_id, chat_id, sender_id)
            message_dict["reply_to_message_id"] = reply_to_message_id

        saved_message = self.chat_repo.message.save_media_message(message_dict, [upload_result.file_id])
        full_message = self.chat_repo.message.get_message_full(saved_message.id) or saved_message
        message_dto = await self._create_message_dto(full_message, sender_id)

        await self._notify_new_message(message_dto, chat_id, sender_id)
        return message_dto

    async def forward_messages_rest(self, forward_data: ForwardRequest, sender_id: int) -> Dict:
        return await self.forward_messages(forward_data, sender_id)

    # ============ WEBSOCKET HANDLER (Legacy wrapper + event dispatcher) ============

    async def handle_ws(self, websocket: WebSocket, user_id: int, device_info: dict = None):
        await handle_ws_connection(websocket, user_id, device_info)

    async def _handle_ws_event(self, user_id: int, data: dict):
        event_type = data.get("event")
        event_data = data.get("data") or {}

        if event_type == "user_typing":
            chat_id = UUID(str(event_data.get("chat_id")))
            await self.handle_user_typing(user_id, chat_id, True)

        elif event_type == "user_stop_typing":
            chat_id = UUID(str(event_data.get("chat_id")))
            await self.handle_user_typing(user_id, chat_id, False)

        elif event_type == "message_read":
            message_id = int(event_data.get("message_id"))
            chat_id = UUID(str(event_data.get("chat_id")))
            await self.handle_message_read(user_id, message_id, chat_id)

        elif event_type == "messages_read":
            chat_id = UUID(str(event_data.get("chat_id")))
            messages_read = event_data.get("messages_read", [])
            mark_all = event_data.get("mark_all", False)
            await self.mark_chat_messages_as_read(user_id, chat_id, messages_read, mark_all)

        elif event_type == "like_message":
            message_id = int(event_data.get("message_id"))
            chat_id = UUID(str(event_data.get("chat_id")))
            await self.like_message(user_id, message_id, chat_id)

        elif event_type == "unlike_message":
            message_id = int(event_data.get("message_id"))
            chat_id = UUID(str(event_data.get("chat_id")))
            await self.unlike_message(user_id, message_id, chat_id)

        elif event_type == "react_message":
            message_id = int(event_data.get("message_id"))
            chat_id = UUID(str(event_data.get("chat_id")))
            emoji = str(event_data.get("emoji") or "").strip()
            if emoji:
                await self.toggle_reaction(user_id, message_id, chat_id, emoji)

    # ============ РЕАКЦИИ, ЛАЙКИ И ЗАКРЕПЛЕНИЯ ============

    async def toggle_reaction(self, user_id: int, message_id: int, chat_id: UUID, emoji: str) -> Dict:
        """Переключить эмодзи-реакцию на сообщении"""
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")

        message = self.chat_repo.message.get_message_by_id(message_id)
        if not message or message.chat_id != chat_id:
            raise HTTPException(status_code=404, detail="Сообщение не найдено")

        reactions = self.chat_repo.message.toggle_reaction(message_id, user_id, emoji)
        chat_participants_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
        ws_message = {
            "event": "message_reaction",
            "data": {
                "message_id": message_id,
                "chat_id": str(chat_id),
                "user_id": user_id,
                "emoji": emoji,
                "reactions": reactions or {},
                "timestamp": datetime.now(UTC).isoformat()
            }
        }
        await connection_manager.send_to_chat(chat_participants_ids, ws_message)
        return {
            "message_id": message_id,
            "chat_id": str(chat_id),
            "reactions": reactions or {},
        }

    async def set_pin_state(self, user_id: int, message_id: int, chat_id: UUID, is_pinned: bool) -> MessageDTO:
        """Закрепить / открепить сообщение"""
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")

        updated = self.chat_repo.message.set_pin_state(message_id, chat_id, user_id, is_pinned)
        if not updated:
            raise HTTPException(status_code=404, detail="Сообщение не найдено")

        full_msg = self.chat_repo.message.get_message_full(message_id) or updated
        dto = await self._create_message_dto(full_msg, user_id)

        chat_participants_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
        await connection_manager.send_to_chat(chat_participants_ids, {
            "event": "message_pinned",
            "data": {
                "chat_id": str(chat_id),
                "message_id": message_id,
                "is_pinned": is_pinned,
                "pinned_by": user_id if is_pinned else None,
                "message": dto.model_dump(mode="json"),
                "timestamp": datetime.now(UTC).isoformat(),
            }
        })
        return dto

    async def get_pinned_messages(self, user_id: int, chat_id: UUID) -> List[MessageDTO]:
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")
        pinned = self.chat_repo.message.get_pinned_messages(chat_id)
        return [await self._create_message_dto(m, user_id) for m in pinned]

    async def like_message(self, user_id: int, message_id: int, chat_id: UUID) -> Dict:
        """Поставить лайк сообщению"""
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")

        message = self.chat_repo.message.get_message_by_id(message_id)
        if not message or message.chat_id != chat_id:
            raise HTTPException(status_code=404, detail="Сообщение не найдено")

        success = self.chat_repo.message.add_like(message_id, user_id)
        updated_message = self.chat_repo.message.get_message_by_id(message_id)
        likes_count = updated_message.likes_count if updated_message else 0

        if success:
            chat_participants_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
            ws_message = {
                "event": "message_liked",
                "data": {
                    "message_id": message_id,
                    "chat_id": str(chat_id),
                    "user_id": user_id,
                    "likes_count": likes_count,
                    "timestamp": datetime.now(UTC).isoformat()
                }
            }
            await connection_manager.send_to_chat(chat_participants_ids, ws_message)

        return {
            "message_id": message_id,
            "likes_count": likes_count,
            "liked": True
        }

    async def unlike_message(self, user_id: int, message_id: int, chat_id: UUID) -> Dict:
        """Убрать лайк с сообщения"""
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")

        message = self.chat_repo.message.get_message_by_id(message_id)
        if not message or message.chat_id != chat_id:
            raise HTTPException(status_code=404, detail="Сообщение не найдено")

        success = self.chat_repo.message.remove_like(message_id, user_id)
        updated_message = self.chat_repo.message.get_message_by_id(message_id)
        likes_count = updated_message.likes_count if updated_message else 0

        if success:
            chat_participants_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
            ws_message = {
                "event": "message_unliked",
                "data": {
                    "message_id": message_id,
                    "chat_id": str(chat_id),
                    "user_id": user_id,
                    "likes_count": likes_count,
                    "timestamp": datetime.now(UTC).isoformat()
                }
            }
            await connection_manager.send_to_chat(chat_participants_ids, ws_message)

        return {
            "message_id": message_id,
            "likes_count": likes_count,
            "liked": False
        }

    # ============ ВСПОМОГАТЕЛЬНЫЕ МЕТОДЫ ============

    async def _process_message_references(self, message_dict: dict, message_data: MessageSend,
                                          sender_id: int, chat_id: UUID):
        if message_data.reply_to_message_id:
            original_message = self.chat_repo.message.get_message_by_id(message_data.reply_to_message_id)
            if not original_message:
                raise HTTPException(status_code=404, detail="Сообщение для ответа не найдено")
            if original_message.chat_id != chat_id:
                raise HTTPException(status_code=400, detail="Нельзя отвечать на сообщение из другого чата")
            if not self.chat_repo.is_user_in_chat(sender_id, original_message.chat_id):
                raise HTTPException(status_code=403, detail="Нет доступа к оригинальному сообщению")

            message_dict.update({
                "reply_to_message_id": original_message.id,
                "message_type": MessageType.REPLY.value
            })

        elif message_data.forward_message_id:
            original_message = self.chat_repo.message.get_message_by_id(message_data.forward_message_id)
            if not original_message:
                raise HTTPException(status_code=404, detail="Сообщение для пересылки не найдено")
            if original_message.chat.type != ChatRoomType.CHANNEL.value:
                if not self.chat_repo.is_user_in_chat(sender_id, original_message.chat_id):
                    raise HTTPException(status_code=403, detail="Нет доступа к оригинальному сообщению")

            message_dict.update({
                "is_forwarded": True,
                "original_message_id": original_message.id,
                "forwarded_at": datetime.now(UTC),
                "message_type": MessageType.FORWARD.value,
            })

    async def _validate_reply_message(self, reply_to_message_id: int, chat_id: UUID, user_id: int):
        original_message = self.chat_repo.message.get_message_by_id(reply_to_message_id)
        if not original_message:
            raise HTTPException(status_code=404, detail="Сообщение для ответа не найдено")
        if original_message.chat_id != chat_id:
            raise HTTPException(status_code=400, detail="Нельзя отвечать на сообщение из другого чата")
        if not self.chat_repo.is_user_in_chat(user_id, original_message.chat_id):
            raise HTTPException(status_code=403, detail="Нет доступа к оригинальному сообщению")

    async def _notify_new_message(self, message_dto: MessageDTO, chat_id: UUID, sender_id: int):
        chat_participants_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
        ws_message = {
            "event": "new_message",
            "data": message_dto.model_dump(mode="json")
        }
        await connection_manager.send_to_chat(
            chat_participants_ids,
            ws_message,
            exclude_user_id=sender_id
        )

    async def send_text_message(self, message_data: MessageSend, sender_id: int) -> MessageDTO:
        return await self.send_text_message_rest(message_data, sender_id)

    async def forward_messages(self, forward_data: ForwardRequest, sender_id: int) -> Dict:
        """Пересылка нескольких сообщений (включая медиа-вложения)"""
        messages_to_forward = self.chat_repo.message.get_messages_full(forward_data.message_ids)
        if not messages_to_forward:
            raise HTTPException(status_code=404, detail="Сообщения для пересылки не найдены")

        results = []
        forwarded_message_ids_by_chat: Dict[UUID, List[int]] = {}

        for target_chat_id in forward_data.target_chat_ids:
            participant = self.chat_repo.get_participant_info(sender_id, target_chat_id)
            if not participant:
                continue
            if participant.chat and participant.chat.type == ChatRoomType.CHANNEL.value:
                if participant.role not in (UserRole.OWNER.value, UserRole.ADMIN.value):
                    continue

            forwarded_message_ids_by_chat[target_chat_id] = []

            for original_message in messages_to_forward:
                if original_message.chat and original_message.chat.type != ChatRoomType.CHANNEL.value:
                    if not self.chat_repo.is_user_in_chat(sender_id, original_message.chat_id):
                        continue

                orig_media = self.chat_repo.message.get_message_media(original_message.id)
                orig_file_ids = [m.id for m in orig_media]

                message_dict = {
                    "chat_id": target_chat_id,
                    "user_id": sender_id,
                    "content": original_message.content,
                    "message_type": MessageType.FORWARD.value,
                    "is_forwarded": True,
                    "original_message_id": original_message.id,
                    "forwarded_at": datetime.now(UTC),
                    "voice_duration": original_message.voice_duration,
                }

                if orig_file_ids:
                    saved_message = self.chat_repo.message.save_media_message(message_dict, orig_file_ids)
                else:
                    saved_message = self.chat_repo.message.save_message(message_dict)

                forwarded_message_ids_by_chat[target_chat_id].append(saved_message.id)
                results.append({
                    "original_message_id": original_message.id,
                    "target_chat_id": target_chat_id,
                    "forwarded_message_id": saved_message.id,
                    "status": "forwarded"
                })

        for target_chat_id, message_ids in forwarded_message_ids_by_chat.items():
            if not message_ids:
                continue
            full_messages = self.chat_repo.message.get_messages_full(message_ids)
            for message in full_messages:
                message_dto = await self._create_message_dto(message, sender_id)
                await self._notify_new_message(message_dto, target_chat_id, sender_id)

        return {
            "results": results,
            "total_forwarded": len(results)
        }

    async def edit_message(self, message_id: int, user_id: int, new_content: str, chat_id: Optional[UUID] = None) -> MessageDTO:
        """Редактирование сообщения"""
        existing = self.chat_repo.message.get_message_by_id(message_id)
        if not existing or (chat_id and existing.chat_id != chat_id):
            raise HTTPException(status_code=404, detail="Сообщение не найдено")

        edited_message = self.chat_repo.message.edit_message(message_id, new_content.strip(), user_id)
        if not edited_message:
            raise HTTPException(status_code=403, detail="У вас нет прав для редактирования этого сообщения")

        full_message = self.chat_repo.message.get_message_full(edited_message.id) or edited_message
        message_dto = await self._create_message_dto(full_message, user_id)

        chat_participants_ids = self.chat_repo.get_chat_participant_user_ids(full_message.chat_id)
        # Не отдаём приватный is_liked_by_user/read_by редактора остальным участникам
        broadcast_payload = message_dto.model_dump(mode="json")
        broadcast_payload.pop("is_liked_by_user", None)
        ws_message = {
            "event": "message_edited",
            "data": broadcast_payload
        }
        await connection_manager.send_to_chat(chat_participants_ids, ws_message)
        return message_dto

    async def delete_message(self, message_id: int, user_id: int, chat_id: Optional[UUID] = None) -> bool:
        """Удаление сообщения (автор или админ/владелец чата)"""
        existing = self.chat_repo.message.get_message_by_id(message_id)
        if not existing or (chat_id and existing.chat_id != chat_id):
            raise HTTPException(status_code=404, detail="Сообщение не найдено")

        participant = self.chat_repo.get_participant_info(user_id, existing.chat_id)
        allow_admin = bool(participant and participant.role in (UserRole.OWNER.value, UserRole.ADMIN.value))

        success, deleted_chat_id = self.chat_repo.message.delete_message(message_id, user_id, allow_admin=allow_admin)
        if not success or not deleted_chat_id:
            raise HTTPException(status_code=403, detail="У вас нет прав для удаления этого сообщения")

        chat_participants_ids = self.chat_repo.get_chat_participant_user_ids(deleted_chat_id)
        ws_message = {
            "event": "message_deleted",
            "data": {
                "message_id": message_id,
                "chat_id": str(deleted_chat_id),
                "user_id": user_id,
                "timestamp": datetime.now(UTC).isoformat()
            }
        }
        await connection_manager.send_to_chat(chat_participants_ids, ws_message)
        return True

    async def clear_chat_history(self, user_id: int, chat_id: UUID) -> Dict:
        """Очистить историю сообщений в чате"""
        participant = self.chat_repo.get_participant_info(user_id, chat_id)
        if not participant:
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")

        if participant.chat and participant.chat.type != ChatRoomType.PRIVATE.value:
            if participant.role not in (UserRole.OWNER.value, UserRole.ADMIN.value):
                raise HTTPException(status_code=403, detail="Очищать историю группы могут только администраторы")

        deleted_count = self.chat_repo.message.clear_chat_messages(chat_id)
        chat_participants_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
        await connection_manager.send_to_chat(chat_participants_ids, {
            "event": "chat_cleared",
            "data": {
                "chat_id": str(chat_id),
                "cleared_by": user_id,
                "timestamp": datetime.now(UTC).isoformat(),
            }
        })
        return {"deleted_count": deleted_count, "chat_id": str(chat_id)}

    async def handle_user_typing(self, user_id: int, chat_id: UUID, is_typing: bool):
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            return

        chat_participants_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
        profile = self.chat_repo.user.get_profile_by_user_id(user_id)
        display_name = None
        if profile:
            full = f"{profile.name or ''} {profile.lastname or ''}".strip()
            display_name = full or profile.username

        event_type = "user_typing" if is_typing else "user_stop_typing"
        ws_message = {
            "event": event_type,
            "data": {
                "user_id": user_id,
                "username": profile.username if profile else None,
                "display_name": display_name,
                "chat_id": str(chat_id),
                "timestamp": datetime.now(UTC).isoformat()
            }
        }
        await connection_manager.send_to_chat(chat_participants_ids, ws_message, exclude_user_id=user_id)

    async def handle_message_read(self, user_id: int, message_id: int, chat_id: UUID):
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")

        msg = self.chat_repo.message.get_message_by_id(message_id)
        if not msg or msg.chat_id != chat_id:
            raise HTTPException(status_code=404, detail="Сообщение не найдено в данном чате")

        success = self.chat_repo.message.mark_message_as_read(message_id, user_id)
        if not success:
            return

        chat_participants_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
        ws_message = {
            "event": "message_read",
            "data": {
                "user_id": user_id,
                "message_id": message_id,
                "chat_id": str(chat_id),
                "timestamp": datetime.now(UTC).isoformat()
            }
        }
        await connection_manager.send_to_chat(chat_participants_ids, ws_message, exclude_user_id=user_id)

    async def mark_message_as_read(self, user_id: int, message_id: int):
        message = self.chat_repo.message.get_message_by_id(message_id)
        if not message:
            raise HTTPException(status_code=404, detail="Сообщение не найдено")
        await self.handle_message_read(user_id, message_id, message.chat_id)

    async def mark_chat_messages_as_read(
            self,
            user_id: int,
            chat_id: UUID,
            message_ids: list[int],
            mark_all: bool = False
    ):
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")

        if not mark_all and not message_ids:
            raise HTTPException(status_code=400, detail="message_ids is required when mark_all is false")

        success = self.chat_repo.message.mark_chat_messages_as_read(chat_id, user_id, message_ids, mark_all=mark_all)
        if not success:
            return

        chat_participants_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
        ws_message = {
            "event": "messages_read",
            "data": {
                "user_id": user_id,
                "chat_id": str(chat_id),
                "timestamp": datetime.now(UTC).isoformat(),
                "read_messages": message_ids if not mark_all else "all"
            }
        }
        await connection_manager.send_to_chat(chat_participants_ids, ws_message, exclude_user_id=user_id)

    async def _build_chat_dto(
            self,
            chat: Chat,
            user_id: int,
            last_message: Optional[Message],
            unread_count: int
    ) -> ChatDTO:
        display_name = chat.name
        other_user_id = None
        avatar_url = None
        is_online = False
        last_seen = None

        if chat.type == ChatRoomType.PRIVATE.value:
            for participant in (chat.participants or []):
                if participant.user_id != user_id:
                    other_user_id = participant.user_id
                    is_online = connection_manager.is_user_online(other_user_id)
                    if participant.user_profile:
                        full = f"{participant.user_profile.name or ''} {participant.user_profile.lastname or ''}".strip()
                        display_name = full or participant.user_profile.username or display_name
                        if participant.user_profile.avatar_file:
                            avatar_url = await self._get_avatar_url(participant.user_profile.avatar_file)
                    break

        last_msg_text = None
        last_msg_is_read = False
        if last_message:
            if last_message.content:
                last_msg_text = last_message.content[:100] + "..." if len(last_message.content) > 100 else last_message.content
            elif last_message.message_type == MessageType.VOICE.value:
                last_msg_text = "Голосовое сообщение"
            elif last_message.message_type == MessageType.MEDIA.value:
                last_msg_text = "Вложение"
            else:
                last_msg_text = ""

            if last_message.user_id == user_id and isinstance(last_message.read_by, dict):
                other_readers = [k for k in last_message.read_by.keys() if k != str(user_id)]
                last_msg_is_read = len(other_readers) > 0

        return ChatDTO(
            id=chat.id,
            name=display_name,
            type=chat.type,
            created_by=chat.created_by,
            created_at=chat.created_at,
            updated_at=chat.updated_at,
            description=chat.description,
            project_id=chat.project_id,
            other_user_id=other_user_id,
            avatar_url=avatar_url,
            is_online=is_online,
            last_seen=last_seen,
            last_message=last_msg_text,
            last_message_time=last_message.created_at if last_message else None,
            last_message_sender_id=last_message.user_id if last_message else None,
            last_message_type=last_message.message_type if last_message else None,
            last_message_is_read=last_msg_is_read,
            unread_count=unread_count,
            participants_count=len(chat.participants or [])
        )

    async def get_chat(self, user_id: int, chat_id: UUID) -> ChatDTO:
        chat = self.chat_repo.get_chat_by_id(chat_id)
        if not chat:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat not found.")
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User is not a participant of this chat.")

        last_message = self.chat_repo.message.get_last_message(chat_id)
        unread_count = self.chat_repo.message.get_unread_messages_count(chat_id, user_id)
        return await self._build_chat_dto(chat, user_id, last_message, unread_count)

    async def get_user_chats(self, user_id: int) -> List[ChatDTO]:
        chats = self.chat_repo.get_user_chats(user_id)
        chat_ids = [chat.id for chat in chats]

        if chat_ids:
            last_messages = self.chat_repo.message.get_last_messages_for_chats(chat_ids)
            unread_counts = self.chat_repo.message.get_unread_counts_for_chats(chat_ids, user_id)
        else:
            last_messages = {}
            unread_counts = {}

        chat_dtos = []
        for chat in chats:
            last_message = last_messages.get(chat.id)
            unread_count = unread_counts.get(chat.id, 0)
            chat_dtos.append(await self._build_chat_dto(chat, user_id, last_message, unread_count))

        # Сортируем по последнему сообщению или updated_at (новые сверху, как в Telegram)
        chat_dtos.sort(
            key=lambda c: c.last_message_time or c.updated_at or c.created_at,
            reverse=True
        )
        return chat_dtos

    async def get_chat_messages(self, chat_id: UUID, user_id: int, limit: int = 50, offset: int = 0) -> List[MessageDTO]:
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User is not a participant of this chat.")

        messages = self.chat_repo.message.get_chat_messages(chat_id, limit, offset)
        return [await self._create_message_dto(message, user_id) for message in messages]

    async def get_message_replies(self, message_id: int, user_id: int, limit: int = 50, offset: int = 0) -> List[MessageDTO]:
        original_message = self.chat_repo.message.get_message_by_id(message_id)
        if not original_message:
            raise HTTPException(status_code=404, detail="Сообщение не найдено")
        if not self.chat_repo.is_user_in_chat(user_id, original_message.chat_id):
            raise HTTPException(status_code=403, detail="Нет доступа к чату")

        replies = self.chat_repo.message.get_message_replies(message_id, limit, offset)
        return [await self._create_message_dto(reply, user_id) for reply in replies]

    async def search_messages(self, chat_id: UUID, user_id: int, search_query: str, limit: int = 50) -> List[MessageDTO]:
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")

        messages = self.chat_repo.message.search_messages(chat_id, search_query, limit)
        return [await self._create_message_dto(message, user_id) for message in messages]

    async def create_chat(self, chat_data: ChatCreate, user_id: int) -> ChatDTO:
        clean_members: List[int] = []
        if chat_data.members:
            seen = {user_id}
            for m in chat_data.members:
                if m not in seen:
                    seen.add(m)
                    clean_members.append(m)

        if chat_data.data.type == ChatRoomType.PRIVATE:
            if not chat_data.members or len(chat_data.members) != 1:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Создать приватный чат можно только с одним пользователем."
                )
            companion_id = chat_data.members[0]
            if user_id == companion_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Нельзя передавать свой id в поле members"
                )
            if not self.chat_repo.user.get_profile_by_user_id(companion_id):
                raise HTTPException(404, "Собеседник не найден!")

            if self.chat_repo.check_private_chat_exists(user_id, companion_id):
                # Возвращаем существующий приватный чат вместо тупикового 409!
                existing_chats = self.chat_repo.get_user_chats(user_id)
                for ec in existing_chats:
                    if ec.type == ChatRoomType.PRIVATE.value:
                        member_ids = {p.user_id for p in ec.participants}
                        if member_ids == {user_id, companion_id}:
                            last_msg = self.chat_repo.message.get_last_message(ec.id)
                            unread = self.chat_repo.message.get_unread_messages_count(ec.id, user_id)
                            return await self._build_chat_dto(ec, user_id, last_msg, unread)
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Приватный чат между данными пользователями уже существует."
                )

        chat_data_dict = chat_data.model_dump(mode="json")
        chat_data_dict["data"]["created_by"] = user_id

        chat = self.chat_repo.create_chat(chat_data_dict["data"])

        participant_data = [{
            "chat_id": chat.id,
            "user_id": user_id,
            "role": UserRole.OWNER.value
        }]
        for member_id in clean_members:
            if self.chat_repo.user.get_profile_by_user_id(member_id):
                participant_data.append({
                    "chat_id": chat.id,
                    "user_id": member_id,
                    "role": UserRole.MEMBER.value
                })

        self.chat_repo.add_to_chat(participant_data)
        full_chat = self.chat_repo.get_chat_by_id(chat.id) or chat
        creator_dto = await self._build_chat_dto(full_chat, user_id, None, 0)

        # Рассылаем событие chat_created всем приглашённым участникам
        for p in participant_data:
            uid = p["user_id"]
            if uid != user_id:
                peer_dto = await self._build_chat_dto(full_chat, uid, None, 0)
                await connection_manager.send_to_user(uid, {
                    "event": "chat_created",
                    "data": peer_dto.model_dump(mode="json")
                })

        return creator_dto

    async def update_chat(self, user_id: int, chat_id: UUID, update_data: ChatUpdate) -> ChatDTO:
        """Обновить название/описание группового чата"""
        participant = self.chat_repo.get_participant_info(user_id, chat_id)
        if not participant:
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")
        if participant.chat.type == ChatRoomType.PRIVATE.value:
            raise HTTPException(status_code=400, detail="Нельзя редактировать приватный чат")
        if participant.role not in (UserRole.OWNER.value, UserRole.ADMIN.value):
            raise HTTPException(status_code=403, detail="Недостаточно прав для изменения чата")

        payload = update_data.model_dump(exclude_unset=True)
        if not payload:
            return await self.get_chat(user_id, chat_id)

        payload["updated_at"] = datetime.now(UTC)
        self.chat_repo.update_chat(chat_id, payload)
        chat_dto = await self.get_chat(user_id, chat_id)

        member_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
        await connection_manager.send_to_chat(member_ids, {
            "event": "chat_updated",
            "data": chat_dto.model_dump(mode="json"),
        })
        return chat_dto

    async def add_users_to_chat(self, chat_id: UUID, user_id: int, new_user_ids: Set[int]):
        """Добавить пользователей в групповой чат"""
        participant = self.chat_repo.get_participant_info(user_id, chat_id)
        if not participant or participant.role not in [UserRole.OWNER.value, UserRole.ADMIN.value]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Недостаточно прав для добавления пользователей"
            )

        if participant.chat and participant.chat.type == ChatRoomType.PRIVATE.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Нельзя добавить пользователя/ей в уже созданный приватный чат."
            )

        users_with_existing_profiles = self.chat_repo.user.get_existing_users_ids(new_user_ids)
        non_existing = [uid for uid in new_user_ids if uid not in users_with_existing_profiles]
        if non_existing:
            raise HTTPException(
                detail={
                    "message": "Не у всех добавляемых пользователей есть профиль!",
                    "non_existing": non_existing,
                    "valid_users": users_with_existing_profiles
                },
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        existing_ids = set(self.chat_repo.get_chat_participant_user_ids(chat_id))
        already_in_chat = [uid for uid in new_user_ids if uid in existing_ids]
        if already_in_chat:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "message": "Некоторые пользователи уже есть в чате!",
                    "users_already_in_chat": already_in_chat
                }
            )

        participant_data = [
            {"chat_id": chat_id, "user_id": new_uid, "role": UserRole.MEMBER.value}
            for new_uid in new_user_ids
        ]
        self.chat_repo.add_to_chat(participant_data)

        all_participants = list(existing_ids | set(new_user_ids))
        ws_message = {
            "event": "users_added_to_chat",
            "data": {
                "chat_id": str(chat_id),
                "added_user_ids": list(new_user_ids),
                "added_by": user_id,
                "timestamp": datetime.now(UTC).isoformat()
            }
        }
        await connection_manager.send_to_chat(all_participants, ws_message)

        full_chat = self.chat_repo.get_chat_by_id(chat_id)
        if full_chat:
            last_msg = self.chat_repo.message.get_last_message(chat_id)
            for new_uid in new_user_ids:
                dto = await self._build_chat_dto(full_chat, new_uid, last_msg, 0)
                await connection_manager.send_to_user(new_uid, {
                    "event": "chat_created",
                    "data": dto.model_dump(mode="json")
                })

    async def remove_user_from_chat(self, user_id: int, chat_id: UUID, target_user_id: int) -> Dict:
        """Удалить участника из группового чата"""
        actor = self.chat_repo.get_participant_info(user_id, chat_id)
        if not actor or actor.role not in (UserRole.OWNER.value, UserRole.ADMIN.value):
            raise HTTPException(status_code=403, detail="Недостаточно прав для удаления участников")
        if actor.chat and actor.chat.type == ChatRoomType.PRIVATE.value:
            raise HTTPException(status_code=400, detail="Нельзя удалять участников из приватного чата")

        target = self.chat_repo.get_participant_info(target_user_id, chat_id)
        if not target:
            raise HTTPException(status_code=404, detail="Участник не найден в чате")
        if target.role == UserRole.OWNER.value:
            raise HTTPException(status_code=403, detail="Нельзя удалить владельца чата")
        if target.role == UserRole.ADMIN.value and actor.role != UserRole.OWNER.value:
            raise HTTPException(status_code=403, detail="Только владелец может удалить администратора")

        member_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
        self.chat_repo.remove_user_from_chat(chat_id, target_user_id)

        await connection_manager.send_to_chat(member_ids, {
            "event": "user_removed_from_chat",
            "data": {
                "chat_id": str(chat_id),
                "removed_user_id": target_user_id,
                "removed_by": user_id,
                "timestamp": datetime.now(UTC).isoformat(),
            }
        })
        return {"message": "Участник удалён из чата", "user_id": target_user_id}

    async def update_participant_role(self, user_id: int, chat_id: UUID, target_user_id: int, role: UserRole) -> Dict:
        """Изменить роль участника в групповом чате (только владелец)"""
        actor = self.chat_repo.get_participant_info(user_id, chat_id)
        if not actor or actor.role != UserRole.OWNER.value:
            raise HTTPException(status_code=403, detail="Только владелец чата может менять роли")
        if target_user_id == user_id or role == UserRole.OWNER:
            raise HTTPException(status_code=400, detail="Недопустимое изменение роли")

        updated = self.chat_repo.update_participant_role(chat_id, target_user_id, role.value)
        if not updated:
            raise HTTPException(status_code=404, detail="Участник не найден")
        return {"message": "Роль обновлена", "user_id": target_user_id, "role": role.value}

    async def leave_chat(self, user_id: int, chat_id: UUID) -> Dict:
        """Покинуть групповой чат"""
        participant = self.chat_repo.get_participant_info(user_id, chat_id)
        if not participant:
            raise HTTPException(status_code=404, detail="Вы не состоите в этом чате")
        if participant.chat and participant.chat.type == ChatRoomType.PRIVATE.value:
            raise HTTPException(status_code=400, detail="Приватный чат можно удалить, но не покинуть")

        member_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
        self.chat_repo.remove_user_from_chat(chat_id, user_id)

        await connection_manager.send_to_chat(member_ids, {
            "event": "user_removed_from_chat",
            "data": {
                "chat_id": str(chat_id),
                "removed_user_id": user_id,
                "removed_by": user_id,
                "timestamp": datetime.now(UTC).isoformat(),
            }
        })
        return {"message": "Вы покинули чат", "chat_id": str(chat_id)}

    async def delete_chat(self, user_id: int, chat_id: UUID) -> Dict:
        """Удалить чат (для владельца группы или участника приватного чата)"""
        participant = self.chat_repo.get_participant_info(user_id, chat_id)
        if not participant:
            raise HTTPException(status_code=404, detail="Чат не найден")
        if participant.chat and participant.chat.type != ChatRoomType.PRIVATE.value:
            if participant.role != UserRole.OWNER.value:
                raise HTTPException(status_code=403, detail="Удалить групповой чат может только владелец")

        member_ids = self.chat_repo.get_chat_participant_user_ids(chat_id)
        self.chat_repo.delete_chat(chat_id)
        await connection_manager.send_to_chat(member_ids, {
            "event": "chat_deleted",
            "data": {
                "chat_id": str(chat_id),
                "deleted_by": user_id,
                "timestamp": datetime.now(UTC).isoformat(),
            }
        })
        return {"message": "Чат удалён", "chat_id": str(chat_id)}

    async def get_chat_participants(self, user_id: int, chat_id: UUID) -> list[ChatParticipantDTO]:
        if not self.chat_repo.is_user_in_chat(user_id, chat_id):
            raise HTTPException(status_code=403, detail="Пользователь не является участником данного чата!")

        participants = self.chat_repo.get_chat_participants(chat_id)
        participants_dto = []
        for participant in participants:
            participant_dto = ChatParticipantDTO.model_validate(participant, from_attributes=True)
            if participant.user_profile:
                participant_dto.username = participant.user_profile.username
                participant_dto.name = participant.user_profile.name
                participant_dto.lastname = participant.user_profile.lastname
                participant_dto.avatar_url = await self._get_avatar_url(participant.user_profile.avatar_file)
            participant_dto.is_online = connection_manager.is_user_online(participant.user_id)
            participants_dto.append(participant_dto)
        return participants_dto

    async def _notify_presence_change(self, user_id: int, status_val: UserStatus):
        """Дедуплицированное уведомление контактов об изменении статуса присутствия"""
        participants = self.chat_repo.get_user_chats_participant(user_id)
        peer_ids: Set[int] = set()
        for p in participants:
            for uid in self.chat_repo.get_chat_participant_user_ids(p.chat_id):
                if uid != user_id:
                    peer_ids.add(uid)

        if not peer_ids:
            return

        presence_message = {
            "event": "user_presence",
            "data": {
                "user_id": user_id,
                "status": status_val.value,
                "timestamp": datetime.now(UTC).isoformat()
            }
        }
        await connection_manager.send_to_chat(peer_ids, presence_message, exclude_user_id=user_id)

    async def _create_message_dto(self, message: Message, current_user_id: int) -> MessageDTO:
        if not message:
            raise ValueError("Message is None")

        media_files = self.chat_repo.message.get_message_media(message.id)
        file_ids = [media.id for media in media_files]
        media_urls_map = await self._get_media_urls_batch(file_ids)

        media_urls = []
        for media in media_files:
            url = media_urls_map.get(media.id, "")
            media_urls.append({
                'file_id': str(media.id),
                'url': url,
                'type': media.mime_type,
                'filename': media.original_filename,
                'size': media.size_bytes
            })

        is_liked = bool(message.likes and str(current_user_id) in message.likes)

        username = None
        name = None
        lastname = None
        avatar_url = None
        if message.user_profile:
            username = message.user_profile.username
            name = message.user_profile.name
            lastname = message.user_profile.lastname
            if message.user_profile.avatar_file:
                avatar_url = await self._get_avatar_url(message.user_profile.avatar_file)

        replies_count = len(message.replies) if hasattr(message, 'replies') and message.replies else 0

        message_dto = MessageDTO(
            id=message.id,
            chat_id=message.chat_id,
            user_id=message.user_id,
            username=username,
            name=name,
            lastname=lastname,
            avatar_url=avatar_url,
            content=message.content,
            message_type=message.message_type,
            created_at=message.created_at,
            is_edited=bool(message.is_edited),
            reply_to_message_id=message.reply_to_message_id,
            is_forwarded=bool(message.is_forwarded),
            original_message_id=message.original_message_id,
            forwarded_at=message.forwarded_at,
            media_urls=media_urls,
            likes_count=message.likes_count or 0,
            is_liked_by_user=is_liked,
            reactions=dict(message.reactions or {}),
            is_pinned=bool(getattr(message, 'is_pinned', False)),
            pinned_at=getattr(message, 'pinned_at', None),
            pinned_by=getattr(message, 'pinned_by', None),
            voice_duration=getattr(message, 'voice_duration', None),
            replies_count=replies_count,
        )

        if isinstance(message.read_by, dict) and message.read_by:
            current_user_key = str(current_user_id)
            if current_user_id == message.user_id:
                message_dto.read_by = {}
                for user_key, read_data in message.read_by.items():
                    if isinstance(read_data, dict):
                        message_dto.read_by[user_key] = MessageReadBy(
                            username=read_data.get('username') or f'user_{user_key}',
                            avatar=read_data.get('avatar') or None,
                            read_at=read_data.get('read_at') or message.created_at,
                        )
            elif current_user_key in message.read_by and isinstance(message.read_by[current_user_key], dict):
                rd = message.read_by[current_user_key]
                message_dto.read_by = {
                    current_user_key: MessageReadBy(
                        username=rd.get('username') or f'user_{current_user_key}',
                        avatar=rd.get('avatar') or None,
                        read_at=rd.get('read_at') or message.created_at,
                    )
                }

        if message.reply_to_message_id and hasattr(message, 'replied_message') and message.replied_message:
            replied_message = message.replied_message
            message_dto.reply_to = MessagePreview(
                id=replied_message.id,
                chat_id=replied_message.chat_id,
                user_id=replied_message.user_id,
                content=replied_message.content,
                message_type=replied_message.message_type,
                created_at=replied_message.created_at,
                is_edited=bool(replied_message.is_edited)
            )
            if hasattr(replied_message, 'user_profile') and replied_message.user_profile:
                rep_avatar = await self._get_avatar_url(replied_message.user_profile.avatar_file)
                message_dto.reply_to.sender = UserShortInfo(
                    user_id=replied_message.user_id,
                    username=replied_message.user_profile.username,
                    name=replied_message.user_profile.name,
                    lastname=replied_message.user_profile.lastname,
                    avatar_url=rep_avatar
                )

        if message.is_forwarded and hasattr(message, 'original_message') and message.original_message:
            original_msg = message.original_message
            message_dto.original_message_preview = MessagePreview(
                id=original_msg.id,
                chat_id=original_msg.chat_id,
                user_id=original_msg.user_id,
                content=original_msg.content,
                message_type=original_msg.message_type,
                created_at=original_msg.created_at,
                is_edited=bool(original_msg.is_edited)
            )
            if hasattr(original_msg, 'user_profile') and original_msg.user_profile:
                orig_avatar = await self._get_avatar_url(original_msg.user_profile.avatar_file)
                message_dto.original_message_preview.sender = UserShortInfo(
                    user_id=original_msg.user_id,
                    username=original_msg.user_profile.username,
                    name=original_msg.user_profile.name,
                    lastname=original_msg.user_profile.lastname,
                    avatar_url=orig_avatar
                )
            if hasattr(original_msg, 'chat') and original_msg.chat:
                message_dto.original_message_preview.chat = ChatShortInfo(
                    chat_id=original_msg.chat_id,
                    type=original_msg.chat.type,
                    name=original_msg.chat.name
                )

        return message_dto
