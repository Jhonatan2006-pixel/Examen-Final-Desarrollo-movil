#!/bin/bash
# Configura el backend de InspectaApp en una instancia EC2 (Amazon Linux 2023).
# Instala Node.js 24, Caddy (HTTPS automático con Let's Encrypt) y servicios systemd.
#
# Uso (en el servidor, como root):  bash servidor-setup.sh <dominio> /tmp/backend.tar.gz
#   <dominio>: p. ej. 3-85-10-20.sslip.io (resuelve a la IP pública 3.85.10.20)
set -euo pipefail

DOMINIO="${1:?Indique el dominio, p. ej. 3-85-10-20.sslip.io}"
PAQUETE="${2:-/tmp/backend.tar.gz}"
APP_DIR=/opt/inspecta/backend

case "$(uname -m)" in
  x86_64) NODE_ARCH=x64; CADDY_ARCH=amd64 ;;
  aarch64) NODE_ARCH=arm64; CADDY_ARCH=arm64 ;;
  *) echo "Arquitectura no soportada: $(uname -m)"; exit 1 ;;
esac

echo "==> Node.js 24"
if ! command -v node >/dev/null || [[ "$(node -v)" != v24* ]]; then
  ARCHIVO=$(curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | grep -o "node-v[0-9.]*-linux-${NODE_ARCH}.tar.xz" | head -1)
  curl -fsSL "https://nodejs.org/dist/latest-v24.x/${ARCHIVO}" -o /tmp/node.tar.xz
  tar -xJf /tmp/node.tar.xz -C /usr/local --strip-components=1
  rm /tmp/node.tar.xz
fi
node -v

echo "==> Caddy"
if ! command -v caddy >/dev/null; then
  curl -fsSL "https://caddyserver.com/api/download?os=linux&arch=${CADDY_ARCH}" -o /usr/local/bin/caddy
  chmod +x /usr/local/bin/caddy
fi
caddy version

echo "==> Usuarios del sistema"
id inspecta >/dev/null 2>&1 || useradd --system --home-dir /opt/inspecta --shell /sbin/nologin inspecta
id caddy >/dev/null 2>&1 || useradd --system --home-dir /var/lib/caddy --shell /sbin/nologin caddy
mkdir -p /var/lib/caddy /etc/caddy && chown caddy:caddy /var/lib/caddy

echo "==> Código del backend"
mkdir -p "$APP_DIR"
tar -xzf "$PAQUETE" -C "$APP_DIR"
cd "$APP_DIR"
npm ci --omit=dev --no-audit --no-fund

# Variables de entorno (se generan una sola vez para conservar el secreto JWT).
if [[ ! -f "$APP_DIR/.env" ]]; then
  cat > "$APP_DIR/.env" <<EOF
PORT=3000
JWT_SECRET=$(openssl rand -hex 32)
JWT_EXPIRES_IN=7d
CARNE_ULTIMOS4=1982
PUBLIC_URL=https://${DOMINIO}
EOF
fi
sed -i "s#^PUBLIC_URL=.*#PUBLIC_URL=https://${DOMINIO}#" "$APP_DIR/.env"
chmod 600 "$APP_DIR/.env"
chown -R inspecta:inspecta /opt/inspecta

echo "==> Servicio del API"
cat > /etc/systemd/system/inspecta-api.service <<EOF
[Unit]
Description=InspectaApp API (Node.js)
After=network.target

[Service]
User=inspecta
WorkingDirectory=${APP_DIR}
EnvironmentFile=${APP_DIR}/.env
ExecStart=/usr/local/bin/node --disable-warning=ExperimentalWarning src/server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

echo "==> Caddy (proxy inverso con HTTPS)"
cat > /etc/caddy/Caddyfile <<EOF
${DOMINIO} {
  encode gzip
  reverse_proxy 127.0.0.1:3000
}
EOF

cat > /etc/systemd/system/caddy.service <<EOF
[Unit]
Description=Caddy
After=network-online.target
Wants=network-online.target

[Service]
User=caddy
Environment=XDG_DATA_HOME=/var/lib/caddy XDG_CONFIG_HOME=/var/lib/caddy
ExecStart=/usr/local/bin/caddy run --config /etc/caddy/Caddyfile
ExecReload=/usr/local/bin/caddy reload --config /etc/caddy/Caddyfile
AmbientCapabilities=CAP_NET_BIND_SERVICE
Restart=always

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable inspecta-api caddy
systemctl restart inspecta-api caddy
sleep 2
systemctl --no-pager --lines=5 status inspecta-api caddy || true
echo "==> Listo: https://${DOMINIO}"
