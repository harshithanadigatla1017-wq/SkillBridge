# SkillBridge – Student Collaboration Platform
Live demo: https://skillbridge-app-eight.vercel.app/
**Connect. Collaborate. Build Together.**

SkillBridge is a full-stack web application designed to help college students discover projects, find teammates, collaborate with other students, communicate privately, and manage project tasks in one place.

The platform provides an environment where students can showcase their technical skills, apply for projects, build connections, and work together on collaborative projects.

---

## Screenshots

Screenshots use sample data.

| | |
|---|---|
| ![Landing page](docs/landing.png) | ![Log in](docs/login.png) |
| **Landing page** with an interactive skill-matching demo | **Log in** and sign up |
| ![Home dashboard](docs/home.png) | ![Projects](docs/projects.png) |
| **Home** with profile dial and best-fit projects | **Projects** with AI skill match on every card |
| ![Teammates](docs/teammates.png) | ![Profile](docs/profile.png) |
| **Teammates** search and filters | **Profile** with completion tracker |

---

## Features

### 1. Authentication
- Student registration and login.
- JWT-based authentication.
- Secure password hashing using Argon2.
- Protected API endpoints.
- Session-based token storage.

### 2. Student Profiles
- Create and update student profiles.
- Add department and year of study.
- Showcase technical skills and interests.
- Add portfolio URLs.
- Profile completion percentage.

### 3. Project Management
- Create, edit, and delete projects.
- Search available projects.
- Add project descriptions and required skills.
- Open and close projects.
- View project applications.
- Accept or reject applications.

### 4. Teammate Discovery
- Discover other students.
- Search students by skills.
- Filter by department and year of study.
- View student profiles and technical interests.

### 5. Connections
- Send connection requests.
- Accept or reject requests.
- View sent and received requests.
- Manage accepted connections.

### 6. Private Messaging
- Communicate with accepted connections.
- Send and retrieve messages.
- View conversation history.
- Track unread messages.
- Display message timestamps.

### 7. Notifications
- Receive notifications for important activities.
- View unread notification count.
- Mark individual notifications as read.
- Mark all notifications as read.

### 8. Task Management – My Work
- Create project tasks.
- Assign tasks to team members.
- View assigned tasks.
- Update task status.
- Track project work.

### 9. Task Discussions
- Add comments to tasks.
- View task discussions.
- Display comment authors and timestamps.

### 10. AI Skill Matching
- Every skill is turned into an embedding by a small sentence-embedding model (`BAAI/bge-small-en-v1.5` through `fastembed`) that runs locally on CPU. No API key and no per-request cost.
- Similar skills land close together, so a project that needs "Node.js" still matches a student who lists "Express", and aliases like "ReactJS" or "ML" are understood.
- Each project shows a skill match score (0-100) with what you have, what is close and what is missing.
- Project owners can ask for suggested teammates, ranked by how well their skills cover the project.
- If the model cannot be downloaded, the backend falls back to a lightweight character-based matcher so the app keeps working (set `SKILLBRIDGE_EMBEDDER=hashing` to force it).

---

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Styling | Hand-written CSS (cream and green skeuomorphic design system) |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Database Driver | Psycopg |
| AI / ML | fastembed sentence embeddings (`bge-small-en-v1.5`), cosine similarity |
| Authentication | JWT |
| Password Security | Argon2 |
| API Documentation | Swagger / OpenAPI |
| Version Control | Git and GitHub |

---

## Project Architecture

```text
SkillBridge/
│
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── landing/       landing page and login/signup
│   │   ├── dashboard/     Home view and profile dial
│   │   ├── design/        colour tokens and per-tab styles
│   │   └── main.tsx
│   ├── package.json
│   └── vite.config.ts
│
├── backend/
│   ├── main.py
│   ├── models.py
│   ├── database.py
│   ├── security.py
│   ├── matching.py    AI skill matching
│   └── requirements.txt
│
├── .gitignore
└── README.md
```

---

## Database Models

The application uses PostgreSQL with SQLAlchemy ORM.

Major database models include:

- Student
- Project
- ProjectApplication
- ConnectionRequest
- Message
- Notification
- Task
- TaskComment

These models establish relationships between students, projects, applications, connections, messages, notifications, and tasks.

---

## Getting Started

### Prerequisites

Install the following:

- Python
- Node.js and npm
- PostgreSQL
- Git

### 1. Clone the repository

```bash
git clone https://github.com/harshithanadigatla1017-wq/SkillBridge.git
cd SkillBridge
```

### 2. Backend setup

Navigate to the backend folder:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv .venv
```

Activate it on Windows:

```powershell
.venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Copy `backend/.env.example` to `backend/.env` and fill in your local database and JWT settings.

Example:

```env
DB_USER=postgres
DB_PASSWORD=your_password
DB_HOST=localhost
DB_PORT=5432
DB_NAME=skillbridge_db
JWT_SECRET_KEY=your_secret_key
# Optional: deployed frontend URL(s), comma-separated
CORS_ORIGINS=
```

Create the PostgreSQL database named `skillbridge_db` before starting the backend.

On a hosted database, set a single `DATABASE_URL` instead of the `DB_*` values. The first time the backend starts it downloads the skill-matching model (about 130 MB).

Start the FastAPI server:

```bash
uvicorn main:app --reload
```

Backend:

```text
http://127.0.0.1:8000
```

API documentation:

```text
http://127.0.0.1:8000/docs
```

### 3. Frontend setup

Open another terminal:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

By default the app talks to `http://127.0.0.1:8000`. To point it at a deployed
backend, copy `frontend/.env.example` to `frontend/.env` and change `VITE_API_URL`.

Start the development server:

```bash
npm run dev
```

Open the local URL displayed by Vite, usually:

```text
http://localhost:5173
```

---

## Application Workflow

1. Students register and log in.
2. Students create profiles and add technical skills.
3. Students create projects or discover existing projects.
4. Students apply to projects.
5. Project owners review applications and accept or reject them.
6. Students connect with other students.
7. Accepted connections can communicate through private messaging.
8. Project collaborators create and manage tasks.
9. Team members discuss tasks through comments.
10. Notifications keep students updated about important activities.

---

## Security

- Passwords are hashed using Argon2.
- JWT tokens are used for authentication.
- Protected endpoints require valid authentication.
- Environment variables are used for sensitive configuration.
- Database access is managed through SQLAlchemy.

Never commit actual `.env` files, database passwords, or secret keys to GitHub.

---



## Author

**Nadigatla Harshitha**

Computer Science and Engineering

GitHub: [harshithanadigatla1017-wq](https://github.com/harshithanadigatla1017-wq)

---

## Project Goal

SkillBridge aims to make student collaboration easier by bringing project discovery, teammate matching, communication, and task management together in one platform.

**Built with React, TypeScript, FastAPI, Python, and PostgreSQL.**

---

## Deployment

See [DEPLOY.md](DEPLOY.md) for a free setup with Neon (database), Render (API) and Vercel (frontend).