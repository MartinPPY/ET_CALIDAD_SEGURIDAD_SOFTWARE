// Relacion entre reglas de analisis estatico (ESLint y SonarCloud) y casos de prueba.
// `tools` indica que herramienta tiene reglas para el caso: solo esas reportan "sin hallazgos".
export const CASES = [
  {
    cp: 'CP-07',
    title: 'límite de tamaño en la carga de archivos',
    tools: ['sonar'],
    eslint: [],
    sonar: [/:S5693$/],
  },
  {
    cp: 'CP-11',
    title: 'sin inyección, XSS, CORS abierto ni exposición de la tecnología',
    tools: ['eslint', 'sonar'],
    eslint: [/^no-unsanitized\//, /^security\/detect-(eval-with-expression|child-process|non-literal-regexp|non-literal-require|non-literal-fs-filename|object-injection|unsafe-regex|disable-mustache-escape|bidi-characters)$/],
    // S5122 CORS permisivo, S5689 X-Powered-By, S2076/S2077/S3649 inyeccion, S5131/S5696 XSS
    sonar: [/:S(5122|5689|2076|2077|3649|5131|5696|1523)$/],
  },
  {
    cp: 'CP-12',
    title: 'sin secretos ni contraseñas escritos en el código',
    tools: ['sonar'],
    eslint: [],
    sonar: [/^secrets:/, /:S(2068|6437|6697|6698|6702|6706)$/],
  },
  {
    cp: 'CP-13',
    title: 'sin protocolos en claro',
    tools: ['sonar'],
    eslint: [],
    sonar: [/:S5332$/],
  },
  {
    cp: 'CP-15',
    title: 'etiquetas y semántica de accesibilidad',
    tools: ['eslint'],
    eslint: [/^jsx-a11y\//],
    sonar: [],
  },
];

/** Construye las verificaciones de una herramienta a partir de [{rule, location}]. */
export function checksFor(tool, label, findings) {
  return CASES.filter((c) => c.tools.includes(tool)).map((c) => {
    const hits = findings.filter((f) => c[tool].some((re) => re.test(f.rule)));
    const rules = [...new Set(hits.map((h) => h.rule))].slice(0, 4).join(', ');
    return {
      cp: c.cp,
      title: `${label}: ${c.title}`,
      passed: hits.length === 0,
      detail: hits.length ? `${hits.length} hallazgos (${rules}), p. ej. ${hits[0].location}` : 'sin hallazgos',
    };
  });
}
