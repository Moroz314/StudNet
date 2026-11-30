"""Idempotent demo dataset seeder for StudNet.

Usage inside Docker container:
    docker compose exec backend python -m src.seed_demo

Or enable automatically on startup via environment variable:
    SEED_DEMO_DATA=true
"""

from datetime import datetime, date, timedelta, UTC
import logging

from .database.core import SessionLocal
from .database import models as m
from .users.auth.service.utils import get_password_hash
from .projects.studio.service import _board_template_data, _doc_template_content

logger = logging.getLogger(__name__)


def seed_demo_data() -> bool:
    """Populate realistic demo accounts, projects, Workspace Studio, chats, vacancies, and hackathons.

    Returns True if new demo data was inserted, False if demo data already existed.
    """
    db = SessionLocal()
    try:
        if db.query(m.User).filter(m.User.email == "demo@studnet.ru").first():
            logger.info("Demo dataset already exists — skipping seed.")
            print("DEMO_ALREADY_EXISTS")
            return False

        now = datetime.now(UTC)
        demo_pw = get_password_hash("demo123456")

        # 1. Users & Profiles
        u1 = m.User(email="demo@studnet.ru", password=demo_pw)
        u2 = m.User(email="anna@studnet.ru", password=demo_pw)
        u3 = m.User(email="max@studnet.ru", password=demo_pw)
        db.add_all([u1, u2, u3])
        db.flush()

        p1 = m.UserProfile(
            user_id=u1.id,
            name="Алексей",
            lastname="Морозов",
            username="alex_dev",
            birth_date=date(2003, 5, 14),
            university="ИТМО",
            faculty="ФИТиП",
            course=3,
            info="Fullstack-разработчик, создаю AI-продукты и веб-платформы на React + FastAPI.",
            links=["https://github.com/Moroz314", "https://t.me/alex_dev"],
            interests=["AI", "Web3", "Startups", "System Design"],
            skills=["React", "Python", "FastAPI", "PostgreSQL", "Docker"],
        )
        p2 = m.UserProfile(
            user_id=u2.id,
            name="Анна",
            lastname="Соколова",
            username="anna_ui",
            birth_date=date(2004, 2, 20),
            university="ВШЭ",
            faculty="Школа дизайна",
            course=2,
            info="Product & UI/UX дизайнер, проектирую дизайн-системы, прототипы и интерактивные интерфейсы.",
            links=["https://t.me/anna_ui"],
            interests=["UI/UX", "Design Systems", "EdTech"],
            skills=["Figma", "Framer", "Tailwind CSS", "Prototyping"],
        )
        p3 = m.UserProfile(
            user_id=u3.id,
            name="Максим",
            lastname="Волков",
            username="max_ml",
            birth_date=date(2002, 11, 3),
            university="МФТИ",
            faculty="ФПМИ",
            course=4,
            info="ML-инженер, специализируюсь на LLM-агентах, NLP и высоконагруженных сервисах.",
            links=["https://github.com/maxml"],
            interests=["LLM", "NLP", "Hackathons"],
            skills=["PyTorch", "Python", "Transformers", "Redis"],
        )
        db.add_all([p1, p2, p3])
        db.flush()

        # 2. Friendships
        db.add_all([
            m.Relationship(
                user_id=min(u1.id, u2.id),
                related_user_id=max(u1.id, u2.id),
                status=m.RelationshipStatus.FRIEND.value,
                action_user_id=u1.id,
            ),
            m.Relationship(
                user_id=min(u1.id, u3.id),
                related_user_id=max(u1.id, u3.id),
                status=m.RelationshipStatus.FRIEND.value,
                action_user_id=u1.id,
            ),
        ])

        # 3. Main Showcase Project (Published to Feed)
        proj = m.Project(
            name="StudNet AI Platform",
            description="Интеллектуальная платформа для студенческих команд с интерактивной доской уровня Miro, базой знаний Wiki, Канбаном и real-time мессенджером.",
            category="technology",
            status="published",
            created_by=u1.id,
            tags=["React", "FastAPI", "AI", "WebSockets"],
            links=["https://github.com/Moroz314/StudNet"],
            github_links=["https://github.com/Moroz314/StudNet"],
        )
        proj2 = m.Project(
            name="Campus Navigator 3D",
            description="Интерактивная 3D-карта университетского кампуса с поиском аудиторий, расписанием и маршрутами для первокурсников.",
            category="education",
            status="published",
            created_by=u2.id,
            tags=["Three.js", "Maps", "TypeScript", "EdTech"],
            links=["https://github.com/Moroz314/StudNet"],
            github_links=["https://github.com/Moroz314/StudNet"],
        )
        db.add_all([proj, proj2])
        db.flush()

        # Feed Posts + real Likes + Comment (so Trending & Feed shine!)
        post1 = m.ProjectPost(
            project_id=proj.id,
            description=proj.description,
            github_links=["https://github.com/Moroz314/StudNet"],
            likes_count=3,
            published_at=now - timedelta(hours=6),
        )
        post2 = m.ProjectPost(
            project_id=proj2.id,
            description=proj2.description,
            github_links=["https://github.com/Moroz314/StudNet"],
            likes_count=2,
            published_at=now - timedelta(hours=3),
        )
        db.add_all([post1, post2])
        db.flush()

        db.add_all([
            m.ProjectLike(post_id=post1.id, user_id=u1.id, created_at=now - timedelta(hours=5)),
            m.ProjectLike(post_id=post1.id, user_id=u2.id, created_at=now - timedelta(hours=4)),
            m.ProjectLike(post_id=post1.id, user_id=u3.id, created_at=now - timedelta(hours=2)),
            m.ProjectLike(post_id=post2.id, user_id=u1.id, created_at=now - timedelta(hours=2)),
            m.ProjectLike(post_id=post2.id, user_id=u3.id, created_at=now - timedelta(hours=1)),
            m.Comment(
                post_id=post1.id,
                user_id=u3.id,
                content="Встроенная доска прямо в воркспейсе — пушка! Очень удобно проектировать архитектуру с командой.",
                likes_count=1,
            ),
        ])

        # 4. Project Participants
        pp1 = m.ProjectParticipant(project_id=proj.id, user_id=u1.id, role="developer", status="owner")
        pp2 = m.ProjectParticipant(project_id=proj.id, user_id=u2.id, role="designer", status="admin")
        pp3 = m.ProjectParticipant(project_id=proj.id, user_id=u3.id, role="other", status="editor")
        pp4 = m.ProjectParticipant(project_id=proj2.id, user_id=u2.id, role="designer", status="owner")
        pp5 = m.ProjectParticipant(project_id=proj2.id, user_id=u1.id, role="developer", status="editor")
        db.add_all([pp1, pp2, pp3, pp4, pp5])
        db.flush()

        # 5. Chats & Telegram-grade Messages (Pinned + Reactions)
        ws_chat = m.Chat(
            name="Core Team — StudNet AI",
            type="group",
            created_by=u1.id,
            description="Рабочий чат основной команды разработки",
        )
        dm_chat = m.Chat(name="Личный чат", type="private", created_by=u1.id)
        db.add_all([ws_chat, dm_chat])
        db.flush()

        cp1 = m.ChatParticipant(chat_id=ws_chat.id, user_id=u1.id, role="owner")
        cp2 = m.ChatParticipant(chat_id=ws_chat.id, user_id=u2.id, role="admin")
        cp3 = m.ChatParticipant(chat_id=ws_chat.id, user_id=u3.id, role="member")
        db.add_all([
            cp1, cp2, cp3,
            m.ChatParticipant(chat_id=dm_chat.id, user_id=u1.id, role="member"),
            m.ChatParticipant(chat_id=dm_chat.id, user_id=u2.id, role="member"),
        ])
        db.flush()

        db.add_all([
            m.Message(
                chat_id=ws_chat.id,
                user_id=u2.id,
                content="Ребята, выкатила обновлённый дизайн Workspace Studio! Посмотрите интерактивную доску 🔥",
                message_type="text",
                created_at=now - timedelta(minutes=25),
                reactions={"🔥": [u1.id, u3.id], "❤️": [u1.id]},
                is_pinned=True,
                pinned_at=now - timedelta(minutes=20),
                pinned_by=u1.id,
            ),
            m.Message(
                chat_id=ws_chat.id,
                user_id=u3.id,
                content="Огонь! Я уже добавил архитектурную схему на доску и залил сниппет для деплоя.",
                message_type="text",
                created_at=now - timedelta(minutes=12),
                reactions={"👍": [u2.id]},
            ),
            m.Message(
                chat_id=ws_chat.id,
                user_id=u1.id,
                content="Супер, сегодня финализируем релиз к хакатону 🚀",
                message_type="text",
                created_at=now - timedelta(minutes=4),
            ),
            m.Message(
                chat_id=dm_chat.id,
                user_id=u2.id,
                content="Привет! Попробуй нажать Ctrl+K для быстрого поиска по платформе и зацени переключение темы ☀️/🌙",
                message_type="text",
                created_at=now - timedelta(minutes=8),
            ),
        ])

        # 6. Workspace Studio (Boards, Wiki, Tasks, Snippets, Polls, Activity)
        ws = m.ProjectWorkspace(
            project_id=proj.id,
            name="Основная разработка",
            description="Спринты, интерактивные доски, Wiki-документация и код команды.",
            is_main=True,
            chat_id=ws_chat.id,
            links=["https://figma.com", "https://github.com/Moroz314/StudNet"],
            github_links=["https://github.com/Moroz314/StudNet"],
        )
        db.add(ws)
        db.flush()

        db.add_all([
            m.WorkspaceParticipant(workspace_id=ws.id, project_participant_id=pp1.id, workspace_chat_participant_id=cp1.id),
            m.WorkspaceParticipant(workspace_id=ws.id, project_participant_id=pp2.id, workspace_chat_participant_id=cp2.id),
            m.WorkspaceParticipant(workspace_id=ws.id, project_participant_id=pp3.id, workspace_chat_participant_id=cp3.id),
        ])

        db.add_all([
            m.Task(
                workspace_id=ws.id,
                created_by=u1.id,
                title="Спроектировать архитектуру WebSocket",
                description="Масштабируемая доставка сообщений, presence и синхронизация досок.",
                task_type="task",
                priority="high",
                status="done",
                estimated_hours=8,
                actual_hours=7,
                assignees=[u1.id],
                tags=["backend", "websocket"],
                checklist=[
                    {"id": "1", "text": "Убрать утечку БД-сессий", "done": True},
                    {"id": "2", "text": "Добавить presence_snapshot", "done": True},
                ],
            ),
            m.Task(
                workspace_id=ws.id,
                created_by=u2.id,
                title="Сделать встроенную доску уровня Miro",
                description="Стикеры, фигуры, стрелки, шаблоны и экспорт в PNG.",
                task_type="task",
                priority="urgent",
                status="in_progress",
                deadline=now + timedelta(days=2),
                estimated_hours=12,
                actual_hours=6,
                assignees=[u1.id, u2.id],
                tags=["frontend", "whiteboard"],
                checklist=[
                    {"id": "1", "text": "Инструменты рисования", "done": True},
                    {"id": "2", "text": "Экспорт PNG", "done": True},
                    {"id": "3", "text": "Импорт задач Канбана", "done": False},
                ],
            ),
            m.Task(
                workspace_id=ws.id,
                created_by=u3.id,
                title="Подготовить питч-дек к хакатону",
                description="Собрать метрики, демо-сценарий и слайды для жюри.",
                task_type="task",
                priority="medium",
                status="review",
                deadline=now + timedelta(days=4),
                estimated_hours=5,
                actual_hours=4,
                assignees=[u2.id, u3.id],
                tags=["pitch", "hackathon"],
            ),
            m.Task(
                workspace_id=ws.id,
                created_by=u1.id,
                title="Интегрировать AI-ассистента в Wiki",
                description="Автогенерация заметок созвонов и резюме задач.",
                task_type="idea",
                priority="low",
                status="idea",
                assignees=[u3.id],
                tags=["ai", "wiki"],
            ),
            m.Task(
                workspace_id=ws.id,
                created_by=u1.id,
                title="Нагрузочное тестирование чатов",
                description="Проверить 500 одновременных WS-клиентов.",
                task_type="task",
                priority="high",
                status="todo",
                deadline=now + timedelta(days=3),
                estimated_hours=6,
                assignees=[u1.id, u3.id],
                tags=["qa", "performance"],
            ),
        ])

        db.add_all([
            m.WorkspaceBoard(
                workspace_id=ws.id,
                name="Архитектура StudNet",
                template="architecture",
                data=_board_template_data("architecture"),
                created_by=u1.id,
                updated_by=u1.id,
            ),
            m.WorkspaceBoard(
                workspace_id=ws.id,
                name="Брейншторм MVP",
                template="brainstorm",
                data=_board_template_data("brainstorm"),
                created_by=u2.id,
                updated_by=u2.id,
            ),
        ])

        db.add_all([
            m.WorkspaceDoc(
                workspace_id=ws.id,
                title="Техническое задание (PRD)",
                icon="book",
                content=_doc_template_content("prd"),
                is_pinned=True,
                created_by=u1.id,
                updated_by=u1.id,
            ),
            m.WorkspaceDoc(
                workspace_id=ws.id,
                title="Онбординг команды",
                icon="compass",
                content=_doc_template_content("onboarding"),
                created_by=u2.id,
                updated_by=u2.id,
            ),
        ])

        db.add(
            m.WorkspaceSnippet(
                workspace_id=ws.id,
                title="Быстрый деплой Docker Compose",
                language="bash",
                description="Обновление и пересборка всех сервисов на сервере",
                code="git pull origin main\ndocker compose up -d --build\ndocker compose logs -f --tail 50 backend",
                tags=["deploy", "docker"],
                created_by=u1.id,
            )
        )

        db.add(
            m.WorkspacePoll(
                workspace_id=ws.id,
                question="Какую фичу делаем следующей после хакатона?",
                options=[
                    {"id": "o1", "text": "Голосовые и видеозвонки WebRTC", "votes": [u1.id, u2.id]},
                    {"id": "o2", "text": "AI-саммари чатов и задач", "votes": [u3.id]},
                    {"id": "o3", "text": "Мобильное приложение PWA", "votes": []},
                ],
                allow_multiple=False,
                is_closed=False,
                created_by=u1.id,
            )
        )

        db.add_all([
            m.WorkspaceActivity(workspace_id=ws.id, user_id=u1.id, action="created", entity_type="board", summary="Создал(а) доску «Архитектура StudNet»"),
            m.WorkspaceActivity(workspace_id=ws.id, user_id=u2.id, action="created", entity_type="doc", summary="Добавил(а) документ «Онбординг команды»"),
            m.WorkspaceActivity(workspace_id=ws.id, user_id=u3.id, action="created", entity_type="poll", summary="Запустил(а) командное голосование"),
        ])

        # 7. Vacancy Announcement
        db.add(
            m.Announcement(
                title="Ищем Frontend-разработчика (React + Canvas) в StudNet AI",
                content="Развиваем встроенный графический редактор досок, Канбан и real-time мессенджер. Крутая студенческая команда и участие в хакатонах!",
                questions=[
                    "Расскажите о вашем опыте с React/TypeScript",
                    "Скиньте ссылку на GitHub или пет-проект",
                ],
                project_id=proj.id,
                workspace_id=ws.id,
                status="active",
                created_by=u1.id,
            )
        )

        # 8. Hackathons / Championships
        db.add_all([
            m.Championship(
                title="StudNet AI & Product Hackathon 2026",
                description="Создайте лучший студенческий сервис для обучения, карьеры или командной работы. Оценивается рабочий прототип, архитектура и UX!",
                status="active",
                max_winners=3,
                max_participants=50,
                prize_amount=300000,
                prize_distribution=[150000, 100000, 50000],
                created_by=u1.id,
                deadline=now + timedelta(days=14),
            ),
            m.Championship(
                title="Campus EdTech Sprint",
                description="48-часовой спринт по созданию инструментов для автоматизации учёбы и студенческих клубов.",
                status="active",
                max_winners=2,
                max_participants=30,
                prize_amount=150000,
                prize_distribution=[100000, 50000],
                created_by=u2.id,
                deadline=now + timedelta(days=21),
            ),
        ])

        db.commit()
        logger.info("Demo dataset seeded successfully (demo@studnet.ru / demo123456).")
        print(f"DEMO_SEEDED_OK project={proj.id} workspace={ws.id}")
        return True
    finally:
        db.close()


if __name__ == "__main__":
    seed_demo_data()
