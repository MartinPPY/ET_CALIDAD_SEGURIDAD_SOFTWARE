// CP-13: cifrado en transito del frontend, la API y PostgreSQL.
// Uso: node security/check-tls.mjs
import net from 'node:net';
import tls from 'node:tls';
import { API_URL, WEB_URL } from '../helpers/api.js';
import { saveChecks } from '../helpers/checks.mjs';

const checks = [];
const check = (title, passed, detail) => checks.push({ cp: 'CP-13', title, passed, detail });

/** HTTP en claro debe redirigir a HTTPS o rechazarse. */
async function plainHttp(name, url) {
  try {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
    const redirects = res.status >= 300 && res.status < 400 && String(res.headers.get('location')).startsWith('https:');
    check(`${name}: HTTP redirige a HTTPS o se rechaza`, redirects, `HTTP ${res.status}`);
  } catch {
    check(`${name}: HTTP redirige a HTTPS o se rechaza`, true, 'conexión rechazada');
  }
}

/** HTTPS disponible con TLS 1.2 o superior (el certificado local puede ser autofirmado). */
function https(name, url) {
  const { hostname, port } = new URL(url);
  return new Promise((resolve) => {
    const socket = tls.connect({ host: hostname, port: Number(port), minVersion: 'TLSv1.2', rejectUnauthorized: false, timeout: 10000 });
    const done = (passed, detail) => {
      check(`${name}: HTTPS con TLS 1.2 o superior`, passed, detail);
      socket.destroy();
      resolve();
    };
    socket.once('secureConnect', () => done(true, socket.getProtocol()));
    socket.once('error', () => done(false, 'sin TLS'));
    socket.once('timeout', () => done(false, 'sin respuesta TLS'));
  });
}

/** SSLRequest del protocolo de PostgreSQL: 'S' acepta TLS, 'N' no. */
function postgres(host, port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: 10000 });
    const done = (passed, detail) => {
      check('PostgreSQL: puerto publicado exige cifrado', passed, detail);
      socket.destroy();
      resolve();
    };
    socket.once('connect', () => socket.write(Buffer.from([0, 0, 0, 8, 4, 210, 22, 47])));
    socket.once('data', (d) => done(d.toString()[0] === 'S', d.toString()[0] === 'S' ? 'acepta TLS' : `puerto ${port} sin TLS`));
    socket.once('error', () => done(true, 'puerto no publicado'));
    socket.once('timeout', () => done(false, 'sin respuesta'));
  });
}

for (const [name, url] of [['frontend', WEB_URL], ['API', API_URL]]) {
  await plainHttp(name, url);
  await https(name, url);
}
await postgres(new URL(API_URL).hostname, Number(process.env.PORT_POSTGRES || 15432));

saveChecks('tls', checks);
