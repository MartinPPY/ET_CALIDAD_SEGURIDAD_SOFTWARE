echo 'Gitleaks sobre el historial git completo (valores redactados por la herramienta)'
jq -r '.[] | [.RuleID, (.File+":"+(.StartLine|tostring)), (.Commit[0:7]), .Date[0:10], .Secret] | @tsv' /auditoria/codigo/gitleaks-historial.json | column -t -s $'\t'
