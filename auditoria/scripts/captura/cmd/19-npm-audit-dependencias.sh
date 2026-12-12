for f in BACKEND FRONTEND; do for t in '' '-prod'; do printf '%-10s %-12s ' $f "${t:-completo}"; jq -c '.metadata.vulnerabilities' /auditoria/codigo/npm-audit-$f$t.json; done; done
echo '--- criticas y altas en produccion (backend) ---'
jq -r '.vulnerabilities | to_entries[] | select(.value.severity=="critical" or .value.severity=="high") | [.value.severity, .key, ((.value.via[]|objects|.title)//"(transitiva)")] | @tsv' /auditoria/codigo/npm-audit-BACKEND-prod.json | sort -u | column -t -s $'\t'
