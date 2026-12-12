export PGPASSWORD=postgres
psql -h atlas-postgres -U postgres -d atlas -c "select nombre_usuario, left(contrasena_hash,1)||'***' as clave, length(contrasena_hash) as largo from usuarios"
psql -h atlas-postgres -U postgres -d atlas -c "select nombre, left(rut,3)||'****' as rut, nombre_banco, left(numero_cuenta,2)||'******' as cuenta from clientes"
psql -h atlas-postgres -U postgres -d atlas -At -c "select 'superusuario: '||rolsuper from pg_roles where rolname='postgres'"
