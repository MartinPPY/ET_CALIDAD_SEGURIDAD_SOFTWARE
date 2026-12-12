#!/usr/bin/env bash
# Fase 2 - Reconocimiento y escaneo (se ejecuta DENTRO del contenedor atlas-kali).
#   docker exec atlas-kali bash /auditoria/scripts/01-reconocimiento.sh
# Alcance autorizado: solo los contenedores del entorno local de Atlas (red atlas-network).
set -u
OUT=/auditoria/evidencias/01-reconocimiento
mkdir -p "$OUT"
FRONT=atlas-frontend; BACK=atlas-backend; DB=atlas-postgres
# Protocolo configurable: http en el laboratorio local, https en un entorno con TLS
SCHEME="${ATLAS_SCHEME:-http}"
FRONT_URL="$SCHEME://$FRONT/"; BACK_URL="$SCHEME://$BACK:4000/"
# Archivos de trabajo en un directorio privado (no en /tmp, que es escribible por todos)
WORK="$HOME/.auditoria"; mkdir -p "$WORK" && chmod 700 "$WORK"
ts() { date '+%H:%M:%S'; }

echo "[$(ts)] Resolucion de objetivos" | tee "$OUT/00-objetivos.txt"
for h in $FRONT $BACK $DB; do getent hosts $h | tee -a "$OUT/00-objetivos.txt"; done

echo "[$(ts)] nmap: todos los puertos TCP, deteccion de servicios y scripts por defecto"
nmap -Pn -sV -sC -p- -T4 --open $FRONT $BACK $DB -oN "$OUT/01-nmap-servicios.txt" -oX "$OUT/01-nmap-servicios.xml" > /dev/null

echo "[$(ts)] nmap: scripts HTTP (cabeceras, metodos, titulos, CORS)"
nmap -Pn -p80 --script http-headers,http-methods,http-title,http-security-headers $FRONT -oN "$OUT/02-nmap-http-frontend.txt" > /dev/null
nmap -Pn -p4000 --script http-headers,http-methods,http-title,http-cors,http-security-headers $BACK -oN "$OUT/02-nmap-http-backend.txt" > /dev/null

echo "[$(ts)] whatweb: huella tecnologica"
whatweb -a 3 --color=never "$FRONT_URL" "$BACK_URL" > "$OUT/03-whatweb.txt" 2>&1

echo "[$(ts)] nikto: vulnerabilidades conocidas de servidor web"
nikto -h "$FRONT_URL" -maxtime 240s -nointeractive -Format txt -output "$OUT/04-nikto-frontend.txt" > /dev/null 2>&1
nikto -h "$BACK_URL" -maxtime 240s -nointeractive -Format txt -output "$OUT/04-nikto-backend.txt" > /dev/null 2>&1

echo "[$(ts)] gobuster: descubrimiento de rutas de la API"
gobuster dir -u "$BACK_URL" -w /usr/share/dirb/wordlists/common.txt -t 20 -q --no-error -b 404 -o "$OUT/05-gobuster-backend.txt" > /dev/null 2>&1

echo "[$(ts)] PostgreSQL: prueba de credenciales por defecto (lista minima)"
printf "postgres\nadmin\natlas\nroot\n" > "$WORK/users.txt"; printf "postgres\nadmin\natlas\n123456\npassword\nalone15\n" > "$WORK/pass.txt"
hydra -L "$WORK/users.txt" -P "$WORK/pass.txt" -t 4 -f -o "$OUT/06-hydra-postgres.txt" postgres://$DB > "$OUT/06-hydra-postgres.log" 2>&1

echo "[$(ts)] Fin del reconocimiento"
