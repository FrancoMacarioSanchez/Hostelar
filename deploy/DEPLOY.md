# Deploy de Hostelar (VPS de CoreX)

Rutas: código `/opt/corexit/hostelar/app` (rama `main`), venv `/opt/corexit/hostelar/venv`, `.env`
`/opt/corexit/hostelar/.env` (ver `.env.example`), frontend compilado `/opt/corexit/hostelar/web`, fotos
`/srv/hostelar/media`. Servicio `hostelar` (gunicorn en 127.0.0.1:8097). URL: https://hostelar.corexit.tech
(el DNS comodín `*.corexit.tech` ya apunta al VPS).

## 1. Usuario, carpetas y base
```bash
sudo adduser --system --group --home /opt/corexit/hostelar hostelar
sudo mkdir -p /srv/hostelar/media /opt/corexit/hostelar/web /var/www/certbot
sudo chown -R hostelar:hostelar /srv/hostelar /opt/corexit/hostelar && sudo usermod -aG hostelar www-data
sudo -u postgres psql -c "CREATE ROLE hostelar LOGIN PASSWORD '<clave>';"
sudo -u postgres createdb -O hostelar hostelar
```
django-tenants crea un esquema por hotel: el rol es dueño de la base, no necesita más permisos.

## 2. Código, entorno y migraciones
```bash
sudo -u hostelar git clone -b main https://github.com/FrancoMacarioSanchez/Hostelar /opt/corexit/hostelar/app
cd /opt/corexit/hostelar && sudo -u hostelar python3 -m venv venv
sudo -u hostelar venv/bin/pip install -r app/backend/requirements.txt
sudo -u hostelar cp app/.env.example .env && sudo chmod 600 .env   # completar sin mostrar valores
# VIAJAR_TOKEN: copiarlo de /etc/corex/viajar.env (compartido con Rumbo y Viajecitos)
cd app/backend && sudo -u hostelar bash -c 'set -a; . ../../.env; set +a; ../../venv/bin/python manage.py migrate_schemas --shared && ../../venv/bin/python manage.py collectstatic --noinput'
```

## 3. Frontend
```bash
cd /opt/corexit/hostelar/app/frontend && sudo -u hostelar npm ci && sudo -u hostelar npm run build
sudo -u hostelar rsync -a --delete dist/ /opt/corexit/hostelar/web/
```
Sin Node en el VPS: compilar en otra máquina (`npm ci && npm run build`) y copiar `dist/` con scp.

## 4. Servicio, nginx y SSL
```bash
sudo cp deploy/hostelar.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now hostelar
sudo cp deploy/nginx-hostelar.conf /etc/nginx/sites-available/hostelar
sudo certbot certonly --webroot -w /var/www/certbot -d hostelar.corexit.tech   # con un bloque :80 temporal, o --nginx
sudo ln -s /etc/nginx/sites-available/hostelar /etc/nginx/sites-enabled/hostelar && sudo nginx -t && sudo systemctl reload nginx
sudo crontab -u hostelar deploy/cron.txt
```

## 5. Hub
```bash
# En el Hub (/opt/corexit/web/app), con el COREX_AGENT_TOKEN de Hostelar:
python manage.py corex_setup hostelar --api-url https://hostelar.corexit.tech/corex/v1/ --api-token <COREX_AGENT_TOKEN>
```
El token de ingesta que imprime va en `COREX_HUB_INGEST_TOKEN` de Hostelar. Planes de publicidad: docs/HUB.md.

## Actualizar
La primera vez con docs/OPERACION.md: completar `CLAVE_CIFRADO`, `EMAIL_*`, `VIAJECITOS_URL` y `VIAJAR_API_KEY` en `.env`, y
volver a cargar el cron (`sudo crontab -u hostelar deploy/cron.txt`): sin la tarea `hostelar_tareas` no salen mails ni se
liberan las reservas sin pagar.
```bash
cd /opt/corexit/hostelar/app && sudo -u hostelar git pull
sudo -u hostelar ../venv/bin/pip install -r backend/requirements.txt
cd backend && sudo -u hostelar bash -c 'set -a; . ../../.env; set +a; ../../venv/bin/python manage.py migrate_schemas && ../../venv/bin/python manage.py collectstatic --noinput'
cd ../frontend && sudo -u hostelar npm ci && sudo -u hostelar npm run build && sudo -u hostelar rsync -a --delete dist/ /opt/corexit/hostelar/web/
sudo systemctl restart hostelar
```
