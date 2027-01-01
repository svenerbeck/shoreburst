import { analyze } from './beats.js';
onmessage = (e) => { try { postMessage({ ok: analyze(e.data.x, e.data.sr) }); } catch (err) { postMessage({ error: String(err) }); } };
