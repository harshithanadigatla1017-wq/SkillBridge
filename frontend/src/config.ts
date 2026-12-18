// Base URL of the FastAPI backend.
// Set VITE_API_URL in frontend/.env (see .env.example) when deploying.
export const API_URL: string = (
  import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'
).replace(/\/$/, '')
