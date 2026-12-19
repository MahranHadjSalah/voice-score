# VoiceScore — VM Handover

Production deployment notes for the Ubuntu VM at **`77.93.153.54`**.

---

## 1. What runs where

| Component | Where | Port (local) | Public path |
|---|---|---|---|
| FastAPI backend | systemd service `voicescore-backend` | `127.0.0.1:8000` | `/api/`, `/docs`, `/openapi.json` (via Nginx) |
| React frontend | Static files served by Nginx from `/opt/voicescore/frontend/build` | — | `/` |
| PostgreSQL 16 | Native, systemd `postgresql.service` | `127.0.0.1:5433` | not exposed |
| Other Postgres (Docker) | `cyber-dashboard-postgres` container, **unrelated to this project** | `0.0.0.0:5432` | leave it alone |
| Nginx | systemd `nginx.service` | `0.0.0.0:80` | entry point |

Project lives at **`/opt/voicescore`**, owned by user `test-vm`.

The `voice-mixer` Tauri app is desktop-only and is **not deployed** to the VM.

---

## 2. How we built it (initial deployment, from zero)

### 2.1 System packages

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y python3-venv python3-pip git nginx ffmpeg \
                    build-essential ufw certbot python3-certbot-nginx \
                    postgresql postgresql-contrib
# Node 20 from NodeSource was already installed; ships its own npm (do NOT apt-install npm — conflicts)
node -v   # v20.20.2
npm -v    # 10.8.2
```

Firewall:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

### 2.2 Project code

```bash
sudo mkdir -p /opt/voicescore
sudo chown $USER:$USER /opt/voicescore
cd /opt/voicescore
git clone https://github.com/Ala-Gouadria/PFE.git .
```

Branch in use: **`main`**.

### 2.3 PostgreSQL (native, on port 5433)

Port 5432 was already occupied by an unrelated `cyber-dashboard-postgres` Docker container. We moved the native cluster to **5433** to avoid a clash:

```bash
sudo sed -i "s/^port = 5432/port = 5433/" /etc/postgresql/16/main/postgresql.conf
sudo systemctl enable --now postgresql
sudo systemctl restart postgresql
```

Set password and create DB:

```bash
sudo -u postgres psql <<'EOF'
\password postgres
EOF
# (type 14718514 twice when prompted)

sudo -u postgres psql -c "CREATE DATABASE voice_scoring;"
```

Sanity check:

```bash
PGPASSWORD=14718514 psql -h localhost -p 5433 -U postgres -d voice_scoring -c '\dt'
```

### 2.4 Backend (FastAPI)

```bash
cd /opt/voicescore/backend
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
pip install gunicorn uvicorn 'pydantic[email]'
```

Create `/opt/voicescore/backend/.env`:

```
DATABASE_URL=postgresql+asyncpg://postgres:14718514@localhost:5433/voice_scoring
SECRET_KEY=<run: python3 -c "import secrets; print(secrets.token_urlsafe(48))">
OPENAI_API_KEY=sk-...
LIVE_COACH_ENABLED=false
UPLOAD_DIR=/opt/voicescore/backend/uploads
```

> The Live Coach is disabled on the VM because it depends on Windows-only binaries (`piper.exe`, `llama-server.exe`, a local Phi-3 GGUF). To re-enable later, wire it to OpenAI via `LIVE_COACH_LLM_BASE_URL=""` + `LIVE_COACH_LLM_API_KEY=...` and remove the Windows path defaults from `config.py`, or install Linux equivalents of those binaries.

Install systemd service `/etc/systemd/system/voicescore-backend.service`:

```ini
[Unit]
Description=VoiceScore FastAPI backend
After=network.target postgresql.service

[Service]
User=test-vm
WorkingDirectory=/opt/voicescore/backend
EnvironmentFile=/opt/voicescore/backend/.env
ExecStart=/opt/voicescore/backend/.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 2
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now voicescore-backend
```

### 2.5 Frontend (React)

The repo had hard-coded `http://localhost:8000` API URLs. We rewrote them to **relative** paths so the same build works behind Nginx on any host. Files edited:

