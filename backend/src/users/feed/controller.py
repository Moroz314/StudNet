from fastapi import APIRouter, Depends, HTTPException, Query, status
from typing import Optional, List
from .service import get_user_feed_service, FeedService
from .schemas import *
from ..auth.service.utils import verify_token

user_feed_router = APIRouter()


@user_feed_router.get("/feed/users", response_model=UserFeedResponse)
async def get_user_feed(
        page: int = Query(1, ge=1),
        page_size: int = Query(20, ge=1, le=100),
        name: Optional[str] = Query(None),
        lastname: Optional[str] = Query(None),
        username: Optional[str] = Query(None),
        university: Optional[str] = Query(None),
        faculty: Optional[str] = Query(None),
        course: Optional[int] = Query(None, ge=1, le=6),
        min_course: Optional[int] = Query(None, ge=1, le=6),
        max_course: Optional[int] = Query(None, ge=1, le=6),
        interests: Optional[List[str]] = Query(None),
        skills: Optional[List[str]] = Query(None),
        sort_by: SortField = Query(SortField.CREATED_AT),
        sort_order: SortOrder = Query(SortOrder.DESC),
        service: FeedService = Depends(get_user_feed_service),
        user_id=Depends(verify_token)
):
    try:
        filters = UserFeedFilter(
            name=name,
            lastname=lastname,
            username=username,
            university=university,
            faculty=faculty,
            course=course,
            min_course=min_course,
            max_course=max_course,
            interests=interests,
            skills=skills,
        )
        query = UserFeedQuery(
            page=page,
            page_size=page_size,
            filters=filters,
            sort_by=sort_by,
            sort_order=sort_order,
        )
        return await service.get_user_feed(query)

    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Ошибка при получении ленты пользователей: {str(e)}"
        )


@user_feed_router.get("/search/users", response_model=UserFeedResponse)
async def search_users(
        q: str = Query(..., min_length=1, max_length=100, description="Поисковый запрос"),
        page: int = Query(1, ge=1, description="Номер страницы"),
        page_size: int = Query(20, ge=1, le=100, description="Размер страницы"),
        service: FeedService = Depends(get_user_feed_service),
        user_id=Depends(verify_token)
):
    try:
        query = SearchUsersQuery(
            query=q,
            page=page,
            page_size=page_size
        )
        return await service.search_users(query)

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Ошибка при поиске пользователей: {str(e)}"
        )
