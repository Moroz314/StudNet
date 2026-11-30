from fastapi import APIRouter, WebSocket, Depends, HTTPException, Query, UploadFile, File, status
from .schemas import *
from .chat_service import get_chat_service, handle_ws_connection, ChatService
from ..auth.service.utils import verify_token, decode_token
from uuid import UUID
from typing import List, Set, Optional, Dict

chat_router = APIRouter(tags=['Chats'])


# ============ WEBSOCKET (БЕЗ удержания DB-сессии!) ============

@chat_router.websocket("/ws")
async def global_websocket_endpoint(
        websocket: WebSocket,
        token: str = Query(None),
        user_agent: str = Query(None),
):
    """
    WebSocket endpoint для событий реального времени:
    - печать (user_typing, user_stop_typing)
    - прочтение (message_read, messages_read)
    - реакции и лайки (react_message, like_message, unlike_message)
    - статус присутствия (presence_snapshot, user_presence, get_presence)
    - совместная работа в воркспейсе (доски, документы, задачи)
    """
    if not token:
        await websocket.close(code=4000, reason="Missing token")
        return

    try:
        user_id = decode_token(token)
    except HTTPException:
        await websocket.close(code=4001, reason="Invalid or expired token")
        return

    device_info = {
        "user_agent": user_agent or "unknown",
        "ip_address": websocket.client.host if websocket.client else "unknown",
        "device_type": "web",
    }

    await handle_ws_connection(websocket, user_id, device_info)


# ============ REST API ДЛЯ ЧАТОВ ============

@chat_router.get("/chats", response_model=List[ChatDTO])
async def get_user_chats(
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token),
):
    return await chat_service.get_user_chats(user_id)


@chat_router.post("/chat", response_model=ChatDTO, status_code=status.HTTP_201_CREATED)
async def create_chat(
        chat_data: ChatCreate,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token),
):
    return await chat_service.create_chat(chat_data, user_id)


