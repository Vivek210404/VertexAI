
<h1 align="center">✨ VertexAI ✨</h1>

<p align="center">
  <em>An AI-assisted web IDE for the modern developer.</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB" alt="React" />
  <img src="https://img.shields.io/badge/node.js-6DA55F?style=for-the-badge&logo=node.js&logoColor=white" alt="NodeJS" />
  <img src="https://img.shields.io/badge/express.js-%23404d59.svg?style=for-the-badge&logo=express&logoColor=%2361DAFB" alt="Express.js" />
  <img src="https://img.shields.io/badge/MongoDB-%234ea94b.svg?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/redis-%23DD0031.svg?style=for-the-badge&logo=redis&logoColor=white" alt="Redis" />
  <img src="https://img.shields.io/badge/Socket.io-black?style=for-the-badge&logo=socket.io&badgeColor=010101" alt="Socket.io" />
  <img src="https://img.shields.io/badge/tailwindcss-%2338B2AC.svg?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="TailwindCSS" />
</p>

VertexAI is a powerful AI-assisted web IDE. It allows authenticated users to create projects, manage a virtual file tree, edit code in a Monaco-powered workspace, run commands in a real terminal, preview static web projects, and collaborate with an AI agent to create or modify files.

The application is built on a microservices architecture, split into a React/Vite frontend, an Express API gateway, and highly focused backend services for authentication, projects, files, AI, payments, and terminal sessions.

> 🚨 **Security First:** This application requires private environment variables and a Firebase Admin service-account file. They are intentionally ignored by Git. **Do not commit or upload them.** If an existing Firebase key is ever committed or shared publicly, revoke and replace it immediately in Google Cloud/Firebase.

---

## Deployment checklist

Configure these settings **before rolling out this version**. Deploy the backend and frontend together. Earlier clients use a different logout method and terminal protocol.

1. Set the same random `INTERNAL_SERVICE_TOKEN` on the gateway and all six backend services. Generate a value once with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and store it in your hosting provider's secret settings. Keep it out of Git and every `VITE_*` variable. Only direct loopback development requests may omit the token. Keep service URLs private or use HTTPS.
2. Set `NODE_ENV=production` on deployed services. Set `FRONTEND_URL=https://vertex-ai-ide.vercel.app` on the gateway and terminal. Point `REDIS_URL` on the gateway, auth and terminal services at the same Redis 7 instance. Use `/health` on the internal services for health checks and `/` on the gateway.
3. Set `PROJECT_SERVICE` on **both the file service and gateway**. Set `FILE_SERVICE_URL` on AI and terminal, and `AUTH_SERVICE` on AI and payment. Use each service's origin without a route suffix. Confirm MongoDB connectivity before deploying. The file service creates unique indexes on live sibling names and project roots. Check for legacy duplicates before rollout and resolve them with a backup. No data cleanup is automatic.
4. Supply the auth service's Firebase Admin credentials through `FIREBASE_SERVICE_ACCOUNT_JSON` or a mounted `serviceAccountKey.json`. For Google sign-in, authorize the frontend hostname in Firebase. The in-tab fallback uses the Vercel rewrite in `frontend/vercel.json`. For browsers that block third-party storage, first authorize `https://vertex-ai-ide.vercel.app/__/auth/handler` as a redirect URI for the Google OAuth client, then set `VITE_FIREBASE_AUTH_DOMAIN=vertex-ai-ide.vercel.app` and rebuild. Keep the existing Firebase domain until that URI is enabled. See [Firebase redirect guidance](https://firebase.google.com/docs/auth/web/redirect-best-practices).
5. The terminal only launches a host shell for local development on loopback. Remote use needs a dedicated, non-root Linux runner with a working Docker CLI, a local Docker engine and `TERMINAL_SANDBOX_IMAGE` set to a trusted image containing Bash. Each session mounts its project workspace and runs without network access. A standard Render service without a container runner cannot run this terminal. Leave `VITE_TERMINAL_SERVICE_URL` unset to use the editor without the terminal. Do not expose a privileged Docker socket to users.

## 🚀 Key Features

*   🔐 **Secure Authentication:** Google sign-in via Firebase Auth, backed by server-verified ID tokens.
*   🛡️ **Robust Sessions:** Redis-backed, HTTP-only login sessions managed through the API gateway.
*   📁 **Project Management:** Personal dashboard with creation, listing, starring, deletion, and credit display.
*   📝 **Advanced Code Editor:** Monaco editor integration with tabs, dirty state tracking, and `Ctrl/Cmd + S` saving.
*   🌳 **Virtual File System:** Hierarchical project files and folders persisted in MongoDB.
*   🌐 **Live Preview:** Sandboxed in-browser preview assembled dynamically from your `index.html`, CSS, and JS.
*   💻 **Real Terminal:** Socket.IO terminal backed by `node-pty`. Each project is materialized locally before the shell starts.
*   🤖 **AI Pair Programmer:** Streaming AI chat powered by LangGraph & OpenRouter (DeepSeek) with file-management capabilities.
*   💳 **Monetization:** Razorpay checkout integration for Pro and Team credit plans.

