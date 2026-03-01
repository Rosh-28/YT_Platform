import logging
import os
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile, File, Form
from bson import ObjectId
import aiofiles
from ..database import db
from ..dependencies import get_current_user, get_optional_user
from ..services.video_processor import generate_thumbnail, transcode_all_resolutions

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/videos", tags=["Videos"])

MEDIA_DIR = "media/videos"


def serialize_video(video: dict, current_user_id: str | None = None, username: str | None = None) -> dict:
    """Convert ObjectId fields to strings for JSON serialization."""
    video["id"] = str(video.pop("_id"))
    video["user_id"] = str(video.get("user_id", ""))
    video["username"] = username or video.get("username") or video["user_id"][:8]
    liked_by = video.pop("liked_by", []) or []
    video["liked"] = current_user_id in [str(uid) for uid in liked_by] if current_user_id else False
    # Ensure resolutions dict is always present
    video.setdefault("resolutions", {})
    video.setdefault("transcoding", False)
    return video


@router.post("/upload")
async def upload_video(
    background_tasks: BackgroundTasks,
    title: str = Form(...),
    description: str = Form(""),
    file: UploadFile = File(...),
    user=Depends(get_current_user)
):
    os.makedirs(MEDIA_DIR, exist_ok=True)

    ext = os.path.splitext(file.filename)[-1] or ".mp4"
    file_id = f"{uuid.uuid4()}{ext}"
    file_path = os.path.join(MEDIA_DIR, file_id).replace("\\", "/")

    # Async write to avoid blocking the event loop
    async with aiofiles.open(file_path, "wb") as buffer:
        while chunk := await file.read(1024 * 1024):  # 1 MB chunks
            await buffer.write(chunk)

    # Generate thumbnail via ffmpeg (frame at 1 s, fallback to 0 s)
    thumbnail_path: str | None = None
    try:
        thumbnail_path = await generate_thumbnail(file_path)
    except Exception as exc:
        logger.warning("Thumbnail generation failed for %s: %s", file_path, exc)

    video_doc = {
        "title": title,
        "description": description,
        "file_path": file_path,
        "thumbnail_path": thumbnail_path,
        "user_id": user["_id"],
        "username": user.get("username", ""),
        "views": 0,
        "likes": 0,
        "resolutions": {},
        "transcoding": True,
    }
    result = await db.videos.insert_one(video_doc)
    video_id = str(result.inserted_id)

    # Kick off transcoding in the background so the upload returns immediately
    background_tasks.add_task(_bg_transcode, file_path, video_id)

    return {
        "message": "Video uploaded",
        "id": video_id,
        "thumbnail_path": thumbnail_path,
    }


async def _bg_transcode(file_path: str, video_id: str) -> None:
    """Background task: transcode to multiple resolutions and clear the flag."""
    try:
        await transcode_all_resolutions(file_path, video_id, db)
    except Exception as exc:
        logger.error("Transcoding failed for video %s: %s", video_id, exc)
    finally:
        await db.videos.update_one(
            {"_id": ObjectId(video_id)},
            {"$set": {"transcoding": False}},
        )


@router.get("/")
async def get_all_videos(user=Depends(get_optional_user)):
    current_user_id = str(user["_id"]) if user else None
    videos = []
    async for video in db.videos.find():
        owner = None
        if not video.get("username"):
            owner = await db.users.find_one({"_id": video.get("user_id")}, {"username": 1})
        username = (owner or {}).get("username") if owner else None
        videos.append(serialize_video(video, current_user_id, username))
    return videos


