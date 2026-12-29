# Deploying SkillBridge for free

Three free services, one for each part:

| Part | Service | What it hosts |
|---|---|---|
| Database | [Neon](https://neon.tech) | PostgreSQL |
| Backend | [Render](https://render.com) | FastAPI API |
| Frontend | [Vercel](https://vercel.com) | React app |

Do them in this order, because each step needs a URL from the one before.

## 1. Database on Neon

1. Create a Neon project.
2. Copy the connection string. It looks like `postgresql://user:password@host/dbname?sslmode=require`.
3. Keep it for step 2. The backend creates the tables itself on first start.

## 2. Backend on Render

1. New, Web Service, connect your GitHub repo.
2. Settings:
   - Root directory: `backend`
   - Build command: `pip install -r requirements.txt`
   - Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
3. Environment variables:
   - `DATABASE_URL` = the Neon connection string
   - `JWT_SECRET_KEY` = a long random string (for example the output of `python -c "import secrets; print(secrets.token_urlsafe(48))"`)
   - `CORS_ORIGINS` = your Vercel URL from step 3 (add it after step 3 and redeploy)
4. Deploy, then open `https://YOUR-API.onrender.com/docs` to check it is running.

Notes:
- The free Render plan sleeps after a period of no traffic, so the first request can take around a minute. Open the site once before showing it to anyone.
- The skill-matching model downloads on first start. If the free plan runs out of memory, add the environment variable `SKILLBRIDGE_EMBEDDER=hashing` to use the lightweight matcher.

## 3. Frontend on Vercel

1. Import the same GitHub repo.
2. Settings:
   - Root directory: `frontend`
   - Framework: Vite (detected automatically)
3. Environment variable: `VITE_API_URL` = your Render URL, with no trailing slash.
4. Deploy and copy the Vercel URL.
5. Go back to Render, set `CORS_ORIGINS` to that Vercel URL, and let it redeploy.

## 4. Check it works

Register, log in, refresh the page (you should stay logged in), post a project and open the Projects tab. Then put the live link at the top of your README and on your resume.