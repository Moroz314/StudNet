from fastapi import Depends, HTTPException
from sqlalchemy.orm import Session, selectinload
from typing import List, Dict, Any, Optional
from uuid import UUID, uuid4
from datetime import datetime, UTC

from ...database.core import get_db
from ...database.models import (
    WorkspaceBoard,
    WorkspaceDoc,
    WorkspaceSnippet,
    WorkspacePoll,
    WorkspaceActivity,
)
from ...database.repositories.project.core import ProjectRepository
from ...users.auth.service.utils import verify_token
from ...websockets.connection import connection_manager
from ..validation import require_workspace_access
from .schemas import (
    BoardCreate, BoardUpdate, BoardResponse,
    DocCreate, DocUpdate, DocResponse,
    SnippetCreate, SnippetUpdate, SnippetResponse,
    PollCreate, PollResponse,
    ActivityResponse,
)


def _format_user_name(profile) -> Optional[str]:
    if not profile:
        return None
    full = f"{profile.name or ''} {profile.lastname or ''}".strip()
    return full or profile.username


def _board_template_data(template: str) -> Dict[str, Any]:
    """Готовые стартовые шаблоны для интерактивной доски"""
    if template == "brainstorm":
        return {
            "grid": "dots",
            "elements": [
                {"id": "f1", "type": "frame", "x": 60, "y": 60, "w": 360, "h": 340, "text": "💡 Идеи и гипотезы", "fill": "rgba(139,92,246,0.08)", "stroke": "#8b5cf6"},
                {"id": "f2", "type": "frame", "x": 460, "y": 60, "w": 360, "h": 340, "text": "🚀 Взять в MVP", "fill": "rgba(16,185,129,0.08)", "stroke": "#10b981"},
                {"id": "f3", "type": "frame", "x": 860, "y": 60, "w": 360, "h": 340, "text": "⚠️ Риски и вопросы", "fill": "rgba(245,158,11,0.08)", "stroke": "#f59e0b"},
                {"id": "s1", "type": "sticky", "x": 90, "y": 130, "w": 150, "h": 120, "text": "Главная фича для пользователя", "fill": "#fef08a", "textColor": "#1f2937"},
                {"id": "s2", "type": "sticky", "x": 255, "y": 150, "w": 145, "h": 120, "text": "Интеграция с Telegram / API", "fill": "#bfdbfe", "textColor": "#1f2937"},
                {"id": "s3", "type": "sticky", "x": 495, "y": 135, "w": 160, "h": 120, "text": "Быстрая регистрация + онбординг", "fill": "#bbf7d0", "textColor": "#1f2937"},
                {"id": "s4", "type": "sticky", "x": 895, "y": 135, "w": 160, "h": 120, "text": "Как нагрузочно тестировать?", "fill": "#fecaca", "textColor": "#1f2937"},
            ],
        }
    if template == "architecture":
        return {
            "grid": "lines",
            "elements": [
                {"id": "a1", "type": "rect", "x": 80, "y": 180, "w": 190, "h": 90, "text": "Frontend\nReact + Vite", "fill": "#312e81", "stroke": "#818cf8", "textColor": "#ffffff"},
                {"id": "a2", "type": "rect", "x": 380, "y": 180, "w": 190, "h": 90, "text": "API Gateway\nFastAPI + WS", "fill": "#4c1d95", "stroke": "#a78bfa", "textColor": "#ffffff"},
                {"id": "a3", "type": "rect", "x": 690, "y": 80, "w": 180, "h": 80, "text": "PostgreSQL\nОсновная БД", "fill": "#064e3b", "stroke": "#34d399", "textColor": "#ffffff"},
                {"id": "a4", "type": "rect", "x": 690, "y": 195, "w": 180, "h": 80, "text": "Redis\nКэш и Presence", "fill": "#7c2d12", "stroke": "#fb923c", "textColor": "#ffffff"},
                {"id": "a5", "type": "rect", "x": 690, "y": 310, "w": 180, "h": 80, "text": "MinIO S3\nМедиа и Файлы", "fill": "#1e3a8a", "stroke": "#60a5fa", "textColor": "#ffffff"},
                {"id": "c1", "type": "arrow", "x": 270, "y": 225, "x2": 380, "y2": 225, "stroke": "#a78bfa", "strokeWidth": 3},
                {"id": "c2", "type": "arrow", "x": 570, "y": 205, "x2": 690, "y2": 120, "stroke": "#34d399", "strokeWidth": 2.5},
                {"id": "c3", "type": "arrow", "x": 570, "y": 225, "x2": 690, "y2": 235, "stroke": "#fb923c", "strokeWidth": 2.5},
                {"id": "c4", "type": "arrow", "x": 570, "y": 245, "x2": 690, "y2": 350, "stroke": "#60a5fa", "strokeWidth": 2.5},
            ],
        }
    if template == "user_flow":
        return {
            "grid": "dots",
            "elements": [
                {"id": "u1", "type": "ellipse", "x": 60, "y": 190, "w": 150, "h": 80, "text": "Старт", "fill": "#065f46", "stroke": "#34d399", "textColor": "#ffffff"},
                {"id": "u2", "type": "rect", "x": 280, "y": 190, "w": 170, "h": 80, "text": "Регистрация / Вход", "fill": "#1e293b", "stroke": "#818cf8", "textColor": "#ffffff"},
                {"id": "u3", "type": "diamond", "x": 520, "y": 170, "w": 160, "h": 120, "text": "Есть команда?", "fill": "#581c87", "stroke": "#c084fc", "textColor": "#ffffff"},
                {"id": "u4", "type": "rect", "x": 760, "y": 100, "w": 180, "h": 75, "text": "Открыть Workspace", "fill": "#0f766e", "stroke": "#2dd4bf", "textColor": "#ffffff"},
                {"id": "u5", "type": "rect", "x": 760, "y": 270, "w": 180, "h": 75, "text": "Найти вакансию", "fill": "#9a3412", "stroke": "#fb923c", "textColor": "#ffffff"},
                {"id": "ua1", "type": "arrow", "x": 210, "y": 230, "x2": 280, "y2": 230, "stroke": "#94a3b8", "strokeWidth": 2.5},
                {"id": "ua2", "type": "arrow", "x": 450, "y": 230, "x2": 520, "y2": 230, "stroke": "#94a3b8", "strokeWidth": 2.5},
                {"id": "ua3", "type": "arrow", "x": 680, "y": 210, "x2": 760, "y2": 140, "stroke": "#2dd4bf", "strokeWidth": 2.5},
                {"id": "ua4", "type": "arrow", "x": 680, "y": 250, "x2": 760, "y2": 305, "stroke": "#fb923c", "strokeWidth": 2.5},
            ],
        }
    if template == "swot":
        return {
            "grid": "dots",
            "elements": [
                {"id": "sw1", "type": "frame", "x": 80, "y": 60, "w": 360, "h": 240, "text": "💪 Strengths (Сильные стороны)", "fill": "rgba(16,185,129,0.1)", "stroke": "#10b981"},
                {"id": "sw2", "type": "frame", "x": 460, "y": 60, "w": 360, "h": 240, "text": "🔻 Weaknesses (Слабые стороны)", "fill": "rgba(239,68,68,0.1)", "stroke": "#ef4444"},
                {"id": "sw3", "type": "frame", "x": 80, "y": 320, "w": 360, "h": 240, "text": "🌟 Opportunities (Возможности)", "fill": "rgba(59,130,246,0.1)", "stroke": "#3b82f6"},
                {"id": "sw4", "type": "frame", "x": 460, "y": 320, "w": 360, "h": 240, "text": "⚡ Threats (Угрозы)", "fill": "rgba(245,158,11,0.1)", "stroke": "#f59e0b"},
                {"id": "sws1", "type": "sticky", "x": 110, "y": 125, "w": 150, "h": 110, "text": "Сильная техническая команда", "fill": "#bbf7d0", "textColor": "#1f2937"},
                {"id": "sws2", "type": "sticky", "x": 490, "y": 125, "w": 150, "h": 110, "text": "Ограниченный бюджет", "fill": "#fecaca", "textColor": "#1f2937"},
            ],
        }
    if template == "mindmap":
        return {
            "grid": "dots",
            "elements": [
                {"id": "m0", "type": "ellipse", "x": 420, "y": 210, "w": 200, "h": 95, "text": "🎯 Идея проекта", "fill": "#6d28d9", "stroke": "#c4b5fd", "textColor": "#ffffff"},
                {"id": "m1", "type": "rect", "x": 110, "y": 100, "w": 170, "h": 65, "text": "Аудитория", "fill": "#1e3a8a", "stroke": "#60a5fa", "textColor": "#ffffff"},
                {"id": "m2", "type": "rect", "x": 110, "y": 330, "w": 170, "h": 65, "text": "Монетизация", "fill": "#065f46", "stroke": "#34d399", "textColor": "#ffffff"},
                {"id": "m3", "type": "rect", "x": 760, "y": 100, "w": 170, "h": 65, "text": "Технологии", "fill": "#701a75", "stroke": "#f0abfc", "textColor": "#ffffff"},
                {"id": "m4", "type": "rect", "x": 760, "y": 330, "w": 170, "h": 65, "text": "Roadmap MVP", "fill": "#92400e", "stroke": "#fbbf24", "textColor": "#ffffff"},
                {"id": "ma1", "type": "arrow", "x": 430, "y": 235, "x2": 280, "y2": 135, "stroke": "#60a5fa", "strokeWidth": 2},
                {"id": "ma2", "type": "arrow", "x": 430, "y": 280, "x2": 280, "y2": 360, "stroke": "#34d399", "strokeWidth": 2},
                {"id": "ma3", "type": "arrow", "x": 610, "y": 235, "x2": 760, "y2": 135, "stroke": "#f0abfc", "strokeWidth": 2},
                {"id": "ma4", "type": "arrow", "x": 610, "y": 280, "x2": 760, "y2": 360, "stroke": "#fbbf24", "strokeWidth": 2},
            ],
        }
    return {"grid": "dots", "elements": []}


