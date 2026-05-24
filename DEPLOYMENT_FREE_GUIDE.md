# AgroMind Free Deployment Guide

This guide is the push-safe deployment checklist for a free jury demo.

## Target architecture

- Database: Neon PostgreSQL free
- Backend API: Render free web service
- Web dashboard: Vercel free static deployment
- Mobile: Expo EAS internal Android APK
- MQTT/ESP32: optional for cloud demo; local simulator remains the backup

## 1. Before pushing

Check that secrets are not tracked:

```powershell
git ls-files .env* back/smartfarm/.env Front/.env agromind-mobile/.env
```

Expected: only example files should appear, never real `.env` files.

Check pending changes:

```powershell
git status --short
```

Important: the deleted files under `back/smartfarm/ai/datasets/raw/` and
`back/smartfarm/ai/datasets/processed/` are intentional cleanup if you want the
GitHub repo to stay deployable and lighter.

## 2. Neon database

Create a free PostgreSQL database on Neon and copy the connection string.

Render needs this shape:

```env
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST/DBNAME?sslmode=require
```

## 3. Render backend

Create a Render Web Service from the GitHub repo.

If using the UI:

```text
Root Directory: back/smartfarm
Build Command: pip install -r requirements-api.txt
Start Command: uvicorn main:app --host 0.0.0.0 --port $PORT
```

Environment variables:

```env
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST/DBNAME?sslmode=require
SECRET_KEY=replace_with_a_long_random_secret
DEBUG=False
NOTIFICATIONS_ENABLED=False
EMAIL_NOTIFICATIONS_ENABLED=False
PLANT_DISEASE_PRELOAD_ON_STARTUP=False
CORS_ORIGINS=https://your-front.vercel.app
```

After deploy, test:

```text
https://your-backend.onrender.com/docs
```

## 4. Vercel web dashboard

Create a Vercel project from the GitHub repo.

```text
Root Directory: Front
Framework Preset: Create React App
Build Command: npm run build
Output Directory: build
```

Environment variable:

```env
REACT_APP_API_URL=https://your-backend.onrender.com
```

After Vercel gives you the public URL, update Render `CORS_ORIGINS` with it and
redeploy the backend.

## 5. Expo Android APK

Edit `agromind-mobile/eas.json` and replace:

```text
https://your-backend.onrender.com
```

with the real Render backend URL.

Build APK:

```powershell
cd agromind-mobile
npm install
npm install -g eas-cli
eas login
eas build --platform android --profile preview
```

Share the generated APK link with the jury/test phone.

## 6. Safe Git commands

The current ignore rules protect `.env`, `node_modules`, `build`, APK/AAB/IPA
files, and local Expo/Vercel artifacts. Stage everything, including dataset
deletions, so the pushed repo is deployment-friendly:

```powershell
git status --short
git add -A
git status --short
git diff --cached --stat
git commit -m "Prepare free deployment"
git push origin main
```

If your branch is not `main`, check it with:

```powershell
git branch --show-current
```

and push that branch instead.

## 7. Jury demo checklist

- Open Render `/docs` five minutes before the demo to wake the free service.
- Open the Vercel dashboard and log in.
- Install the APK on one Android phone before the demo.
- Keep the local simulator ready if cloud MQTT/ESP32 is unstable.
- Show that web and mobile use the same backend URL.