- `frontend/src/shared/api/http.js` — all 4 axios bases → `/api` (and `/api/public`); `resolveAssetUrl` strips the host.
- `frontend/src/features/admin/pages/Adminuserdetail.js` — `API_BASE = ''`.
- `frontend/src/features/admin/pages/AdminDesktopUsage.js` — WebSocket URL now uses `window.location.host` with `ws://` / `wss://` chosen from `window.location.protocol`.
- `frontend/src/features/marketplace/pages/MarketplacePage.js` — drops the `http://localhost:8000` prefix from image src.
- `frontend/src/features/marketplace/api/marketplaceApi.js` — `BASE = '/api'`.

Build:

```bash
cd /opt/voicescore/frontend
npm install        # not `npm ci` — lockfile is out of sync (yaml@2.9.0 missing)
npm run build      # produces frontend/build/
```

### 2.6 Nginx reverse proxy

`/etc/nginx/sites-available/voicescore`:

```nginx
server {
    listen 80;
    server_name 77.93.153.54;

    root /opt/voicescore/frontend/build;
    index index.html;

    location / {
        try_files $uri /index.html;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:8000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        client_max_body_size 60M;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }

    location /docs {
        proxy_pass http://127.0.0.1:8000/docs;
        proxy_set_header Host $host;
    }
    location /openapi.json {
        proxy_pass http://127.0.0.1:8000/openapi.json;
        proxy_set_header Host $host;
    }
}
```

Enable:

```bash
sudo ln -sf /etc/nginx/sites-available/voicescore /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo chmod o+x /home /opt /opt/voicescore /opt/voicescore/frontend
sudo chmod -R o+rX /opt/voicescore/frontend/build
sudo nginx -t
sudo systemctl reload nginx
```

App is live at **http://77.93.153.54**.

---

## 3. Day-to-day operations

All commands run on the VM as user `test-vm` (sudo where needed).

### 3.1 Pull the latest code

```bash
cd /opt/voicescore
git pull
```

### 3.2 Update the backend (after Python changes or `requirements.txt` changes)

```bash
cd /opt/voicescore/backend
source .venv/bin/activate
pip install -r requirements.txt        # only if requirements changed
sudo systemctl restart voicescore-backend
sudo systemctl status voicescore-backend --no-pager
```

### 3.3 Update the frontend (after React changes)

```bash
cd /opt/voicescore/frontend
npm install        # only if package.json changed; otherwise skip
npm run build
sudo systemctl reload nginx   # not strictly required for static files, but harmless
```

Hard-refresh the browser (Ctrl+Shift+R) — service-worker cache lingers otherwise.

### 3.4 Update Nginx config

```bash
sudo nano /etc/nginx/sites-available/voicescore
sudo nginx -t            # always test before reloading
sudo systemctl reload nginx
```

### 3.5 Edit environment variables (OpenAI key, secrets, DB URL, …)

```bash
sudo nano /opt/voicescore/backend/.env
sudo systemctl restart voicescore-backend
```

### 3.6 Logs

```bash
# Backend (live tail)
sudo journalctl -u voicescore-backend -f

# Backend (last 200 lines)
sudo journalctl -u voicescore-backend -n 200 --no-pager

# Nginx
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log

# Postgres
sudo tail -f /var/log/postgresql/postgresql-16-main.log
```

### 3.7 Service control cheat sheet

```bash
sudo systemctl status voicescore-backend
sudo systemctl restart voicescore-backend
sudo systemctl stop voicescore-backend
sudo systemctl start voicescore-backend

sudo systemctl reload nginx       # picks up config changes
sudo systemctl restart nginx
sudo systemctl restart postgresql
```

### 3.8 Quick health checks

```bash
curl -I http://127.0.0.1:8000/docs                   # backend direct
curl -I http://127.0.0.1/                            # nginx → static
curl -I http://127.0.0.1/api/auth/admin/login        # nginx → backend proxy
PGPASSWORD=14718514 psql -h localhost -p 5433 -U postgres -d voice_scoring -c '\dt'
```

### 3.9 Database

Open a shell:

```bash
PGPASSWORD=14718514 psql -h localhost -p 5433 -U postgres -d voice_scoring
```

Backup:

```bash
PGPASSWORD=14718514 pg_dump -h localhost -p 5433 -U postgres voice_scoring \
  > ~/voice_scoring-$(date +%F).sql
```

