curl -s -D - -o /dev/null -H 'Origin: https://sitio-malicioso.example' http://atlas-backend:4000/
echo '--- frontend ---'
curl -sI http://atlas-frontend/
