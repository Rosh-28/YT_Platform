from pydantic import BaseModel, EmailStr
from typing import Optional


# --- User schemas ---
class UserRegister(BaseModel):
    username: str
    email: str
    password: str


class UserResponse(BaseModel):
    id: str
    username: str
    email: str


class Token(BaseModel):
    access_token: str
    token_type: str


# --- Video schemas ---
class VideoResponse(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    file_path: str
    thumbnail_path: Optional[str] = None
    user_id: str
    views: int = 0
    likes: int = 0


# --- Profile update schema ---
class UpdateProfile(BaseModel):
    channel_description: Optional[str] = None


# --- Comment schemas ---
class CommentCreate(BaseModel):
    content: str
    parent_id: Optional[str] = None


class CommentResponse(BaseModel):
    id: str
    video_id: str
    user_id: str
    username: str
    content: str
    parent_id: Optional[str] = None
    likes: list = []
    dislikes: list = []