def _doc_template_content(template: Optional[str]) -> str:
    templates = {
        "prd": """# Техническое задание (PRD)

## 1. Цель и проблема
Опишите, какую боль пользователей решает фича или продукт.

## 2. Целевая аудитория
- Студенты и молодые разработчики
- Руководители проектов

## 3. Функциональные требования
- [ ] Сценарий 1
- [ ] Сценарий 2
- [ ] Сценарий 3

## 4. Метрики успеха
| Метрика | Цель | Срок |
|---|---|---|
| DAU | 500+ | Q2 |
| Конверсия | > 25% | Q2 |
""",
        "meeting_notes": """# Заметки созвона

**Дата:** сегодня  
**Участники:** вся команда

## Повестка
1. Статус по текущим задачам
2. Блокеры и риски
3. План на следующую неделю

## Принятые решения
- Решение 1
- Решение 2

## Action Items
- [ ] @developer — завершить API до пятницы
- [ ] @designer — обновить макеты
""",
        "api_spec": """# API Спецификация

## Базовый URL
`https://api.example.com/v1`

## Авторизация
Передавать заголовок `Authorization: Bearer <token>`.

## Эндпоинты

### `GET /items`
Возвращает список сущностей.

```json
{
  "items": [],
  "total": 0
}
```
""",
        "architecture": """# Architecture RFC

## Контекст
Почему необходимо это архитектурное решение.

## Предлагаемое решение
- Компонент A отвечает за ...
- Компонент B взаимодействует через ...

## Альтернативы и компромиссы
| Вариант | Плюсы | Минусы |
|---|---|---|
| Вариант 1 | Простота | Масштабируемость |
| Вариант 2 | Высокая нагрузка | Сложнее поддержка |
""",
        "onboarding": """# Онбординг нового участника

Добро пожаловать в команду! 🚀

## Первый день
- [ ] Склонировать репозиторий и запустить `docker compose up --build`
- [ ] Прочитать ТЗ и архитектуру в разделе Документы
- [ ] Взять первую задачу с Канбан-доски

## Полезные команды
```bash
git checkout -b feat/my-feature
docker compose up -d --build
```
""",
    }
    return templates.get(template or "", "")


