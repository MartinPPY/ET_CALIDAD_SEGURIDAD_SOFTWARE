#!/usr/bin/env bash
# Muestra y ejecuta un comando de evidencia dentro de atlas-kali, con prompt visible.
#   bash /auditoria/scripts/captura/mostrar.sh /auditoria/scripts/captura/cmd/NOMBRE.sh
CMD_FILE="$1"
clear
printf '\e[1;36m=== Auditoria de seguridad Atlas (ET ISY1102) - estacion Kali Linux ===\e[0m\n'
while IFS= read -r linea; do
  [[ -z "$linea" ]] && continue
  printf '\e[1;32m%s@kali\e[0m:\e[1;34m/auditoria\e[0m# %s\n' "$(whoami)" "$linea"
done < "$CMD_FILE"
echo
bash "$CMD_FILE"
echo
printf '\e[2m[evidencia capturada %s]\e[0m\n' "$(date '+%F %T')"
sleep 3600
