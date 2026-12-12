# Estacion de auditoria Kali Linux (solo herramientas de pentest web, sin entorno grafico)
FROM kalilinux/kali-rolling
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
      nmap nikto whatweb gobuster ffuf dirb sqlmap hydra wfuzz \
      curl jq python3 python3-requests python3-jwt postgresql-client bsdextrautils ca-certificates iputils-ping dnsutils netcat-openbsd \
    && rm -rf /var/lib/apt/lists/*
# Usuario sin privilegios: ninguna herramienta usada requiere root (nmap usa TCP connect)
RUN useradd -m -s /bin/bash auditor && install -d -m 700 -o auditor -g auditor /home/auditor/.auditoria
USER auditor
WORKDIR /auditoria
CMD ["sleep", "infinity"]
