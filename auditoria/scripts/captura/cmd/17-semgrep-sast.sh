echo 'Semgrep: 226 reglas (javascript, nodejsscan, expressjs, react, secrets, owasp-top-ten) sobre 46 archivos'
jq -r '.results[] | [.extra.severity, (.check_id|split(".")|last), (.path+":"+(.start.line|tostring)), (.extra.message|.[0:90])] | @tsv' /auditoria/codigo/semgrep.json | column -t -s $'\t'
