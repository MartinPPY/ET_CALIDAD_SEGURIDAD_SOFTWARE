// CP-15: puntaje SUS a partir de usability/sus-respuestas.csv. El cuestionario lo responden personas;
// mientras falten respuestas la verificacion queda pendiente (ni aprobada ni fallida).
// Uso: node usability/sus.mjs
import fs from 'node:fs';
import path from 'node:path';
import { saveChecks } from '../helpers/checks.mjs';

const MIN_PARTICIPANTES = 5;
const MIN_MAYORES = 2;
const UMBRAL = 68;

const [, ...filas] = fs
  .readFileSync(path.resolve('usability', 'sus-respuestas.csv'), 'utf8')
  .split(/\r?\n/)
  .map((linea) => linea.trim())
  .filter((linea) => linea && !linea.startsWith('#'))
  .map((linea) => linea.split(',').map((v) => v.trim()));

const participantes = filas.map(([id, mayor, ...respuestas]) => ({
  id,
  mayor: /^s[ií]$/i.test(mayor),
  respuestas: respuestas.map(Number),
}));

// Preguntas impares: respuesta - 1; pares: 5 - respuesta. Suma x 2,5.
const puntaje = (r) => r.reduce((suma, v, i) => suma + (i % 2 === 0 ? v - 1 : 5 - v), 0) * 2.5;
const validas = (r) => r.length === 10 && r.every((v) => Number.isInteger(v) && v >= 1 && v <= 5);

const invalidas = participantes.filter((p) => !validas(p.respuestas)).map((p) => p.id);
const mayores = participantes.filter((p) => p.mayor).length;
const check = { cp: 'CP-15', title: `puntaje SUS ≥ ${UMBRAL}`, passed: false };

if (invalidas.length) {
  check.detail = `respuestas inválidas de: ${invalidas.join(', ')}`;
} else if (participantes.length < MIN_PARTICIPANTES || mayores < MIN_MAYORES) {
  check.pending = true;
  check.detail = `${participantes.length}/${MIN_PARTICIPANTES} participantes, ${mayores}/${MIN_MAYORES} adultos mayores`;
} else {
  const promedio = participantes.reduce((suma, p) => suma + puntaje(p.respuestas), 0) / participantes.length;
  check.passed = promedio >= UMBRAL;
  check.detail = `promedio ${promedio.toFixed(1)} con ${participantes.length} participantes`;
}

saveChecks('sus', [check]);