class WorkspaceStudioService:
    def __init__(self, db: Session, user_id: int):
        self.db = db
        self.user_id = user_id
        self.project_repo = ProjectRepository(db)

    def _check_access(self, project_id: UUID, workspace_id: UUID):
        require_workspace_access(self.project_repo, workspace_id, project_id, self.user_id)

    def _get_workspace_member_ids(self, workspace_id: UUID) -> List[int]:
        participants = self.project_repo.get_workspace_participants(workspace_id, include_user_info=True)
        return [
            wp.project_participant.user_id
            for wp in participants
            if wp.project_participant
        ]

    def _log_activity(self, workspace_id: UUID, action: str, entity_type: str, entity_id: Optional[str], summary: str):
        act = WorkspaceActivity(
            workspace_id=workspace_id,
            user_id=self.user_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            summary=summary,
        )
        self.db.add(act)
        self.db.commit()

    async def _broadcast_studio_event(self, workspace_id: UUID, event: str, data: Dict[str, Any]):
        member_ids = self._get_workspace_member_ids(workspace_id)
        await connection_manager.broadcast_to_users(
            member_ids,
            {
                "event": event,
                "data": {
                    **data,
                    "workspace_id": str(workspace_id),
                    "actor_id": self.user_id,
                    "timestamp": datetime.now(UTC).isoformat(),
                }
            },
            exclude_user_id=self.user_id,
        )

    # ============ WHITEBOARDS ============

    def list_boards(self, project_id: UUID, workspace_id: UUID) -> List[BoardResponse]:
        self._check_access(project_id, workspace_id)
        boards = (
            self.db.query(WorkspaceBoard)
            .filter(WorkspaceBoard.workspace_id == workspace_id)
            .options(selectinload(WorkspaceBoard.creator), selectinload(WorkspaceBoard.editor))
            .order_by(WorkspaceBoard.updated_at.desc())
            .all()
        )
        return [self._to_board_response(b) for b in boards]

    async def create_board(self, project_id: UUID, workspace_id: UUID, data: BoardCreate) -> BoardResponse:
        self._check_access(project_id, workspace_id)
        initial_data = data.data if data.data is not None else _board_template_data(data.template)
        board = WorkspaceBoard(
            workspace_id=workspace_id,
            name=data.name.strip(),
            description=data.description,
            template=data.template or "blank",
            data=initial_data,
            created_by=self.user_id,
            updated_by=self.user_id,
        )
        self.db.add(board)
        self.db.commit()
        self.db.refresh(board)
        self._log_activity(workspace_id, "created", "board", str(board.id), f"Создал(а) доску «{board.name}»")
        resp = self._to_board_response(board)
        await self._broadcast_studio_event(workspace_id, "workspace_board_updated", {"board": resp.model_dump(mode="json")})
        return resp

    def get_board(self, project_id: UUID, workspace_id: UUID, board_id: UUID) -> BoardResponse:
        self._check_access(project_id, workspace_id)
        board = (
            self.db.query(WorkspaceBoard)
            .filter(WorkspaceBoard.id == board_id, WorkspaceBoard.workspace_id == workspace_id)
            .options(selectinload(WorkspaceBoard.creator), selectinload(WorkspaceBoard.editor))
            .first()
        )
        if not board:
            raise HTTPException(status_code=404, detail="Доска не найдена")
        return self._to_board_response(board)

    async def update_board(self, project_id: UUID, workspace_id: UUID, board_id: UUID, data: BoardUpdate) -> BoardResponse:
        self._check_access(project_id, workspace_id)
        board = (
            self.db.query(WorkspaceBoard)
            .filter(WorkspaceBoard.id == board_id, WorkspaceBoard.workspace_id == workspace_id)
            .options(selectinload(WorkspaceBoard.creator), selectinload(WorkspaceBoard.editor))
            .first()
        )
        if not board:
            raise HTTPException(status_code=404, detail="Доска не найдена")

        if data.name is not None:
            board.name = data.name.strip()
        if data.description is not None:
            board.description = data.description
        if data.data is not None:
            board.data = dict(data.data)
        board.updated_by = self.user_id
        board.updated_at = datetime.now(UTC)

        self.db.commit()
        self.db.refresh(board)
        resp = self._to_board_response(board)
        await self._broadcast_studio_event(workspace_id, "workspace_board_updated", {"board": resp.model_dump(mode="json")})
        return resp

    async def delete_board(self, project_id: UUID, workspace_id: UUID, board_id: UUID) -> Dict[str, Any]:
        self._check_access(project_id, workspace_id)
        board = (
            self.db.query(WorkspaceBoard)
            .filter(WorkspaceBoard.id == board_id, WorkspaceBoard.workspace_id == workspace_id)
            .first()
        )
        if not board:
            raise HTTPException(status_code=404, detail="Доска не найдена")
        name = board.name
        self.db.delete(board)
        self.db.commit()
        self._log_activity(workspace_id, "deleted", "board", str(board_id), f"Удалил(а) доску «{name}»")
        await self._broadcast_studio_event(workspace_id, "workspace_board_deleted", {"board_id": str(board_id)})
        return {"success": True, "id": str(board_id)}

    @staticmethod
    def _to_board_response(b: WorkspaceBoard) -> BoardResponse:
        return BoardResponse(
            id=b.id,
            workspace_id=b.workspace_id,
            name=b.name,
            description=b.description,
            template=b.template or "blank",
            data=b.data or {"grid": "dots", "elements": []},
            created_by=b.created_by,
            updated_by=b.updated_by,
            creator_name=_format_user_name(b.creator),
            editor_name=_format_user_name(b.editor),
            created_at=b.created_at,
            updated_at=b.updated_at,
        )

    # ============ WIKI / DOCS ============

    def list_docs(self, project_id: UUID, workspace_id: UUID) -> List[DocResponse]:
        self._check_access(project_id, workspace_id)
        docs = (
            self.db.query(WorkspaceDoc)
            .filter(WorkspaceDoc.workspace_id == workspace_id)
            .options(selectinload(WorkspaceDoc.creator), selectinload(WorkspaceDoc.editor))
            .order_by(WorkspaceDoc.is_pinned.desc(), WorkspaceDoc.updated_at.desc())
            .all()
        )
        return [self._to_doc_response(d) for d in docs]

    async def create_doc(self, project_id: UUID, workspace_id: UUID, data: DocCreate) -> DocResponse:
        self._check_access(project_id, workspace_id)
        content = data.content if data.content is not None else _doc_template_content(data.template)
        doc = WorkspaceDoc(
            workspace_id=workspace_id,
            parent_id=data.parent_id,
            title=data.title.strip(),
            icon=data.icon or "📄",
            content=content,
            tags=list(data.tags or []),
            is_pinned=bool(data.is_pinned),
            created_by=self.user_id,
            updated_by=self.user_id,
        )
        self.db.add(doc)
        self.db.commit()
        self.db.refresh(doc)
        self._log_activity(workspace_id, "created", "doc", str(doc.id), f"Создал(а) документ «{doc.title}»")
        resp = self._to_doc_response(doc)
        await self._broadcast_studio_event(workspace_id, "workspace_doc_updated", {"doc": resp.model_dump(mode="json")})
        return resp

    async def update_doc(self, project_id: UUID, workspace_id: UUID, doc_id: UUID, data: DocUpdate) -> DocResponse:
        self._check_access(project_id, workspace_id)
        doc = (
            self.db.query(WorkspaceDoc)
            .filter(WorkspaceDoc.id == doc_id, WorkspaceDoc.workspace_id == workspace_id)
            .options(selectinload(WorkspaceDoc.creator), selectinload(WorkspaceDoc.editor))
            .first()
        )
        if not doc:
            raise HTTPException(status_code=404, detail="Документ не найден")

        if data.title is not None:
            doc.title = data.title.strip()
        if data.icon is not None:
            doc.icon = data.icon
        if data.content is not None:
            doc.content = data.content
        if data.parent_id is not None:
            doc.parent_id = data.parent_id
        if data.tags is not None:
            doc.tags = list(data.tags)
        if data.is_pinned is not None:
            doc.is_pinned = data.is_pinned
        doc.updated_by = self.user_id
        doc.updated_at = datetime.now(UTC)

        self.db.commit()
        self.db.refresh(doc)
        resp = self._to_doc_response(doc)
        await self._broadcast_studio_event(workspace_id, "workspace_doc_updated", {"doc": resp.model_dump(mode="json")})
        return resp

    async def delete_doc(self, project_id: UUID, workspace_id: UUID, doc_id: UUID) -> Dict[str, Any]:
        self._check_access(project_id, workspace_id)
        doc = (
            self.db.query(WorkspaceDoc)
            .filter(WorkspaceDoc.id == doc_id, WorkspaceDoc.workspace_id == workspace_id)
            .first()
        )
        if not doc:
            raise HTTPException(status_code=404, detail="Документ не найден")
        title = doc.title
        self.db.delete(doc)
        self.db.commit()
        self._log_activity(workspace_id, "deleted", "doc", str(doc_id), f"Удалил(а) документ «{title}»")
        await self._broadcast_studio_event(workspace_id, "workspace_doc_deleted", {"doc_id": str(doc_id)})
        return {"success": True, "id": str(doc_id)}

    @staticmethod
    def _to_doc_response(d: WorkspaceDoc) -> DocResponse:
        return DocResponse(
            id=d.id,
            workspace_id=d.workspace_id,
            parent_id=d.parent_id,
            title=d.title,
            icon=d.icon or "📄",
            content=d.content or "",
            tags=list(d.tags or []),
            is_pinned=bool(d.is_pinned),
            created_by=d.created_by,
            updated_by=d.updated_by,
            creator_name=_format_user_name(d.creator),
            editor_name=_format_user_name(d.editor),
            created_at=d.created_at,
            updated_at=d.updated_at,
        )

    # ============ CODE SNIPPETS ============

    def list_snippets(self, project_id: UUID, workspace_id: UUID) -> List[SnippetResponse]:
        self._check_access(project_id, workspace_id)
        snippets = (
            self.db.query(WorkspaceSnippet)
            .filter(WorkspaceSnippet.workspace_id == workspace_id)
            .options(selectinload(WorkspaceSnippet.creator))
            .order_by(WorkspaceSnippet.updated_at.desc())
            .all()
        )
        return [self._to_snippet_response(s) for s in snippets]

    def create_snippet(self, project_id: UUID, workspace_id: UUID, data: SnippetCreate) -> SnippetResponse:
        self._check_access(project_id, workspace_id)
        snippet = WorkspaceSnippet(
            workspace_id=workspace_id,
            title=data.title.strip(),
            language=data.language or "javascript",
            code=data.code or "",
            description=data.description,
            tags=list(data.tags or []),
            created_by=self.user_id,
        )
        self.db.add(snippet)
        self.db.commit()
        self.db.refresh(snippet)
        self._log_activity(workspace_id, "created", "snippet", str(snippet.id), f"Добавил(а) сниппет «{snippet.title}»")
        return self._to_snippet_response(snippet)

    def update_snippet(self, project_id: UUID, workspace_id: UUID, snippet_id: UUID, data: SnippetUpdate) -> SnippetResponse:
        self._check_access(project_id, workspace_id)
        snippet = (
            self.db.query(WorkspaceSnippet)
            .filter(WorkspaceSnippet.id == snippet_id, WorkspaceSnippet.workspace_id == workspace_id)
            .options(selectinload(WorkspaceSnippet.creator))
            .first()
        )
        if not snippet:
            raise HTTPException(status_code=404, detail="Сниппет не найден")
        if data.title is not None:
            snippet.title = data.title.strip()
        if data.language is not None:
            snippet.language = data.language
        if data.code is not None:
            snippet.code = data.code
        if data.description is not None:
            snippet.description = data.description
        if data.tags is not None:
            snippet.tags = list(data.tags)
        snippet.updated_at = datetime.now(UTC)
        self.db.commit()
        self.db.refresh(snippet)
        return self._to_snippet_response(snippet)

    def delete_snippet(self, project_id: UUID, workspace_id: UUID, snippet_id: UUID) -> Dict[str, Any]:
        self._check_access(project_id, workspace_id)
        snippet = (
            self.db.query(WorkspaceSnippet)
            .filter(WorkspaceSnippet.id == snippet_id, WorkspaceSnippet.workspace_id == workspace_id)
            .first()
        )
        if not snippet:
            raise HTTPException(status_code=404, detail="Сниппет не найден")
        self.db.delete(snippet)
        self.db.commit()
        return {"success": True, "id": str(snippet_id)}

    @staticmethod
    def _to_snippet_response(s: WorkspaceSnippet) -> SnippetResponse:
        return SnippetResponse(
            id=s.id,
            workspace_id=s.workspace_id,
            title=s.title,
            language=s.language,
            code=s.code,
            description=s.description,
            tags=list(s.tags or []),
            created_by=s.created_by,
            creator_name=_format_user_name(s.creator),
            created_at=s.created_at,
            updated_at=s.updated_at,
        )

    # ============ TEAM POLLS ============

    def list_polls(self, project_id: UUID, workspace_id: UUID) -> List[PollResponse]:
        self._check_access(project_id, workspace_id)
        polls = (
            self.db.query(WorkspacePoll)
            .filter(WorkspacePoll.workspace_id == workspace_id)
            .options(selectinload(WorkspacePoll.creator))
            .order_by(WorkspacePoll.created_at.desc())
            .all()
        )
        return [self._to_poll_response(p) for p in polls]

    async def create_poll(self, project_id: UUID, workspace_id: UUID, data: PollCreate) -> PollResponse:
        self._check_access(project_id, workspace_id)
        options = [
            {"id": f"opt_{i}_{str(uuid4())[:6]}", "text": text.strip(), "votes": []}
            for i, text in enumerate(data.options)
            if text.strip()
        ]
        if len(options) < 2:
            raise HTTPException(status_code=400, detail="Добавьте минимум 2 варианта ответа")
        poll = WorkspacePoll(
            workspace_id=workspace_id,
            question=data.question.strip(),
            options=options,
            allow_multiple=bool(data.allow_multiple),
            is_closed=False,
            created_by=self.user_id,
        )
        self.db.add(poll)
        self.db.commit()
        self.db.refresh(poll)
        self._log_activity(workspace_id, "created", "poll", str(poll.id), f"Создал(а) опрос «{poll.question}»")
        resp = self._to_poll_response(poll)
        await self._broadcast_studio_event(workspace_id, "workspace_poll_updated", {"poll": resp.model_dump(mode="json")})
        return resp

    async def vote_poll(self, project_id: UUID, workspace_id: UUID, poll_id: UUID, option_id: str) -> PollResponse:
        self._check_access(project_id, workspace_id)
        poll = (
            self.db.query(WorkspacePoll)
            .filter(WorkspacePoll.id == poll_id, WorkspacePoll.workspace_id == workspace_id)
            .options(selectinload(WorkspacePoll.creator))
            .first()
        )
        if not poll:
            raise HTTPException(status_code=404, detail="Опрос не найден")
        if poll.is_closed:
            raise HTTPException(status_code=400, detail="Голосование закрыто")

        new_options = []
        found = False
        for opt in (poll.options or []):
            opt_copy = {"id": opt["id"], "text": opt["text"], "votes": list(opt.get("votes") or [])}
            if opt_copy["id"] == option_id:
                found = True
                if self.user_id in opt_copy["votes"]:
                    opt_copy["votes"] = [u for u in opt_copy["votes"] if u != self.user_id]
                else:
                    opt_copy["votes"].append(self.user_id)
            elif not poll.allow_multiple:
                opt_copy["votes"] = [u for u in opt_copy["votes"] if u != self.user_id]
            new_options.append(opt_copy)

        if not found:
            raise HTTPException(status_code=404, detail="Вариант ответа не найден")

        poll.options = new_options
        self.db.commit()
        self.db.refresh(poll)
        resp = self._to_poll_response(poll)
        await self._broadcast_studio_event(workspace_id, "workspace_poll_updated", {"poll": resp.model_dump(mode="json")})
        return resp

    async def close_poll(self, project_id: UUID, workspace_id: UUID, poll_id: UUID) -> PollResponse:
        self._check_access(project_id, workspace_id)
        poll = (
            self.db.query(WorkspacePoll)
            .filter(WorkspacePoll.id == poll_id, WorkspacePoll.workspace_id == workspace_id)
            .options(selectinload(WorkspacePoll.creator))
            .first()
        )
        if not poll:
            raise HTTPException(status_code=404, detail="Опрос не найден")
        poll.is_closed = not poll.is_closed
        self.db.commit()
        self.db.refresh(poll)
        resp = self._to_poll_response(poll)
        await self._broadcast_studio_event(workspace_id, "workspace_poll_updated", {"poll": resp.model_dump(mode="json")})
        return resp

    async def delete_poll(self, project_id: UUID, workspace_id: UUID, poll_id: UUID) -> Dict[str, Any]:
        self._check_access(project_id, workspace_id)
        poll = (
            self.db.query(WorkspacePoll)
            .filter(WorkspacePoll.id == poll_id, WorkspacePoll.workspace_id == workspace_id)
            .first()
        )
        if not poll:
            raise HTTPException(status_code=404, detail="Опрос не найден")
        self.db.delete(poll)
        self.db.commit()
        return {"success": True, "id": str(poll_id)}

    @staticmethod
    def _to_poll_response(p: WorkspacePoll) -> PollResponse:
        return PollResponse(
            id=p.id,
            workspace_id=p.workspace_id,
            question=p.question,
            options=list(p.options or []),
            allow_multiple=bool(p.allow_multiple),
            is_closed=bool(p.is_closed),
            created_by=p.created_by,
            creator_name=_format_user_name(p.creator),
            created_at=p.created_at,
        )

    # ============ ACTIVITY LOG ============

    def list_activity(self, project_id: UUID, workspace_id: UUID, limit: int = 40) -> List[ActivityResponse]:
        self._check_access(project_id, workspace_id)
        rows = (
            self.db.query(WorkspaceActivity)
            .filter(WorkspaceActivity.workspace_id == workspace_id)
            .options(selectinload(WorkspaceActivity.user))
            .order_by(WorkspaceActivity.created_at.desc())
            .limit(limit)
            .all()
        )
        return [
            ActivityResponse(
                id=r.id,
                workspace_id=r.workspace_id,
                user_id=r.user_id,
                user_name=_format_user_name(r.user),
                action=r.action,
                entity_type=r.entity_type,
                entity_id=r.entity_id,
                summary=r.summary,
                created_at=r.created_at,
            )
            for r in rows
        ]


def get_studio_service(
        db: Session = Depends(get_db),
        user_id: int = Depends(verify_token),
) -> WorkspaceStudioService:
    return WorkspaceStudioService(db=db, user_id=user_id)
