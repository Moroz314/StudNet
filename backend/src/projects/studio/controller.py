from fastapi import APIRouter, Depends, Query, status
from typing import List
from uuid import UUID

from .schemas import (
    BoardCreate, BoardUpdate, BoardResponse,
    DocCreate, DocUpdate, DocResponse,
    SnippetCreate, SnippetUpdate, SnippetResponse,
    PollCreate, PollVoteRequest, PollResponse,
    ActivityResponse,
)
from .service import WorkspaceStudioService, get_studio_service

studio_router = APIRouter(
    prefix="/projects/{project_id}/workspaces/{workspace_id}",
    tags=["Workspace Studio"]
)


# ============ WHITEBOARDS ============

@studio_router.get("/boards", response_model=List[BoardResponse])
async def list_boards(
        project_id: UUID,
        workspace_id: UUID,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return service.list_boards(project_id, workspace_id)


@studio_router.post("/boards", response_model=BoardResponse, status_code=status.HTTP_201_CREATED)
async def create_board(
        project_id: UUID,
        workspace_id: UUID,
        data: BoardCreate,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return await service.create_board(project_id, workspace_id, data)


@studio_router.get("/boards/{board_id}", response_model=BoardResponse)
async def get_board(
        project_id: UUID,
        workspace_id: UUID,
        board_id: UUID,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return service.get_board(project_id, workspace_id, board_id)


@studio_router.put("/boards/{board_id}", response_model=BoardResponse)
async def update_board(
        project_id: UUID,
        workspace_id: UUID,
        board_id: UUID,
        data: BoardUpdate,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return await service.update_board(project_id, workspace_id, board_id, data)


@studio_router.delete("/boards/{board_id}")
async def delete_board(
        project_id: UUID,
        workspace_id: UUID,
        board_id: UUID,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return await service.delete_board(project_id, workspace_id, board_id)


# ============ WIKI / DOCS ============

@studio_router.get("/docs", response_model=List[DocResponse])
async def list_docs(
        project_id: UUID,
        workspace_id: UUID,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return service.list_docs(project_id, workspace_id)


@studio_router.post("/docs", response_model=DocResponse, status_code=status.HTTP_201_CREATED)
async def create_doc(
        project_id: UUID,
        workspace_id: UUID,
        data: DocCreate,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return await service.create_doc(project_id, workspace_id, data)


@studio_router.put("/docs/{doc_id}", response_model=DocResponse)
async def update_doc(
        project_id: UUID,
        workspace_id: UUID,
        doc_id: UUID,
        data: DocUpdate,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return await service.update_doc(project_id, workspace_id, doc_id, data)


@studio_router.delete("/docs/{doc_id}")
async def delete_doc(
        project_id: UUID,
        workspace_id: UUID,
        doc_id: UUID,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return await service.delete_doc(project_id, workspace_id, doc_id)


# ============ CODE SNIPPETS ============

@studio_router.get("/snippets", response_model=List[SnippetResponse])
async def list_snippets(
        project_id: UUID,
        workspace_id: UUID,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return service.list_snippets(project_id, workspace_id)


@studio_router.post("/snippets", response_model=SnippetResponse, status_code=status.HTTP_201_CREATED)
async def create_snippet(
        project_id: UUID,
        workspace_id: UUID,
        data: SnippetCreate,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return service.create_snippet(project_id, workspace_id, data)


@studio_router.put("/snippets/{snippet_id}", response_model=SnippetResponse)
async def update_snippet(
        project_id: UUID,
        workspace_id: UUID,
        snippet_id: UUID,
        data: SnippetUpdate,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return service.update_snippet(project_id, workspace_id, snippet_id, data)


@studio_router.delete("/snippets/{snippet_id}")
async def delete_snippet(
        project_id: UUID,
        workspace_id: UUID,
        snippet_id: UUID,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return service.delete_snippet(project_id, workspace_id, snippet_id)


# ============ TEAM POLLS ============

@studio_router.get("/polls", response_model=List[PollResponse])
async def list_polls(
        project_id: UUID,
        workspace_id: UUID,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return service.list_polls(project_id, workspace_id)


@studio_router.post("/polls", response_model=PollResponse, status_code=status.HTTP_201_CREATED)
async def create_poll(
        project_id: UUID,
        workspace_id: UUID,
        data: PollCreate,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return await service.create_poll(project_id, workspace_id, data)


@studio_router.post("/polls/{poll_id}/vote", response_model=PollResponse)
async def vote_poll(
        project_id: UUID,
        workspace_id: UUID,
        poll_id: UUID,
        body: PollVoteRequest,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return await service.vote_poll(project_id, workspace_id, poll_id, body.option_id)


@studio_router.post("/polls/{poll_id}/close", response_model=PollResponse)
async def close_poll(
        project_id: UUID,
        workspace_id: UUID,
        poll_id: UUID,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return await service.close_poll(project_id, workspace_id, poll_id)


@studio_router.delete("/polls/{poll_id}")
async def delete_poll(
        project_id: UUID,
        workspace_id: UUID,
        poll_id: UUID,
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return await service.delete_poll(project_id, workspace_id, poll_id)


# ============ ACTIVITY LOG ============

@studio_router.get("/activity", response_model=List[ActivityResponse])
async def list_activity(
        project_id: UUID,
        workspace_id: UUID,
        limit: int = Query(40, ge=1, le=200),
        service: WorkspaceStudioService = Depends(get_studio_service),
):
    return service.list_activity(project_id, workspace_id, limit=limit)
