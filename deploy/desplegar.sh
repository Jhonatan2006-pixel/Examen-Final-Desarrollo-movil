#!/bin/bash
# Empaqueta el backend, lo sube a la instancia EC2 y ejecuta servidor-setup.sh.
# Uso (Git Bash, desde la raíz del repositorio):
#   bash deploy/desplegar.sh <ip-publica> <ruta-llave.pem>
set -euo pipefail

IP="${1:?Indique la IP pública de la instancia}"
LLAVE="${2:?Indique la ruta de la llave .pem}"
DOMINIO="${IP//./-}.sslip.io"
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
SSH_OPTS=(-i "$LLAVE" -o StrictHostKeyChecking=accept-new)

echo "==> Empaquetando backend"
tar -czf /tmp/backend.tar.gz -C "$RAIZ/backend" package.json package-lock.json src

echo "==> Subiendo a ec2-user@${IP}"
scp "${SSH_OPTS[@]}" /tmp/backend.tar.gz "$RAIZ/deploy/servidor-setup.sh" "ec2-user@${IP}:/tmp/"

echo "==> Configurando servidor"
ssh "${SSH_OPTS[@]}" "ec2-user@${IP}" "sudo bash /tmp/servidor-setup.sh ${DOMINIO} /tmp/backend.tar.gz"

echo "==> API disponible en https://${DOMINIO}"
