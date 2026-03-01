from fastapi import APIRouter, Depends, HTTPException
from bson import ObjectId
from ..database import db
from ..dependencies import get_current_user
from ..schemas import CommentCreate

router = APIRouter(prefix="/comments", tags=["Comments"])


def serialize_comment(comment: dict) -> dict:
    """Convert ObjectId fields to strings for JSON serialization."""
    comment["id"] = str(comment.pop("_id"))
    comment["video_id"] = str(comment.get("video_id", ""))
    comment["user_id"] = str(comment.get("user_id", ""))
    parent = comment.get("parent_id")
    comment["parent_id"] = str(parent) if parent else None
    comment["username"] = comment.get("username", "User")
    comment["likes"] = [str(x) for x in comment.get("likes", [])]
    comment["dislikes"] = [str(x) for x in comment.get("dislikes", [])]
    return comment


@router.post("/{video_id}")
async def add_comment(
    video_id: str,
    body: CommentCreate,
    user=Depends(get_current_user)
):
    try:
        video_oid = ObjectId(video_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid video id")

    parent_oid = None
    if body.parent_id:
        try:
            parent_oid = ObjectId(body.parent_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid parent comment id")

    comment = {
        "video_id": video_oid,
        "user_id": user["_id"],
        "username": user.get("username", "User"),
        "content": body.content,
        "parent_id": parent_oid,
        "likes": [],
        "dislikes": [],
    }
    result = await db.comments.insert_one(comment)
    return {"message": "Comment added", "id": str(result.inserted_id)}


@router.get("/{video_id}")
async def get_comments(video_id: str):
    try:
        oid = ObjectId(video_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid video id")

    comments = []
    async for comment in db.comments.find({"video_id": oid}):
        comments.append(serialize_comment(comment))
    return comments


@router.delete("/{comment_id}")
async def delete_comment(comment_id: str, user=Depends(get_current_user)):
    try:
        oid = ObjectId(comment_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid comment id")

    comment = await db.comments.find_one({"_id": oid})
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")
    if str(comment["user_id"]) != str(user["_id"]):
        raise HTTPException(status_code=403, detail="Not authorized to delete this comment")

    # Delete all replies to this comment too
    await db.comments.delete_many({"parent_id": oid})
    await db.comments.delete_one({"_id": oid})
    return {"message": "Comment deleted"}


@router.post("/{comment_id}/like")
async def like_comment(comment_id: str, user=Depends(get_current_user)):
    try:
        oid = ObjectId(comment_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid comment id")

    comment = await db.comments.find_one({"_id": oid})
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")

    user_id_str = str(user["_id"])
    likes = [str(x) for x in comment.get("likes", [])]

    if user_id_str in likes:
        # Toggle off
        await db.comments.update_one({"_id": oid}, {"$pull": {"likes": user["_id"]}})
        return {"liked": False}
    else:
        await db.comments.update_one(
            {"_id": oid},
            {"$pull": {"dislikes": user["_id"]}, "$addToSet": {"likes": user["_id"]}}
        )
        return {"liked": True}


@router.post("/{comment_id}/dislike")
async def dislike_comment(comment_id: str, user=Depends(get_current_user)):
    try:
        oid = ObjectId(comment_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid comment id")

    comment = await db.comments.find_one({"_id": oid})
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")

    user_id_str = str(user["_id"])
    dislikes = [str(x) for x in comment.get("dislikes", [])]

    if user_id_str in dislikes:
        await db.comments.update_one({"_id": oid}, {"$pull": {"dislikes": user["_id"]}})
        return {"disliked": False}
    else:
        await db.comments.update_one(
            {"_id": oid},
            {"$pull": {"likes": user["_id"]}, "$addToSet": {"dislikes": user["_id"]}}
        )
        return {"disliked": True}
