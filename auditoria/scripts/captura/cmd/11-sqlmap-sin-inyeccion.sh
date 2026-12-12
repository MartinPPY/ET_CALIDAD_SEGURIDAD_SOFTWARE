grep -hE 'testing |does not seem|do not appear' /auditoria/evidencias/03-explotacion/04-sqlmap-login.log | cut -c1-150 | tail -12
