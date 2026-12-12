# python:3.12-alpine3.24 (manifest resolved 2026-10-05)
FROM python:3.13-alpine3.24@sha256:9ef1a599f863231c3d91e941389bfdc4a2d6070557243d54df1a4e57015b960e

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Fonts and utilities retained for document checks.
RUN apk upgrade --no-cache && apk add --no-cache \
    libffi \
    fontconfig \
    font-dejavu \
    font-noto \
    openssl \
    poppler-utils \
    && fc-cache -f

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Preserve the previous Debian image's UID/GID for existing storage volumes.
# Alpine's baselayout now ships a klogd account (uid 100, gid 101). Free those IDs: they are kept
# deliberately so existing storage volumes keep their ownership.
RUN (deluser klogd || true) && (delgroup klogd || true) \
    && addgroup -S -g 101 practiceflow && adduser -S -u 100 -G practiceflow -h /app practiceflow

COPY --chown=practiceflow:practiceflow alembic.ini docker-entrypoint.sh seed.py e2e_seed.py ./
COPY --chown=practiceflow:practiceflow scripts ./scripts
COPY --chown=practiceflow:practiceflow alembic ./alembic
COPY --chown=practiceflow:practiceflow app ./app

RUN mkdir -p /app/storage_data && chown -R practiceflow:practiceflow /app/storage_data \
    && chmod +x /app/docker-entrypoint.sh

USER practiceflow

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/ready', timeout=3)"]

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-proxy-headers", "--no-access-log"]
