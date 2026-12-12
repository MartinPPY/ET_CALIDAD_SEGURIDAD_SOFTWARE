nmap -Pn -sV -p 80,4000,5432 atlas-frontend atlas-backend atlas-postgres | grep -E 'scan report|^[0-9]+/tcp|done'