@router.get("/{video_id}")
async def get_video(video_id: str, user=Depends(get_optional_user)):
    try:
        oid = ObjectId(video_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid video id")

    video = await db.videos.find_one({"_id": oid})
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")

    # Increment view count
    await db.videos.update_one({"_id": oid}, {"$inc": {"views": 1}})
    video["views"] += 1

    # Record watch history for authenticated users (upsert = deduplicate, update timestamp)
    if user:
        await db.watch_history.update_one(
            {"user_id": user["_id"], "video_id": oid},
            {"$set": {"watched_at": datetime.now(timezone.utc)}},
            upsert=True,
        )

    current_user_id = str(user["_id"]) if user else None
    owner_username = video.get("username")
    if not owner_username:
        owner = await db.users.find_one({"_id": video.get("user_id")}, {"username": 1})
        owner_username = (owner or {}).get("username")
    return serialize_video(video, current_user_id, owner_username)


@router.get("/{video_id}/resolutions")
async def get_resolutions(video_id: str):
    """Return the current transcoding status and available resolution paths."""
    try:
        oid = ObjectId(video_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid video id")
    video = await db.videos.find_one({"_id": oid}, {"resolutions": 1, "transcoding": 1, "file_path": 1})
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    return {
        "transcoding": video.get("transcoding", False),
        "resolutions": video.get("resolutions") or {},
        "file_path": video.get("file_path", ""),
    }


@router.post("/{video_id}/like")
async def toggle_like(video_id: str, user=Depends(get_current_user)):
    try:
        oid = ObjectId(video_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid video id")

    video = await db.videos.find_one({"_id": oid})
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")

    user_oid = user["_id"]
    liked_by = video.get("liked_by", []) or []
    already_liked = user_oid in liked_by

    if already_liked:
        # Unlike
        await db.videos.update_one(
            {"_id": oid},
            {"$pull": {"liked_by": user_oid}, "$inc": {"likes": -1}}
        )
        liked = False
    else:
        # Like
        await db.videos.update_one(
            {"_id": oid},
            {"$addToSet": {"liked_by": user_oid}, "$inc": {"likes": 1}}
        )
        liked = True

    updated = await db.videos.find_one({"_id": oid}, {"likes": 1})
    return {"liked": liked, "likes": max(updated.get("likes", 0), 0)}


@router.post("/{video_id}/generate-thumbnail")
async def regenerate_thumbnail(video_id: str, user=Depends(get_current_user)):
    """(Re)generate a thumbnail for an existing video using ffmpeg."""
    try:
        oid = ObjectId(video_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid video id")

    video = await db.videos.find_one({"_id": oid})
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    if str(video.get("user_id", "")) != str(user["_id"]):
        raise HTTPException(status_code=403, detail="Not the video owner")

    file_path = video.get("file_path")
    if not file_path or not os.path.exists(os.path.abspath(file_path)):
        raise HTTPException(status_code=422, detail="Video file not found on server")

    try:
        thumbnail_path = await generate_thumbnail(file_path)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Thumbnail generation failed: {exc}")

    await db.videos.update_one({"_id": oid}, {"$set": {"thumbnail_path": thumbnail_path}})
    return {"thumbnail_path": thumbnail_path}


@router.delete("/{video_id}")
async def delete_video(video_id: str, user=Depends(get_current_user)):
    """Delete a video (owner only). Removes files from disk and all associated data."""
    try:
        oid = ObjectId(video_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid video id")

    video = await db.videos.find_one({"_id": oid})
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    if str(video.get("user_id", "")) != str(user["_id"]):
        raise HTTPException(status_code=403, detail="Not the video owner")

    # Remove video file and any transcoded variants
    resolutions = video.get("resolutions") or {}
    paths_to_remove = [video.get("file_path")] + list(resolutions.values())
    if video.get("thumbnail_path"):
        paths_to_remove.append(video["thumbnail_path"])

    for path in paths_to_remove:
        if path:
            abs_path = os.path.abspath(path)
            if os.path.exists(abs_path):
                try:
                    os.remove(abs_path)
                except Exception as exc:
                    logger.warning("Could not remove file %s: %s", abs_path, exc)

    # Remove DB records
    await db.videos.delete_one({"_id": oid})
    await db.comments.delete_many({"video_id": oid})
    await db.watch_history.delete_many({"video_id": oid})

    return {"deleted": True}