@chat_router.get("/chats/{chat_id}", response_model=ChatDTO)
async def get_chat(
        chat_id: UUID,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.get_chat(user_id, chat_id)


@chat_router.patch("/chats/{chat_id}", response_model=ChatDTO)
async def update_chat(
        chat_id: UUID,
        update_data: ChatUpdate,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    """Обновить название или описание группового чата"""
    return await chat_service.update_chat(user_id, chat_id, update_data)


@chat_router.delete("/chats/{chat_id}")
async def delete_chat(
        chat_id: UUID,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    """Удалить чат"""
    return await chat_service.delete_chat(user_id, chat_id)


@chat_router.post("/chats/{chat_id}/leave")
async def leave_chat(
        chat_id: UUID,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    """Покинуть групповой чат"""
    return await chat_service.leave_chat(user_id, chat_id)


# ============ REST API ДЛЯ СООБЩЕНИЙ ============

@chat_router.post("/chats/{chat_id}/messages/text", response_model=MessageDTO)
async def send_text_message(
        chat_id: UUID,
        message_data: MessageSend,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    if message_data.chat_id != chat_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chat ID in path must match chat_id in request body"
        )
    return await chat_service.send_text_message_rest(message_data, user_id)


@chat_router.post("/chats/{chat_id}/messages/media", response_model=MessageDTO)
async def send_media_message(
        chat_id: UUID,
        files: List[UploadFile] = File(..., description="Media files (images, videos, documents)"),
        caption: Optional[str] = Query(None, max_length=2000),
        reply_to_message_id: Optional[int] = Query(None),
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.send_media_message_rest(
        chat_id=chat_id,
        sender_id=user_id,
        files=files,
        caption=caption,
        reply_to_message_id=reply_to_message_id
    )


@chat_router.post("/chats/{chat_id}/messages/voice", response_model=MessageDTO)
async def send_voice_message(
        chat_id: UUID,
        file: UploadFile = File(..., description="Voice recording audio file"),
        duration: int = Query(0, ge=0, le=3600),
        reply_to_message_id: Optional[int] = Query(None),
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    """Отправить голосовое сообщение в чат"""
    return await chat_service.send_voice_message_rest(
        chat_id=chat_id,
        sender_id=user_id,
        file=file,
        duration=duration,
        reply_to_message_id=reply_to_message_id
    )


@chat_router.post("/chats/{chat_id}/messages/forward", response_model=Dict)
async def forward_messages(
        chat_id: UUID,
        forward_data: ForwardRequest,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.forward_messages_rest(forward_data, user_id)


@chat_router.get("/chats/{chat_id}/messages", response_model=List[MessageDTO])
async def get_chat_messages(
        chat_id: UUID,
        limit: int = Query(50, ge=1, le=100),
        offset: int = Query(0, ge=0),
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.get_chat_messages(chat_id, user_id, limit, offset)


@chat_router.delete("/chats/{chat_id}/messages")
async def clear_chat_history(
        chat_id: UUID,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    """Очистить историю чата"""
    return await chat_service.clear_chat_history(user_id, chat_id)


@chat_router.get("/chats/{chat_id}/messages/search", response_model=List[MessageDTO])
async def search_messages(
        chat_id: UUID,
        query: str = Query(..., min_length=1),
        limit: int = Query(50, ge=1, le=100),
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.search_messages(chat_id, user_id, query, limit)


@chat_router.get("/chats/{chat_id}/pinned", response_model=List[MessageDTO])
async def get_pinned_messages(
        chat_id: UUID,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    """Получить закреплённые сообщения чата"""
    return await chat_service.get_pinned_messages(user_id, chat_id)


@chat_router.get("/chats/{chat_id}/messages/{message_id}/replies", response_model=List[MessageDTO])
async def get_message_replies(
        chat_id: UUID,
        message_id: int,
        limit: int = Query(50, ge=1, le=100),
        offset: int = Query(0, ge=0),
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.get_message_replies(message_id, user_id, limit, offset)


@chat_router.put("/chats/{chat_id}/messages/{message_id}", response_model=MessageDTO)
async def edit_message(
        chat_id: UUID,
        message_id: int,
        message_edit: MessageEdit,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.edit_message(message_id, user_id, message_edit.content, chat_id=chat_id)


@chat_router.delete("/chats/{chat_id}/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_message(
        chat_id: UUID,
        message_id: int,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    success = await chat_service.delete_message(message_id, user_id, chat_id=chat_id)
    if not success:
        raise HTTPException(status_code=500, detail="Ошибка при удалении сообщения")
    return None


# ============ РЕАКЦИИ И ЗАКРЕПЛЕНИЕ ============

@chat_router.post("/chats/{chat_id}/messages/{message_id}/react")
async def react_message(
        chat_id: UUID,
        message_id: int,
        body: ReactionToggleRequest,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    """Поставить или убрать эмодзи-реакцию на сообщение"""
    return await chat_service.toggle_reaction(user_id, message_id, chat_id, body.emoji)


@chat_router.post("/chats/{chat_id}/messages/{message_id}/pin", response_model=MessageDTO)
async def pin_message(
        chat_id: UUID,
        message_id: int,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.set_pin_state(user_id, message_id, chat_id, True)


@chat_router.delete("/chats/{chat_id}/messages/{message_id}/pin", response_model=MessageDTO)
async def unpin_message(
        chat_id: UUID,
        message_id: int,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.set_pin_state(user_id, message_id, chat_id, False)


# ============ REST API ДЛЯ УЧАСТНИКОВ ЧАТА ============

@chat_router.post("/chats/{chat_id}/users")
async def add_users_to_chat(
        chat_id: UUID,
        user_ids: Set[int] = Query(...),
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    await chat_service.add_users_to_chat(chat_id, user_id, user_ids)
    return {"message": "Пользователи успешно добавлены в чат"}


@chat_router.delete("/chats/{chat_id}/users/{target_user_id}")
async def remove_user_from_chat(
        chat_id: UUID,
        target_user_id: int,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.remove_user_from_chat(user_id, chat_id, target_user_id)


@chat_router.patch("/chats/{chat_id}/users/{target_user_id}")
async def update_participant_role(
        chat_id: UUID,
        target_user_id: int,
        body: ParticipantRoleUpdate,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.update_participant_role(user_id, chat_id, target_user_id, body.role)


@chat_router.get("/chats/{chat_id}/participants", response_model=ChatWithParticipantsDTO)
async def get_chat_participants(
        chat_id: UUID,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    participants = await chat_service.get_chat_participants(user_id=user_id, chat_id=chat_id)
    chat = await chat_service.get_chat(user_id, chat_id)
    return ChatWithParticipantsDTO(
        **chat.model_dump(),
        participants=participants
    )


# ============ REST API ДЛЯ ПРОЧТЕНИЯ ============

@chat_router.post("/chats/{chat_id}/read")
async def mark_chat_as_read(
        chat_id: UUID,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token),
        message_ids: list[int] = Query(default=[]),
        mark_all: bool = False
):
    await chat_service.mark_chat_messages_as_read(user_id, chat_id, message_ids, mark_all=mark_all)
    return {"message": "Сообщения отмечены как прочитанные"}


@chat_router.post("/messages/{message_id}/read")
async def mark_message_as_read(
        message_id: int,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    await chat_service.mark_message_as_read(user_id, message_id)
    return {"message": "Сообщение отмечено как прочитанное"}


# ============ REST API ДЛЯ ЛАЙКОВ ============

@chat_router.post("/chats/{chat_id}/messages/{message_id}/like")
async def like_message(
        chat_id: UUID,
        message_id: int,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.like_message(user_id, message_id, chat_id)


@chat_router.post("/chats/{chat_id}/messages/{message_id}/unlike")
async def unlike_message(
        chat_id: UUID,
        message_id: int,
        chat_service: ChatService = Depends(get_chat_service),
        user_id: int = Depends(verify_token)
):
    return await chat_service.unlike_message(user_id, message_id, chat_id)
