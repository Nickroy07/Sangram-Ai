FROM node:22-bookworm-slim AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY frontend/index.html frontend/vite.config.js ./
COPY frontend/public ./public
COPY frontend/src ./src
RUN npm run build

FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PORT=10000
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home --uid 1001 sangram
COPY backend/app ./app
COPY backend/alembic ./alembic
COPY backend/alembic.ini .
COPY --from=ui /ui/dist ./web
USER sangram
CMD ["sh", "-c", "case \"$DATABASE_URL\" in mongodb+srv://*|pending-atlas-allowlist) ;; *) echo Invalid-Atlas-configuration >&2; exit 1 ;; esac; exec uvicorn app.site:create_site --factory --host 0.0.0.0 --port \"$PORT\" --no-access-log"]
