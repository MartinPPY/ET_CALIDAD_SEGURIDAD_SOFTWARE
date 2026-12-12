export PGPASSWORD=postgres
Q() { psql -h atlas-postgres -U postgres -d atlas -At -c "$1"; }
Q "select 'antes:   rol id=2 nombre='||nombre||'   (auditoria rol 2: '||(select count(*) from auditoria where accion='ROLES_ACTUALIZAR: actualizó rol ID 2')||' registros)' from roles where id=2"
curl -s -X PUT http://atlas-backend:4000/roles/2 -H 'Content-Type: application/json' -d '{"nombre":"rol-alterado-sin-token"}'; echo
Q "select 'despues: rol id=2 nombre='||nombre||'   (auditoria rol 2: '||(select count(*) from auditoria where accion='ROLES_ACTUALIZAR: actualizó rol ID 2')||' registros)' from roles where id=2"
curl -s -o /dev/null -X PUT http://atlas-backend:4000/roles/2 -H 'Content-Type: application/json' -d '{"nombre":"editor"}'
Q "select 'restaurado: rol id=2 nombre='||nombre from roles where id=2"
