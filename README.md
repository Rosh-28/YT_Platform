# YT Platform

A YouTube-like video streaming platform built with FastAPI, MongoDB, and React with Vite.

## Features

- **User Authentication** — Register and login with JWT tokens
- **Video Upload** — Upload videos with automatic thumbnail generation and multi-resolution transcoding
- **Video Streaming** — Watch videos with adaptive bitrate streaming (360p, 480p, 720p, 1080p)
- **Playback Controls** — Adjustable playback speed and quality selection
- **Likes & Comments** — Like videos and leave nested comments
- **Subscriptions** — Subscribe to channels
- **Channel Pages** — View creator profiles with channel description and all videos
- **Video Management** — Owners can edit descriptions, regenerate thumbnails, and delete videos
- **Watch History** — Automatic tracking and management of watch history
- **Search** — Search videos by title and description

## Tech Stack

### Backend
- **FastAPI** — Async Python web framework
- **MongoDB** — Document database
- **Pydantic** — Data validation
- **FFmpeg** — Video transcoding and thumbnail generation
- **bcrypt** — Password hashing
- **JWT** — Token-based authentication

### Frontend
- **React** — UI library
- **Vite** — Build tool
- **React Router** — Client-side routing
- **Fetch API** — HTTP requests

## Project Structure

```
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── auth.py           # Authentication & JWT
│   │   ├── database.py       # MongoDB connection
│   │   ├── dependencies.py   # FastAPI dependencies
│   │   ├── main.py          # FastAPI app setup
│   │   ├── models.py        # Pydantic models
│   │   ├── schemas.py       # Request/response schemas
│   │   ├── routes/          # API endpoints
│   │   │   ├── users.py
│   │   │   ├── videos.py
│   │   │   └── comments.py
│   │   ├── services/        # Business logic
│   │   │   └── video_processor.py
│   │   └── utils/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   ├── App.jsx
│   ├── main.jsx
│   ├── index.css
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── components/
│   │   ├── NavBar.jsx
│   │   ├── VideoCard.jsx
│   │   └── CommentSection.jsx
│   ├── pages/
│   │   ├── Home.jsx
│   │   ├── Watch.jsx
│   │   ├── Channel.jsx
│   │   ├── Upload.jsx
│   │   ├── Login.jsx
│   │   ├── Register.jsx
│   │   └── History.jsx
│   └── services/
│       └── api.js
├── media/
│   ├── videos/
│   └── thumbnails/
└── README.md
```

## Setup

### Prerequisites

- Python 3.9+
- Node.js 16+
- FFmpeg (for video processing)
- MongoDB 4.4+ (local or cloud instance)

### Backend Setup

1. Create a virtual environment:
   ```bash
   python -m venv .venv
   ```

2. Activate the virtual environment:
   - Windows (PowerShell):
     ```powershell
     .venv\Scripts\Activate.ps1
     ```
   - Windows (Command Prompt):
     ```cmd
     .venv\Scripts\activate.bat
     ```
   - macOS/Linux:
     ```bash
     source .venv/bin/activate
     ```

3. Install dependencies:
   ```bash
   pip install -r backend/requirements.txt
   ```

4. Create a `.env` file in the root:
   ```
   MONGODB_URL=mongodb://localhost:27017/yt-platform
   JWT_SECRET=your-secret-key-here
   ```

5. Run the backend:
   ```bash
   uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
   ```

   Backend will be available at `http://localhost:8000`

### Frontend Setup

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

   Frontend will be available at `http://localhost:5173`

## Running the Project

### Development Mode (All-in-One)

Ensure MongoDB is running, then:

**Terminal 1 — Backend:**
```bash
.venv\Scripts\Activate.ps1  # or appropriate activation for your OS
uvicorn backend.app.main:app --reload
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npm run dev
```

Then open `http://localhost:5173` in your browser.

### Production Build

**Frontend:**
```bash
cd frontend
npm run build
npm run preview
```

## Main API Endpoints

### Authentication
- `POST /users/register` — Create a new account
- `POST /users/login` — Login and get JWT token

### Videos
- `GET /videos/` — Get all videos
- `GET /videos/{id}` — Get video details (increments view count)
- `POST /videos/upload` — Upload a new video (authenticated)
- `DELETE /videos/{id}` — Delete a video (owner only)
- `POST /videos/{id}/like` — Toggle like on video (authenticated)
- `GET /videos/{id}/resolutions` — Get available quality options
- `POST /videos/{id}/generate-thumbnail` — Regenerate thumbnail (owner only)

### Channels
- `GET /users/{user_id}/channel` — Get channel info with subscriber count
- `GET /users/{user_id}/videos` — Get all videos from a channel
- `PUT /users/me/profile` — Update channel description (authenticated)
- `POST /users/{user_id}/subscribe` — Toggle subscription (authenticated)

### Comments
- `GET /comments/{video_id}` — Get all comments for a video
- `POST /comments/{video_id}` — Add a comment (authenticated)
- `DELETE /comments/{id}` — Delete a comment (owner only)
- `POST /comments/{id}/like` — Like a comment (authenticated)

### Watch History
- `GET /users/me/history` — Get watch history (authenticated)
- `DELETE /users/me/history` — Clear watch history (authenticated)
- `DELETE /users/me/history/{video_id}` — Remove single item (authenticated)

## Development Notes

- **Video Transcoding** — Runs asynchronously in the background after upload
- **Thumbnail Generation** — Automatic on upload; can be regenerated manually
- **JWT Tokens** — Stored in localStorage on the client
- **Media Files** — Stored in `media/` directory; use absolute paths in production
- **Polling** — Frontend polls for transcoding status every 4 seconds during encoding

## Troubleshooting

**"Cannot connect to MongoDB"**
- Ensure MongoDB is running locally or update `MONGODB_URL` in `.env`

**"Video upload fails"**
- Check that the `media/videos/` directory exists and is writable
- Ensure FFmpeg is installed and in your PATH

**"Thumbnail generation fails"**
- Verify FFmpeg is properly installed: `ffmpeg -version`

**"Port 8000/5173 already in use"**
- Change ports: `uvicorn ... --port 8001` or `npm run dev -- --port 5174`

## License

MIT