Restore:

```bash
PGPASSWORD=14718514 psql -h localhost -p 5433 -U postgres -d voice_scoring \
  < ~/voice_scoring-2026-06-06.sql
```

### 3.10 Where things live

| What | Path |
|---|---|
| Backend code | `/opt/voicescore/backend` |
| Frontend source | `/opt/voicescore/frontend/src` |
| Frontend build (served) | `/opt/voicescore/frontend/build` |
| Backend venv | `/opt/voicescore/backend/.venv` |
| Backend `.env` | `/opt/voicescore/backend/.env` |
| Uploaded audio | `/opt/voicescore/backend/uploads` |
| systemd unit | `/etc/systemd/system/voicescore-backend.service` |
| Nginx site | `/etc/nginx/sites-available/voicescore` |
| Postgres config | `/etc/postgresql/16/main/postgresql.conf` |
| Postgres auth | `/etc/postgresql/16/main/pg_hba.conf` |

---

## 4. Testing changes safely

### 4.1 Frontend: dry-run the build before deploying

```bash
cd /opt/voicescore/frontend
npm run build
```

If the build fails, the old `build/` directory is **untouched** — the live site keeps working. Only the next successful `npm run build` overwrites it.

### 4.2 Backend: test before restart

After editing Python code, syntax-check it first:

```bash
cd /opt/voicescore/backend
source .venv/bin/activate
python -c "from app.main import app; print('OK')"
```

If that prints `OK`, restart:

```bash
sudo systemctl restart voicescore-backend
sudo journalctl -u voicescore-backend -n 30 --no-pager
```

### 4.3 Rollback

```bash
cd /opt/voicescore
git log --oneline -5
git checkout <previous-commit-sha>

# Backend
sudo systemctl restart voicescore-backend

# Frontend
cd frontend && npm install && npm run build
```

---

## 5. Adding HTTPS (when you have a domain)

Point a domain's A record at `77.93.153.54`, then:

```bash
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

Certbot rewrites the Nginx config, requests a free Let's Encrypt cert, and sets up auto-renewal via systemd timer.

**You should do this as soon as you have a domain** — browsers refuse microphone access on plain HTTP, so voice features will silently fail in production until HTTPS is on.

---

## 6. Common issues

### Backend won't start after `git pull`

Usually a missing dependency. Check logs:

```bash
sudo journalctl -u voicescore-backend -n 50 --no-pager
```

If `ModuleNotFoundError`, run `pip install -r requirements.txt` inside the venv.

### Frontend changes don't show up

Browser is caching. Hard refresh (Ctrl+Shift+R) or open DevTools → Application → Service Workers → Unregister.

### `502 Bad Gateway`

Backend is down. Check `systemctl status voicescore-backend` and the journal.

### `413 Request Entity Too Large`

Upload exceeds Nginx limit. Bump `client_max_body_size` in the site config (currently 60M).

### Postgres connection refused

```bash
sudo systemctl status postgresql
sudo ss -tlnp | grep 5433     # confirm it's listening on 5433, not 5432
```

If it's on 5432 again, re-apply the port edit in `postgresql.conf` and restart.

### Live Coach errors in logs

Expected — `LIVE_COACH_ENABLED=false` should silence them. If they persist, grep `config.py` and `app/services/coaching.py` for any place that ignores the flag.

---

## 7. Things still to do

- [ ] **HTTPS** — needs a domain name, then `certbot --nginx`. Required for microphone access in modern browsers.
- [ ] **Backups** — no scheduled DB backup yet. Add a cron job that runs `pg_dump` nightly into `/var/backups/voicescore/`.
- [ ] **Log rotation** — `journalctl` rotates automatically, but if upload directory grows, plan cleanup of `/opt/voicescore/backend/uploads/`.
- [ ] **Monitoring** — no uptime/alert system. Consider UptimeRobot or a simple cron + curl + email.
- [ ] **Secret hygiene** — `SECRET_KEY` and `DATABASE_URL` password are in `.env`. Don't commit it; it's not in git. Don't paste `.env` contents in support channels.
- [ ] **Live Coach** — currently disabled. If needed in production, wire to OpenAI or install Linux equivalents of the Windows binaries.
