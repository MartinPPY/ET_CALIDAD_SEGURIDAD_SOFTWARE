for p in /.htpasswd /.bash_history /JAMonAdmin.jsp; do printf '%-18s -> ' $p; curl -s http://atlas-frontend$p | head -c 70; echo; done
