/**
 * Pont local Studio ↔ Adobe After Effects (macOS).
 *
 * Plugin Vite : ajoute au serveur de développement quelques routes /api/ae/* qui
 * pilotent After Effects via AppleScript (DoScript). Seul l'ordinateur lui-même
 * (localhost) peut les appeler : un script AE peut tout faire sur la machine,
 * donc personne d'autre sur le réseau ne doit pouvoir en envoyer.
 *
 *   GET  /api/ae/status   → AE est-il ouvert ? quelle version ?
 *   POST /api/ae/run      → { script } exécuté dans AE, renvoie { ok, result }
 *   GET  /api/ae/inbox    → sélection envoyée par le panneau AE (fichier déposé)
 */
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'http';

const INBOX_DIR = path.join(os.homedir(), 'Documents', 'ElasticMotion');
const INBOX_FILE = path.join(INBOX_DIR, 'ae_selection.json');
const MAX_BODY = 40 * 1024 * 1024;

function send(res: ServerResponse, code: number, body: unknown) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** Seulement depuis cet ordinateur, et seulement depuis la page du Studio (pas un autre site). */
function isTrusted(req: IncomingMessage): boolean {
  const addr = req.socket.remoteAddress || '';
  const local = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
  if (!local) return false;
  const host = (req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
  if (!LOCAL_HOSTS.has(host)) return false; // anti « DNS rebinding »
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (!LOCAL_HOSTS.has(new URL(origin).hostname.toLowerCase())) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('trop gros'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function run(cmd: string, args: string[], timeoutMs: number): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      const code = error ? (typeof (error as { code?: unknown }).code === 'number' ? (error as { code: number }).code : 1) : 0;
      resolve({ code, out: String(stdout || ''), err: String(stderr || (error ? error.message : '')) });
    });
  });
}

/** Nom de l'application AE ouverte, ex. « Adobe After Effects 2026 » (null si fermée). */
async function runningAfterEffects(): Promise<string | null> {
  if (process.platform !== 'darwin') return null;
  const { out } = await run('/bin/ps', ['-axo', 'command'], 5000);
  const names: string[] = [];
  for (const line of out.split('\n')) {
    const m = line.match(/\/(Adobe After Effects[^/]*)\.app\/Contents\/MacOS\/After Effects(\s|$)/);
    if (m) names.push(m[1]);
  }
  if (!names.length) return null;
  names.sort();
  return names[names.length - 1];
}

let busy = false;

async function runInAfterEffects(script: string): Promise<{ ok: boolean; result?: string; error?: string; app?: string }> {
  if (process.platform !== 'darwin') {
    return { ok: false, error: "L'envoi direct ne marche que sur Mac. Télécharge le .jsx et lance-le dans AE." };
  }
  const appName = await runningAfterEffects();
  if (!appName) return { ok: false, error: 'After Effects n’est pas ouvert.' };
  if (busy) return { ok: false, error: 'After Effects est déjà en train d’exécuter un script du Studio.' };
  busy = true;
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const tmp = path.join(os.tmpdir(), `elasticmotion_${stamp}.jsx`);
  const outFile = path.join(os.tmpdir(), `elasticmotion_${stamp}_resultat.txt`);
  // DoScript (AppleScript) ne renvoie pas la valeur du script : le script l'écrit dans un fichier.
  const lit = (s: string) => JSON.stringify(s).split('\u2028').join('\\u2028').split('\u2029').join('\\u2029');
  const wrapped = [
    '(function () {',
    '  var __r;',
    `  try { __r = eval(${lit(script)}); } catch (e) { __r = "ERREUR_AE: " + e.toString() + (e.line ? " (ligne " + e.line + ")" : ""); }`,
    `  var __f = new File(${lit(outFile)}); __f.encoding = "UTF-8";`,
    '  if (__f.open("w")) { __f.write(__r === undefined || __r === null ? "" : String(__r)); __f.close(); }',
    '})();',
  ].join('\n');
  try {
    fs.writeFileSync(tmp, wrapped, 'utf8');
    // Le nom de l'appli vient de la liste des processus (jamais du navigateur) : sûr à insérer.
    const as = [
      'on run argv',
      `  set src to read (POSIX file (item 1 of argv)) as «class utf8»`,
      '  with timeout of 900 seconds',
      `    tell application "${appName.replace(/"/g, '')}"`,
      '      activate',
      '      set r to DoScript src',
      '    end tell',
      '  end timeout',
      '  if r is missing value then return ""',
      '  return r as text',
      'end run',
    ];
    const args: string[] = [];
    as.forEach((l) => args.push('-e', l));
    args.push(tmp);
    const { code, out, err } = await run('/usr/bin/osascript', args, 920_000);
    if (code !== 0) {
      let msg = err.trim();
      if (/-1743|not authori[sz]ed|pas autoris/i.test(msg)) {
        msg = 'macOS bloque le contrôle d’After Effects. Va dans Réglages Système › Confidentialité et sécurité › Automatisation, et autorise ton Terminal (ou Node) à contrôler After Effects.';
      }
      return { ok: false, error: msg || 'Erreur AppleScript', app: appName };
    }
    void out;
    if (!fs.existsSync(outFile)) {
      return {
        ok: false,
        app: appName,
        error: 'After Effects n’a pas pu répondre. Active : Préférences › Scripts et expressions › « Autoriser les scripts à écrire des fichiers et à accéder au réseau ».',
      };
    }
    const result = fs.readFileSync(outFile, 'utf8');
    if (result.startsWith('ERREUR_AE: ')) return { ok: false, app: appName, error: `Erreur dans After Effects : ${result.slice(11)}` };
    return { ok: true, result, app: appName };
  } finally {
    busy = false;
    for (const f of [tmp, outFile]) {
      try {
        fs.unlinkSync(f);
      } catch {
        /* déjà supprimé */
      }
    }
  }
}

export function aeBridgePlugin(): Plugin {
  return {
    name: 'elasticmotion-ae-bridge',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '').split('?')[0];
        if (!url.startsWith('/api/ae/')) return next();
        if (!isTrusted(req)) return send(res, 403, { ok: false, error: 'Réservé à cet ordinateur (localhost).' });
        try {
          if (url === '/api/ae/status' && req.method === 'GET') {
            const appName = await runningAfterEffects();
            return send(res, 200, { ok: true, platform: process.platform, running: Boolean(appName), app: appName });
          }
          if (url === '/api/ae/run' && req.method === 'POST') {
            const body = JSON.parse(await readBody(req)) as { script?: unknown };
            if (typeof body.script !== 'string' || !body.script.trim()) return send(res, 400, { ok: false, error: 'script vide' });
            return send(res, 200, await runInAfterEffects(body.script));
          }
          if (url === '/api/ae/inbox' && req.method === 'GET') {
            if (!fs.existsSync(INBOX_FILE)) return send(res, 200, { ok: true, payload: null });
            const text = fs.readFileSync(INBOX_FILE, 'utf8');
            try {
              fs.renameSync(INBOX_FILE, INBOX_FILE.replace(/\.json$/, '_lu.json'));
            } catch {
              fs.unlinkSync(INBOX_FILE);
            }
            return send(res, 200, { ok: true, payload: text });
          }
          return send(res, 404, { ok: false, error: 'route inconnue' });
        } catch (e) {
          return send(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
        }
      });
    },
  };
}
