from datetime import datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, HTTPException, Depends
from fastapi.security import OAuth2PasswordRequestForm
from ..database import db
from ..auth import hash_password, verify_password, create_access_token
from ..schemas import UserRegister, Token, UpdateProfile
from ..dependencies import get_current_user, get_optional_user

router = APIRouter(prefix="/users", tags=["Users"])


@router.post("/register")
async def register(body: UserRegister):
    if await db.users.find_one({"email": body.email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    if await db.users.find_one({"username": body.username}):
        raise HTTPException(status_code=400, detail="Username already taken")

    user = {
        "username": body.username,
        "email": body.email,
        "password_hash": hash_password(body.password)
    }
    result = await db.users.insert_one(user)
    return {"message": "User created", "id": str(result.inserted_id)}


@router.post("/login", response_model=Token)
async def login(form_data: OAuth2PasswordRequestForm = Depends()):
    user = await db.users.find_one({"username": form_data.username})
    if not user or not verify_password(form_data.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token({"sub": str(user["_id"])})
    return {"access_token": token, "token_type": "bearer"}


# ── Watch history (must come before /{user_id} routes) ───

@router.get("/me/history")
async def get_watch_history(user=Depends(get_current_user)):
    """Returns the authenticated user's watch history, most recent first (max 100)."""
    pipeline = [
        {"$match": {"user_id": user["_id"]}},
        {"$sort": {"watched_at": -1}},
        {"$limit": 100},
        {
            "$lookup": {
                "from": "videos",
                "localField": "video_id",
                "foreignField": "_id",
                "as": "video",
            }
        },
        {"$unwind": "$video"},
        {
            "$project": {
                "_id": 0,
                "watched_at": 1,
                "video_id": {"$toString": "$video._id"},
                "title": "$video.title",
                "thumbnail_path": "$video.thumbnail_path",
                "username": "$video.username",
                "views": "$video.views",
            }
        },
    ]
    results = []
    async for doc in db.watch_history.aggregate(pipeline):
        results.append(doc)
    return results


@router.delete("/me/history")
async def clear_watch_history(user=Depends(get_current_user)):
    result = await db.watch_history.delete_many({"user_id": user["_id"]})
    return {"deleted": result.deleted_count}


@router.delete("/me/history/{video_id}")
async def remove_history_item(video_id: str, user=Depends(get_current_user)):
    try:
        video_oid = ObjectId(video_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid video id")
    await db.watch_history.delete_one({"user_id": user["_id"], "video_id": video_oid})
    return {"deleted": True}


# ── Channel info ─────────────────────────────────────────

@router.get("/{user_id}/channel")
async def get_channel(user_id: str, user=Depends(get_optional_user)):
    try:
        oid = ObjectId(user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user id")

    channel = await db.users.find_one({"_id": oid}, {"username": 1, "channel_description": 1})
    if not channel:
        raise HTTPException(status_code=404, detail="User not found")

    subscriber_count = await db.subscriptions.count_documents({"channel_id": oid})
    is_subscribed = False
    if user:
        is_subscribed = (
            await db.subscriptions.find_one(
                {"subscriber_id": user["_id"], "channel_id": oid}
            )
        ) is not None

    return {
        "user_id": str(oid),
        "username": channel.get("username", ""),
        "channel_description": channel.get("channel_description") or "",
        "subscriber_count": subscriber_count,
        "is_subscribed": is_subscribed,
    }


@router.get("/{user_id}/videos")
async def get_user_videos(user_id: str, user=Depends(get_optional_user)):
    """Return all videos uploaded by a specific user."""
    try:
        oid = ObjectId(user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user id")

    current_user_id = str(user["_id"]) if user else None
    videos = []
    async for video in db.videos.find({"user_id": oid}).sort("_id", -1):
        owner_username = video.get("username")
        if not owner_username:
            owner = await db.users.find_one({"_id": video.get("user_id")}, {"username": 1})
            owner_username = (owner or {}).get("username")
        v = dict(video)
        v["id"] = str(v.pop("_id"))
        v["user_id"] = str(v.get("user_id", ""))
        v["username"] = owner_username or v["user_id"][:8]
        liked_by = v.pop("liked_by", []) or []
        v["liked"] = current_user_id in [str(uid) for uid in liked_by] if current_user_id else False
        v.setdefault("resolutions", {})
        v.setdefault("transcoding", False)
        videos.append(v)
    return videos


@router.put("/me/profile")
async def update_profile(body: UpdateProfile, user=Depends(get_current_user)):
    """Update the authenticated user's channel description."""
    update_data = {}
    if body.channel_description is not None:
        update_data["channel_description"] = body.channel_description
    if not update_data:
        raise HTTPException(status_code=400, detail="Nothing to update")
    await db.users.update_one({"_id": user["_id"]}, {"$set": update_data})
    return {"message": "Profile updated"}


@router.post("/{user_id}/subscribe")
async def toggle_subscribe(user_id: str, user=Depends(get_current_user)):
    try:
        channel_oid = ObjectId(user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user id")

    if user["_id"] == channel_oid:
        raise HTTPException(status_code=400, detail="Cannot subscribe to yourself")

    channel = await db.users.find_one({"_id": channel_oid}, {"_id": 1})
    if not channel:
        raise HTTPException(status_code=404, detail="User not found")

    existing = await db.subscriptions.find_one(
        {"subscriber_id": user["_id"], "channel_id": channel_oid}
    )
    if existing:
        await db.subscriptions.delete_one({"_id": existing["_id"]})
        subscribed = False
    else:
        await db.subscriptions.insert_one(
            {
                "subscriber_id": user["_id"],
                "channel_id": channel_oid,
                "created_at": datetime.now(timezone.utc),
            }
        )
        subscribed = True

    count = await db.subscriptions.count_documents({"channel_id": channel_oid})
    return {"subscribed": subscribed, "subscriber_count": count}
