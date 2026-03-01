import asyncio
import json
import logging
import os
import subprocess
import uuid

logger = logging.getLogger(__name__)

THUMBNAIL_DIR = "media/thumbnails"
VIDEO_DIR = "media/videos"

# Resolution ladder: label → (width, height, video bitrate, audio bitrate)
RESOLUTION_LADDER: list[tuple[str, int, int, str, str]] = [
    ("360p",  640,  360, "800k",  "96k"),
    ("480p",  854,  480, "1400k", "128k"),
    ("720p",  1280, 720, "2800k", "192k"),
    ("1080p", 1920, 1080, "5000k", "192k"),
]


def _run_ffmpeg(video_path: str, thumbnail_path: str, timestamp: str = "00:00:01") -> None:
    """
    Blocking call to ffmpeg.
    Extracts one frame at `timestamp`, scales it to 320x180, saves as JPEG.
    Raises RuntimeError if ffmpeg exits with a non-zero code.
    """
    cmd = [
        "ffmpeg",
        "-y",                          # overwrite output without asking
        "-ss", timestamp,              # seek to timestamp before decoding (fast)
        "-i", video_path,             # input file
        "-frames:v", "1",             # extract only one frame
        "-vf", "scale=320:180:force_original_aspect_ratio=decrease,pad=320:180:(ow-iw)/2:(oh-ih)/2",
        "-q:v", "2",                  # JPEG quality (2 = near-lossless, scale 2-31)
        thumbnail_path,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(
            f"ffmpeg failed (exit {result.returncode}):\n{result.stderr}"
        )


async def generate_thumbnail(
    video_path: str,
    thumbnail_dir: str = THUMBNAIL_DIR,
    timestamp: str = "00:00:01",
) -> str:
    """
    Asynchronously generate a JPEG thumbnail for *video_path*.

    The thumbnail is saved inside *thumbnail_dir* with a random UUID name.
    Returns the relative path to the thumbnail (e.g. ``media/thumbnails/<uuid>.jpg``).

    Falls back to ``00:00:00`` if the requested timestamp exceeds the video
    duration (ffmpeg still produces an output for very short clips).
    """
    os.makedirs(thumbnail_dir, exist_ok=True)
    thumb_name = f"{uuid.uuid4()}.jpg"
    # Resolve absolute paths so ffmpeg works regardless of cwd
    abs_video_path = os.path.abspath(video_path)
    abs_thumbnail_dir = os.path.abspath(thumbnail_dir)
    abs_thumbnail_path = os.path.join(abs_thumbnail_dir, thumb_name)
    # Store the relative path in the DB (served via /media static mount)
    thumbnail_path = os.path.join(thumbnail_dir, thumb_name).replace("\\", "/")

    try:
        await asyncio.to_thread(_run_ffmpeg, abs_video_path, abs_thumbnail_path, timestamp)
    except RuntimeError:
        # Fallback: try at the very start of the video
        if timestamp != "00:00:00":
            await asyncio.to_thread(_run_ffmpeg, abs_video_path, abs_thumbnail_path, "00:00:00")
        else:
            raise

    return thumbnail_path


# ── Multi-resolution transcoding ─────────────────────────────────────────────

def _probe_height(video_path: str) -> int:
    """Return the video height in pixels using ffprobe, or 0 on failure."""
    cmd = [
        "ffprobe", "-v", "error",
        "-select_streams", "v:0",
        "-show_entries", "stream=height",
        "-of", "json",
        video_path,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        return 0
    try:
        data = json.loads(result.stdout)
        return int(data["streams"][0]["height"])
    except (KeyError, IndexError, ValueError, json.JSONDecodeError):
        return 0


def _transcode_to_resolution(
    src_path: str,
    out_path: str,
    width: int,
    height: int,
    video_bitrate: str,
    audio_bitrate: str,
) -> None:
    """Blocking ffmpeg transcode to a specific resolution. Raises RuntimeError on failure."""
    # scale filter: fit inside width×height, keep aspect ratio, pad to exact dims
    vf = (
        f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2"
    )
    cmd = [
        "ffmpeg", "-y",
        "-i", src_path,
        "-vf", vf,
        "-c:v", "libx264",
        "-b:v", video_bitrate,
        "-preset", "fast",
        "-movflags", "+faststart",
        "-c:a", "aac",
        "-b:a", audio_bitrate,
        out_path,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(
            f"ffmpeg transcode failed (exit {result.returncode}):\n{result.stderr}"
        )


async def transcode_all_resolutions(
    video_path: str,
    video_id: str,
    db,
    video_dir: str = VIDEO_DIR,
) -> dict[str, str]:
    """
    Transcode *video_path* into all resolutions of the RESOLUTION_LADDER that
    are at or below the source height.  Updates the ``resolutions`` field on
    the matching MongoDB document and returns the resulting mapping of
    ``{"360p": "media/videos/…_360p.mp4", …}``.
    """
    from bson import ObjectId

    abs_src = os.path.abspath(video_path)
    src_height = await asyncio.to_thread(_probe_height, abs_src)
    if src_height == 0:
        logger.warning("Could not probe height of %s; skipping transcoding.", video_path)
        return {}

    base_name = os.path.splitext(os.path.basename(video_path))[0]
    resolutions: dict[str, str] = {}

    for label, width, height, vbr, abr in RESOLUTION_LADDER:
        if height > src_height:
            continue  # don't upscale
        out_name = f"{base_name}_{label}.mp4"
        abs_out = os.path.join(os.path.abspath(video_dir), out_name)
        rel_out = os.path.join(video_dir, out_name).replace("\\", "/")
        try:
            logger.info("Transcoding %s → %s", video_path, label)
            await asyncio.to_thread(
                _transcode_to_resolution, abs_src, abs_out, width, height, vbr, abr
            )
            resolutions[label] = rel_out
            # Persist each resolution as it completes so the player can use it early
            await db.videos.update_one(
                {"_id": ObjectId(video_id)},
                {"$set": {f"resolutions.{label}": rel_out}},
            )
            logger.info("Transcoded %s to %s", label, rel_out)
        except Exception as exc:
            logger.warning("Failed to transcode %s to %s: %s", video_path, label, exc)

    return resolutions