---

## 🏗️ Architecture

```mermaid
flowchart LR
  Browser[React + Vite client] -->|HTTP, cookie| Gateway[Express API gateway :8000]
  Browser -->|Socket.IO| Terminal[Terminal service :8005]

  Gateway --> Auth[Auth :8001]
  Gateway --> Projects[Project service :8002]
  Gateway --> Files[File service :8003]
  Gateway --> AI[AI service :8004]
  Gateway --> Payments[Payment service :8006]

  Auth --> Mongo[(MongoDB)]
  Projects --> Mongo
  Files --> Mongo
  Payments --> Mongo
  Auth --> Redis[(Redis)]
  Gateway --> Redis
  AI --> Auth
  Payments --> Auth
  Terminal --> Redis
  Files --> Projects
  AI --> OpenRouter[OpenRouter / DeepSeek]
  Payments --> Razorpay[Razorpay]
  Terminal --> Files

```

### 🔄 Request Flow

1. **Authentication:** The frontend signs the user in via Google and sends the Firebase ID token to the Auth service through the gateway.
2. **Session Creation:** Auth verifies the token, creates/finds a MongoDB user, and establishes a 7-day Redis session. The browser receives an HTTP-only `session` cookie.
3. **Routing:** Protected gateway routes load the session and pass the user ID to internal services via the `x-user-id` header.
4. **File Management:** File services enforce ownership. Files are stored as MongoDB documents and rebuilt dynamically on read.
5. **AI Integration:** AI requests deduct credits, then stream Server-Sent Events (SSE) while a LangGraph agent reads/updates project files.
6. **Terminal Sync:** Opening the terminal syncs the project tree from MongoDB to a host workspace and starts a shell instance.

---

## 📂 Repository Layout

```text
.
├── frontend/                     # React 19 + Vite client
│   └── src/
│       ├── components/           # IDE, dashboard, terminal, payments UI
│       ├── features/             # API clients
│       ├── pages/                # Dashboard and project workspace
│       └── redux/                # User and project state
└── backend/
    ├── gateway/                  # Auth guard and reverse proxy
    ├── shared/redis/             # Shared Redis client
    └── services/
        ├── auth/                 # Firebase verification, users, credits
        ├── project/              # Project CRUD and starring
        ├── file/                 # File/folder CRUD and tree construction
        ├── terminal/             # Socket.IO / node-pty terminal
        ├── ai/                   # LangGraph agent and SSE stream
        └── payment/              # Razorpay order and verification

```

---

## 🛠️ Tech Stack

| Area | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite, Tailwind CSS, Redux Toolkit, React Router, Framer Motion |
| **IDE Components** | Monaco Editor, xterm.js, Socket.IO client |
| **Backend** | Node.js, Express 5, Mongoose, Redis/ioredis, Socket.IO, node-pty |
| **AI Integration** | LangChain, LangGraph, OpenRouter (`deepseek/deepseek-chat`) |
| **Identity** | Firebase Authentication and Firebase Admin |
| **Payments** | Razorpay |
| **Database** | MongoDB and Redis |

---

## ⚙️ Local Setup Steps

### Prerequisites

* **Node.js:** 22.12+ & **npm:** 10+
* **Databases:** MongoDB (local or Atlas) and Redis 7+ (Docker Compose provided).
* **Firebase:** Project with Google sign-in enabled + Admin service account JSON.
* **APIs:** OpenRouter API key & Razorpay credentials (if testing payments).
* **System:** A system shell supported by `node-pty` (PowerShell on Windows, Bash on Linux/macOS).

### 1. Install Dependencies

Install the shared backend dependency, each microservice, and the frontend. Run this in your terminal:

```powershell
cd backend
npm ci

cd gateway; npm ci
cd ../services/auth; npm ci
cd ../project; npm ci
cd ../file; npm ci
cd ../terminal; npm ci
cd ../ai; npm ci
cd ../payment; npm ci

cd ../../../frontend
npm ci

```

### 2. Start Redis

Spin up the local Redis instance using Docker:

```powershell
cd backend
docker compose up -d

```

*(Exposes Redis at `redis://localhost:6379`)*

### 3. Configure Environment Variables

Create the following `.env` files in their respective directories. Replace placeholder strings with your actual keys.

