from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime


class UserModel(BaseModel):
    id: Optional[str] = None
    username: str
    email: str
    created_at: Optional[datetime] = None


class VideoModel(BaseModel):
    id: Optional[str] = None
    title: str
    description: Optional[str] = None
    file_path: str
    thumbnail_path: Optional[str] = None
    user_id: str
    views: int = 0
    likes: int = 0
    created_at: Optional[datetime] = None


class CommentModel(BaseModel):
    id: Optional[str] = None
    video_id: str
    user_id: str
    content: str
    created_at: Optional[datetime] = None