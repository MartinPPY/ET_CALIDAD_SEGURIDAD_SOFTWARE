# Estacion de auditoria Kali Linux (solo herramientas de pentest web, sin entorno grafico)
FROM kalilinux/kali-rolling
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
      nmap nikto whatweb gobuster ffuf dirb sqlmap hydra wfuzz \
      curl jq python3 python3-requests python3-jwt postgresql-client bsdextrautils ca-certificates iputils-ping dnsutils netcat-openbsd \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /auditoria
CMD ["sleep", "infinity"]