**`backend/gateway/.env`**

```dotenv
PORT=8000
FRONTEND_URL=http://localhost:5173
AUTH_SERVICE=http://localhost:8001
PROJECT_SERVICE=http://localhost:8002
FILE_SERVICE=http://localhost:8003
REDIS_URL=redis://127.0.0.1:6379
AI_SERVICE=http://localhost:8004
PAYMENT_SERVICE=http://localhost:8006

```

**`backend/services/auth/.env`**

```dotenv
PORT=8001
MONGODB_URI=mongodb://127.0.0.1:27017/vertexai
REDIS_URL=redis://127.0.0.1:6379

```

*Note: Download your Firebase Admin JSON and save it EXACTLY as `backend/services/auth/serviceAccountKey.json`.*

**`backend/services/project/.env`**

```dotenv
PORT=8002
MONGODB_URI=mongodb://127.0.0.1:27017/vertexai
REDIS_URL=redis://127.0.0.1:6379

```

**`backend/services/file/.env`**

```dotenv
PORT=8003
PROJECT_SERVICE=http://localhost:8002
MONGODB_URI=mongodb://127.0.0.1:27017/vertexai
REDIS_URL=redis://127.0.0.1:6379

```

**`backend/services/terminal/.env`**

```dotenv
PORT=8005
REDIS_URL=redis://127.0.0.1:6379
FRONTEND=http://localhost:5173
FILE_SERVICE=http://localhost:8003
# Optional: WORKSPACE_ROOT=C:\\temp\\virtual-code-projects

```

**`backend/services/ai/.env`**

```dotenv
PORT=8004
AUTH_SERVICE=http://localhost:8001
FILE_SERVICE=http://localhost:8003
OPENROUTER_API_KEY=your_openrouter_key

```

**`backend/services/payment/.env`**

```dotenv
PORT=8006
MONGODB_URI=mongodb://127.0.0.1:27017/vertexai
REDIS_URL=redis://127.0.0.1:6379
RAZORPAY_KEY_ID=your_razorpay_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
AUTH_SERVICE=http://localhost:8001

```

**`frontend/.env`**

```dotenv
VITE_SERVER_URL=http://localhost:8000
VITE_TERMINAL_SERVICE_URL=http://127.0.0.1:8005
VITE_FIREBASE_API_KEY=your_firebase_web_api_key

```

### 4. Run the Application

Because this is a microservices architecture, you'll need to run each service in a separate terminal tab/window:

```powershell
# API gateway
cd backend/gateway; npm run dev

# Microservices
cd backend/services/auth; npm run dev
cd backend/services/project; npm run dev
cd backend/services/file; npm run dev
cd backend/services/terminal; npm run dev
cd backend/services/ai; npm run dev
cd backend/services/payment; npm run dev

# Frontend (Open this URL: http://localhost:5173)
cd frontend; npm run dev

```

---

## 🔌 API Overview

*All routes below (except `/api/auth/*`, `/`, and the terminal Socket.IO server) are protected by the gateway's Redis session middleware.*

| Gateway Path | Service Capability |
| --- | --- |
| `POST /api/auth/login` | Verify a Firebase token and create a session |
| `POST /api/auth/logout` | Clear the server-side session |
| `GET /api/me` | Read the current user. Add `?optional=1` to return null while signed out |
| `/api/project` | Create, list, retrieve, star, and delete projects |
| `/api/file` | Create roots/files/folders, retrieve files, update files, build trees |
| `POST /api/ai/chat` | Credit-gated Server-Sent Event AI coding stream |
| `/api/payment` | Create and verify Razorpay orders |
| `POST /api/terminal/ticket/:projectId` | Obtain a one-use Socket.IO ticket valid for 30 seconds |

---

## 📝 Important Implementation Notes

* The terminal syncs saved project files into a separate workspace. Terminal edits stay local to that workspace. If both versions change, resolve the local conflict before syncing.
* Checkout adds credits once per verified order. Retry pending verification without purchasing again. The signed response stays in memory while the plan page is open. Implement server-side webhook reconciliation before relying on recovery from closed tabs.
* Production cookies use `Secure` and `SameSite=None`. If cross-site cookies are blocked, serve the frontend and gateway under the same site. Development uses a strict cookie, so use the same hostname for the frontend and gateway.

---

## ✅ Verification & Build

Run these checks from the repository root with Node 22.12 or newer. Set `RUN_LOCAL_MONGO_TESTS=1` to include a disposable local database test when `mongod` is on PATH.

```powershell
node --test backend/gateway/test/*.test.js backend/services/*/test/*.test.js
```

Build and lint the frontend as well.

```powershell
cd frontend
npm run lint
npm run build
```
