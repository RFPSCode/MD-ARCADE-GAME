// Firebase entry point: one HTTPS function "api" (網站上的 /api 會轉到這裡，見 firebase.json)。
'use strict';
const { onRequest } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');
const admin = require('firebase-admin');
const core = require('./core');
const makeServer = require('./server');

admin.initializeApp();
const fs = admin.firestore();
fs.settings({ ignoreUndefinedProperties: true });
// 台灣機房；只開一台，整個班級資料放在記憶體裡排隊處理（見 server.js）
setGlobalOptions({ region: 'asia-east1', maxInstances: 1 });
const server = makeServer(fs, core);

exports.api = onRequest({ concurrency: 80, cpu: 1, memory: '512MiB', timeoutSeconds: 60, cors: true, invoker: 'public' }, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    if (req.query.action === 'ping') { try { res.json(await server.run({ action: 'ping' })); } catch (e) { res.status(500).json({ status: 'error', error: String(e.message || e) }); } return; }
    res.json({ ok: true, app: 'arcade-academy', server: 'firebase' }); return;
  }
  let body = req.body;
  try {
    if (Buffer.isBuffer(body)) body = body.toString('utf8');
    if (typeof body === 'string') body = JSON.parse(body);
    if (!body || typeof body !== 'object' && req.rawBody) body = JSON.parse(req.rawBody.toString('utf8'));
  } catch (e) { res.json({ ok: false, error: 'bad request' }); return; }
  if (!body || typeof body !== 'object') { res.json({ ok: false, error: 'bad request' }); return; }
  try { res.json(await server.run(body)); } catch (e) { console.error(e); res.json({ ok: false, error: String((e && e.message) || e) }); }
});
