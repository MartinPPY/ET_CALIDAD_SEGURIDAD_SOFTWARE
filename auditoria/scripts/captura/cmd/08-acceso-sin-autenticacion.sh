for ep in /auditoria /usuarios/1 /empresas /roles /docs/; do printf 'GET %-14s -> HTTP %s\n' $ep $(curl -s -o /dev/null -w '%{http_code}' http://atlas-backend:4000$ep); done
echo '--- /usuarios/1 sin token ---'
curl -s http://atlas-backend:4000/usuarios/1; echo
