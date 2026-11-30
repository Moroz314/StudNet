from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List, Dict, Any
from uuid import UUID
from datetime import datetime


# ============ WHITEBOARD SCHEMAS ============

class BoardCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    template: str = Field(default="blank", max_length=64)
    data: Optional[Dict[str, Any]] = None


class BoardUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    data: Optional[Dict[str, Any]] = None


class BoardResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    name: str
    description: Optional[str] = None
    template: str = "blank"
    data: Dict[str, Any] = Field(default_factory=dict)
    created_by: Optional[int] = None
    updated_by: Optional[int] = None
    creator_name: Optional[str] = None
    editor_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime


# ============ WIKI / DOCS SCHEMAS ============

class DocCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    icon: str = Field(default="file", max_length=32)
    content: Optional[str] = None
    template: Optional[str] = None
    parent_id: Optional[UUID] = None
    tags: List[str] = Field(default_factory=list)
    is_pinned: bool = False


class DocUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    icon: Optional[str] = Field(None, max_length=32)
    content: Optional[str] = None
    parent_id: Optional[UUID] = None
    tags: Optional[List[str]] = None
    is_pinned: Optional[bool] = None


class DocResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    parent_id: Optional[UUID] = None
    title: str
    icon: str = "file"
    content: str = ""
    tags: List[str] = Field(default_factory=list)
    is_pinned: bool = False
    created_by: Optional[int] = None
    updated_by: Optional[int] = None
    creator_name: Optional[str] = None
    editor_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime


# ============ CODE SNIPPETS SCHEMAS ============

class SnippetCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    language: str = Field(default="javascript", max_length=64)
    code: str = Field(default="")
    description: Optional[str] = None
    tags: List[str] = Field(default_factory=list)


class SnippetUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    language: Optional[str] = Field(None, max_length=64)
    code: Optional[str] = None
    description: Optional[str] = None
    tags: Optional[List[str]] = None


class SnippetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    title: str
    language: str
    code: str
    description: Optional[str] = None
    tags: List[str] = Field(default_factory=list)
    created_by: Optional[int] = None
    creator_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime


# ============ POLLS SCHEMAS ============

class PollCreate(BaseModel):
    question: str = Field(..., min_length=1, max_length=500)
    options: List[str] = Field(..., min_length=2, max_length=10)
    allow_multiple: bool = False


class PollVoteRequest(BaseModel):
    option_id: str


class PollResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    question: str
    options: List[Dict[str, Any]] = Field(default_factory=list)
    allow_multiple: bool = False
    is_closed: bool = False
    created_by: Optional[int] = None
    creator_name: Optional[str] = None
    created_at: datetime


# ============ ACTIVITY SCHEMAS ============

class ActivityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    workspace_id: UUID
    user_id: Optional[int] = None
    user_name: Optional[str] = None
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    summary: str
    created_at: datetime
