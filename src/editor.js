// Raketen-Editor (rechte Seitenleiste).
import { pfad } from './web.js';
import './editor.css';
import { SHAPES } from './shapes.js'; import { TEILBAR, gruppen } from './teile.js';
import { AUFBAU, FOLGE, EFFECTS, MOTIONS, ORIGINS, SOUNDS, MODELS, KEYS, newId, normalizeRocket, normalizeStage, parsePrompt } from './rockets.js';
import { T, TM, zahl, sprache } from './sprache.js';
import { imagePoints, strokesToPoints, textPoints, textSchnitte, spreadOrder, fileToImageData } from './image-points.js';

const MAX_STAGES = 5, MAX_POINTS = 700, TEXT_POINTS = 500, AUTO_MS = 700, VIEW = 0.92; // VIEW: Rand der Zeichenfläche
const labels = (map) => Object.entries(map).map(([k, v]) => [k, T(v.label || v)]);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const de = (v, d = 0) => zahl(v, d);
const STK = (v) => T('{n} Stück', { n: de(v) }), METER = (v) => de(v) + ' m', SEC2 = (v) => de(v, 2) + ' s', SEC = (v) => de(v, 1) + ' s', PCT = (v) => de(v * 100) + ' %';

/** DOM-Baukasten: Texte landen immer als Textknoten, nie als HTML */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden' || k === 'className') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((c) => c != null && c !== false));
  return el;
}
const field = (label, control, extra) => h('label', { className: 'ed-field' }, h('span', { className: 'ed-label' }, label, extra), control);
const select = (f, value, options, onchange) => { const el = h('select', { 'data-f': f, onchange: () => onchange(el.value) }, options.map(([v, l]) => h('option', { value: v }, l))); el.value = value; return el; };
const button = (f, text, onclick, props = {}) => h('button', { type: 'button', 'data-f': f, onclick, ...props }, text);
function slider(f, label, value, [min, max, step], fmt, oninput) {
  const out = h('output', { className: 'ed-val' }, fmt(value));
  const el = h('input', { type: 'range', min, max, step, value, 'data-f': f, 'aria-valuetext': fmt(value), oninput: () => { const v = +el.value; out.textContent = fmt(v); el.setAttribute('aria-valuetext', fmt(v)); oninput(v); } });
  return field(label, el, out);
}
const color = (f, label, value, oninput) => { const el = h('input', { type: 'color', value, 'data-f': f, oninput: () => oninput(el.value) }); return field(label, el); };
const check = (f, label, checked, onchange) => { const el = h('input', { type: 'checkbox', checked, 'data-f': f, onchange: () => onchange(el.checked) }); return h('label', { className: 'ed-check' }, el, h('span', {}, label)); };

export class Editor {
  #timer = 0; #abort = null; #back = null; #ui = new WeakMap();
  constructor(rootEl, api) {
    this.root = rootEl; this.api = api; this.auto = true; this.dirty = false; this.isNew = true; this.draft = null; this.ask = null; this.msg = null; this.promptMsg = null; this.build = false;
    rootEl.classList.add('ed-panel'); rootEl.hidden = true; rootEl.tabIndex = -1; rootEl.setAttribute('role', 'dialog'); rootEl.setAttribute('aria-label', T('Raketen-Editor'));
    this.head = h('header', { className: 'ed-head' }); this.body = h('div', { className: 'ed-body' }); this.foot = h('footer', { className: 'ed-foot' });
    rootEl.replaceChildren(this.head, this.body, this.foot);
    // Tasten im Panel gehören dem Panel, nicht dem Spiel
    rootEl.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key !== 'Escape' || e.isComposing) return; e.preventDefault(); if (this.ask) { this.ask = null; this.#renderHead(); this.#refocus(); } else this.close(); });
    for (const t of ['keyup', 'keypress']) rootEl.addEventListener(t, (e) => e.stopPropagation());
    // Daneben fallen gelassene Dateien dürfen die Seite nicht verlassen
    for (const t of ['dragover', 'drop']) rootEl.addEventListener(t, (e) => e.preventDefault());
  }
  /** Nach einem Sprachwechsel: alles neu beschriften, der Entwurf bleibt */
  neuZeichnen() { this.root.setAttribute('aria-label', T('Raketen-Editor')); this.msg = this.promptMsg = null; if (this.draft) this.#render(); }
  get isOpen() { return !this.root.hidden; }

  open(id) {
    if (!this.isOpen) { this.#back = document.activeElement; this.root.hidden = false; this.api.onOpen?.(); }
    const same = this.draft && (id ? this.draft.id === id : this.isNew);
    if (this.dirty && same) this.#render(); // angefangenen Entwurf fortsetzen
    else if (this.dirty) { this.#render(); this.#guard(() => this.#load(id)); } else if (!id && !this.geholt && this.api.entwurf?.()?.rakete) { const e = this.api.entwurf(); this.#use(normalizeRocket(e.rakete), e.neu !== false, true); this.#say(T('Dein angefangener Entwurf ist wieder da. Zum Behalten speichern.')); } else this.#load(id); this.geholt = true;
    this.root.focus({ preventScroll: true });
  }
  /** Direkt mit einem Schriftzug ('text') oder einer Zeichnung ('punkte') anfangen */
  neu(form) {
    if (!this.isOpen) { this.#back = document.activeElement; this.root.hidden = false; this.api.onOpen?.(); } this.geholt = true; this.#render0();
    this.#guard(() => {
      this.#use(normalizeRocket({ id: newId(), key: this.#freeKey(), custom: true, height: 140, name: T(form === 'text' ? 'Mein Text' : 'Mein Bild'), stages: [{ shape: 'kugel', count: 500, size: 90, life: 3.6, gravity: 0.1, trail: 0, colors: ['#ffd27a', '#ff6a4a'] }] }), true, false);
      const s = this.draft.stages[0]; s.shape = form; this.vorName = form === 'text' ? this.draft.name : null; if (form === 'text') { s.text = T('HALLO'); Object.assign(s, { aufbau: 'teile', folge: 'links', abstand: 0.16, teile: 1 }); this.#applyText(s); } this.build = true; this.#touch(form === 'text'); this.#render();
      const z = this.root.querySelector(form === 'text' ? '[data-f="s0-text"]' : '.ed-draw'); z?.scrollIntoView({ block: 'center' }); if (form === 'text') { z?.focus({ preventScroll: true }); z?.select(); } else this.root.focus({ preventScroll: true });
    });
  }
  #render0() { if (!this.draft) this.#load(); else this.#render(); }
  close() {
    if (!this.isOpen) return;
    clearTimeout(this.#timer); this.#abort?.abort(); this.ask = null; this.root.hidden = true;
    const b = this.#back; this.#back = null; if (b?.isConnected && b !== document.body) b.focus({ preventScroll: true }); else if (this.root.contains(document.activeElement)) document.activeElement.blur();
    this.api.onClose?.();
  }

  // ---- Entwurf
  #load(id) {
    const r = id && this.api.getRockets().find((q) => q.id === id);
    if (r) this.#use(normalizeRocket(structuredClone(r)), false, false); else this.#use(normalizeRocket({ id: newId(), key: this.#freeKey(), custom: true }), true, false);
  }
  #use(rocket, isNew, dirty) {
    clearTimeout(this.#timer); this.#abort?.abort(); if (!dirty) { clearTimeout(this.merken); if (this.geholt) this.api.entwurf?.(null); } this.draft = rocket; this.isNew = isNew; this.dirty = dirty; this.build = !isNew; this.ask = this.msg = this.promptMsg = null;
    this.#fillText(); this.#render(); this.root.scrollTop = 0;
  }
  /** Text-Stufen ohne Punkte (z. B. aus der Prompt-Antwort) nachrüsten */
  #fillText() { for (const s of this.draft.stages) if (s.shape === 'text' && !s.points) this.#applyText(s); }
  #freeKey() { const used = new Set(this.api.getRockets().map((r) => r.key)); return KEYS.find((k) => !used.has(k)) || ''; }
  #owner(key) { return key ? this.api.getRockets().find((r) => r.key === key && r.id !== this.draft.id) : null; }
  #guard(fn) { if (!this.dirty) return fn(); this.#confirm(T('Ungespeicherte Änderungen an „{name}“ verwerfen?', { name: T(this.draft.name) }), T('Verwerfen'), fn); }
  #confirm(text, yes, fn) { this.ask = { text, yes, fn }; this.#renderHead(); this.head.querySelector('[data-f="ask-no"]')?.focus(); }
  #say(text, bad = false) { this.msg = text ? { text, bad } : null; this.#renderHead(); }
  #touch(visual = true) {
    clearTimeout(this.merken); this.merken = setTimeout(() => this.dirty && this.api.entwurf?.({ rakete: normalizeRocket(structuredClone(this.draft)), neu: this.isNew }), 300);
    if (!this.dirty) { this.dirty = true; this.#renderFoot(); }
    if (!visual) return;
    clearTimeout(this.#timer); if (this.auto) this.#timer = setTimeout(() => this.isOpen && this.#preview(), AUTO_MS);
  }
  #preview() { clearTimeout(this.#timer); try { this.api.preview(normalizeRocket(structuredClone(this.draft))); } catch (e) { console.error(e); this.#say(T('Die Probe konnte nicht gezündet werden.'), true); } }
  async #save() {
    const r = normalizeRocket({ ...structuredClone(this.draft), name: this.draft.name.trim() || T('Neue Rakete'), custom: true }), draft = this.draft, other = this.#owner(r.key);
    try {
      if (other) await this.api.save(normalizeRocket({ ...structuredClone(other), key: '' }));
      await this.api.save(r);
      // Das Spiel darf ablehnen (z. B. Ponton voll) und meldet das selbst
      if (!this.api.getRockets().some((q) => q.id === r.id)) return this.#say(T('Nicht gespeichert.'), true);
    } catch (e) { console.error(e); return this.#say(T('Speichern hat nicht geklappt.'), true); }
    if (this.draft !== draft) return;
    draft.name = r.name; draft.custom = true; this.isNew = false; this.dirty = false; clearTimeout(this.merken); this.api.entwurf?.(null); this.msg = { text: T('„{name}“ gespeichert.', { name: T(r.name) }) }; this.#render();
  }
  /** Kopiert den Entwurf samt ungespeicherter Änderungen; das Original bleibt auf dem gespeicherten Stand */
  #duplicate() {
    const c = normalizeRocket(structuredClone(this.draft));
    this.#use({ ...c, id: newId(), key: this.#freeKey(), name: T(c.name).slice(0, 22) + ' ' + T('Kopie'), custom: true }, true, true);
  }
  #remove() {
    const { id, name } = this.draft, stored = this.api.getRockets().find((r) => r.id === id), factory = stored && !stored.custom; // mitgelieferte Raketen setzt das Spiel zurück
    this.#confirm(T(!stored ? 'Entwurf „{name}“ löschen?' : factory ? '„{name}“ auf den Werkszustand zurücksetzen? Mitgelieferte Raketen bleiben im Sortiment.' : '„{name}“ endgültig löschen?', { name: T(name) }), T(factory ? 'Zurücksetzen' : 'Löschen'), async () => {
      if (stored) { try { await this.api.remove(id); } catch (e) { console.error(e); return this.#say(T('Löschen hat nicht geklappt.'), true); } }
      const list = this.api.getRockets(), reset = list.some((r) => r.id === id);
      this.dirty = false; this.#load(reset ? id : list[0]?.id); this.#say(reset ? T('„{name}“ zurückgesetzt.', { name: T(this.draft.name) }) : T('„{name}“ gelöscht.', { name: T(name) }));
    });
  }
  #export() {
    const r = normalizeRocket(structuredClone(this.draft)), url = URL.createObjectURL(new Blob([JSON.stringify(r)], { type: 'application/json' }));
    const a = h('a', { href: url, download: (r.name.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '') || T('rakete')) + '.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  async #import(file) {
    let r;
    try {
      if (file.size > 5e6) throw new Error('zu groß');
      const d = JSON.parse(await file.text()); if (!d || !Array.isArray(d.stages) || !d.stages.length) throw new Error('keine Rakete');
      r = normalizeRocket({ ...d, id: newId(), custom: true });
    } catch { return this.#say(T('Diese Datei enthält keine gültige Rakete.'), true); }
    this.#guard(() => { if (this.api.getRockets().some((q) => q.key === r.key)) r.key = this.#freeKey(); this.#use(r, true, true); this.#say(T('„{name}“ importiert. Zum Behalten speichern.', { name: T(r.name) })); });
  }

  // ---- Prompt
  async #ask4effect() {
    const text = this.draft.prompt.trim(); if (!text || this.#abort) return;
    const draft = this.draft, ctl = (this.#abort = new AbortController()); let timedOut = false, rocket, source; this.promptMsg = null; this.#renderPrompt();
    const limit = setTimeout(() => { timedOut = true; ctl.abort(); }, 120000);
    try {
      const body = { prompt: text, sprache: sprache() };
      if (this.build) body.previous = normalizeRocket(structuredClone(draft));
      let res, data = null;
      try { res = await fetch('/api/prompt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal }); data = await res.json(); } catch (e) { if (ctl.signal.aborted && !timedOut) return; }
      if (this.draft !== draft) return;
      if (data?.error) { this.promptMsg = { text: TM(data.error), bad: true }; return; }
      if (res?.ok && data?.rocket) { rocket = data.rocket; source = data.source === 'claude' ? T('Claude hat die Rakete entworfen.') : T('Die lokale Erkennung hat die Rakete entworfen.'); }
      else { rocket = parsePrompt(text, sprache()); source = T('Der Dienst ist nicht erreichbar. Die lokale Erkennung hat die Rakete entworfen.'); }
      const next = normalizeRocket({ ...rocket, id: draft.id, key: draft.key, model: draft.model, custom: true, prompt: text });
      this.draft = next; this.build = true; this.#fillText(); this.promptMsg = { text: source }; this.#touch(); this.#render();
    } catch (e) { console.error(e); this.promptMsg = { text: T('Die Antwort war unbrauchbar. Bitte anders formulieren.'), bad: true };
    } finally { clearTimeout(limit); if (this.#abort === ctl) this.#abort = null; this.#renderPrompt(); }
  }

  // ---- Punkte für Zeichnung, Bild und Text
  #state(s) {
    let u = this.#ui.get(s);
    if (!u) this.#ui.set(s, (u = { open: true, base: s.shape === 'punkte' && s.points ? s.points : [], strokes: [], image: null, detail: 0.5, pen: s.colors[0], undo: [], note: '' }));
    return u;
  }
  #setPoints(s, pts) { if (pts.length) { s.points = pts; s.count = clamp(pts.length, 20, MAX_POINTS); } else delete s.points; }
  #applyDrawing(s) {
    const u = this.#state(s); if (u.image) u.base = imagePoints(u.image, { max: 600, detail: u.detail });
    const d = strokesToPoints(u.strokes, u.base.length ? 250 : 600), b = u.base.slice(0, d.length ? MAX_POINTS - d.length : MAX_POINTS);
    this.#setPoints(s, d.length && b.length ? spreadOrder([...b, ...d]) : d.length ? d : b);
    u.note = u.image && !u.base.length ? T('In diesem Bild wurden keine Konturen gefunden. Mehr Detail oder ein kontrastreicheres Bild hilft.') : '';
  }
  // Ohne eigene Farbe, damit beide Stufenfarben wirken
  #applyText(s) { this.#setPoints(s, textPoints(s.text || '', '#ffffff', TEXT_POINTS).map((p) => [p[0], p[1]])); const c = s.points ? textSchnitte(s.text || '', s.points) : []; if (c.length) s.schnitte = c; else delete s.schnitte; }
  #snapshot(u) { u.undo.push({ base: u.base, strokes: u.strokes.slice(), image: u.image, detail: u.detail }); if (u.undo.length > 60) u.undo.shift(); }

  // ---- Darstellung
  #render() { const top = this.root.scrollTop; this.#keepFocus(() => { this.#renderHead(); this.#renderBody(); this.#renderFoot(); }); this.root.scrollTop = top; }
  #keepFocus(fn) { const a = document.activeElement, f = this.root.contains(a) ? a.dataset.f || '' : null; fn(); if (f !== null && !this.root.contains(document.activeElement)) this.#refocus(f); }
  #refocus(f) { const el = f && [...this.root.querySelectorAll('[data-f]')].find((q) => q.dataset.f === f && !q.disabled); (el || this.root).focus({ preventScroll: true }); }

  #renderHead() {
    const d = this.draft, list = this.api.getRockets().map((r) => [r.id, r.key ? `${T(r.name)} (${r.key})` : T(r.name)]); if (this.isNew) list.unshift([d.id, T('{name} (nicht gespeichert)', { name: T(d.name || 'Neue Rakete') })]);
    const ask = this.ask;
    this.#keepFocus(() => this.head.replaceChildren(...[
      h('div', { className: 'ed-row' }, h('h2', {}, T('Raketen-Editor')), button('close', T('Schließen'), () => this.close(), { className: 'ed-quiet' })),
      field(T('Rakete'), select('rocket', d.id, list, (id) => { if (id === d.id) return; this.#guard(() => this.#load(id)); })),
      h('div', { className: 'ed-row ed-actions' }, button('new', T('Neue Rakete'), () => this.#guard(() => this.#load())), button('dup', T('Duplizieren'), () => this.#duplicate()), button('del', T('Löschen'), () => this.#remove(), { className: 'ed-danger' })),
      ask && h('div', { className: 'ed-ask', role: 'alertdialog', 'aria-label': T('Rückfrage') }, h('p', {}, ask.text), h('div', { className: 'ed-row ed-actions' },
        button('ask-yes', ask.yes, () => { this.ask = null; this.#renderHead(); ask.fn(); }, { className: 'ed-danger' }), button('ask-no', T('Abbrechen'), () => { this.ask = null; this.#renderHead(); }))),
      h('p', { className: 'ed-msg' + (this.msg?.bad ? ' ed-bad' : ''), role: 'status', hidden: !this.msg }, this.msg?.text || ''),
    ].filter(Boolean)));
  }

  #renderFoot() {
    this.#keepFocus(() => this.foot.replaceChildren(
      check('auto', T('Bei Änderungen automatisch zünden'), this.auto, (v) => { this.auto = v; if (!v) clearTimeout(this.#timer); }),
      h('div', { className: 'ed-row ed-actions' }, button('fire', T('Probe zünden'), () => this.#preview()), button('save', this.dirty || this.isNew ? T('Speichern') : T('Gespeichert'), () => this.#save(), { className: 'ed-main', disabled: !(this.dirty || this.isNew) })),
    ));
  }

  #renderBody() {
    const d = this.draft; this.promptBox = h('section', { className: 'ed-sec' }); this.stageBox = h('section', { className: 'ed-sec' });
    const name = h('input', { type: 'text', maxlength: 28, value: T(d.name), 'data-f': 'name', autocomplete: 'off', oninput: () => { d.name = name.value; this.#touch(false); } , onchange: () => this.#renderHead() });
    const hint = h('p', { className: 'ed-hint' }), showHint = () => { const o = this.#owner(d.key); hint.hidden = !o; hint.textContent = o ? T('Beim Speichern verliert „{name}“ diese Taste.', { name: T(o.name) }) : ''; };
    const keys = [['', T('Keine')], ...KEYS.map((k) => { const o = this.#owner(k); return [k, o ? T('{k} – belegt: {name}', { k, name: T(o.name) }) : k]; })]; showHint();
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { if (file.files[0]) this.#import(file.files[0]); file.value = ''; } });
    this.body.replaceChildren(
      this.promptBox,
      h('section', { className: 'ed-sec' }, h('h3', {}, T('Rakete')),
        h('div', { className: 'ed-two' }, field(T('Name'), name), field(T('Taste'), select('key', d.key, keys, (v) => { d.key = v; showHint(); this.#touch(false); }))), hint,
        h('fieldset', { className: 'ed-models' }, h('legend', { className: 'ed-label' }, T('Modell')), labels(MODELS).map(([k, l]) => h('label', { className: 'ed-model' },
          h('input', { type: 'radio', name: 'ed-model', value: k, checked: d.model === k, 'data-f': 'model-' + k, onchange: () => { d.model = k; this.#touch(); } }), h('img', { src: pfad(`/thumbs/${k}.png`), alt: '', loading: 'lazy' }), h('span', {}, l)))),
        h('div', { className: 'ed-two' }, color('color', T('Raketenfarbe'), d.color, (v) => { d.color = v; this.#touch(); }), color('tail', T('Farbe des Aufstiegs'), d.tail, (v) => { d.tail = v; this.#touch(); })),
        slider('height', T('Höhe'), d.height, [70, 190, 1], METER, (v) => { d.height = v; this.#touch(); }),
        slider('tempo', T('Fluggeschwindigkeit'), d.tempo || 1, [0.5, 2.5, 0.05], PCT, (v) => { d.tempo = v; this.#touch(false); }),
        check('whistle', T('Pfeift beim Aufstieg'), d.whistle, (v) => { d.whistle = v; this.#touch(); })),
      this.stageBox,
      h('section', { className: 'ed-sec' }, h('h3', {}, T('Datei')), h('div', { className: 'ed-row ed-actions' }, button('export', T('Exportieren'), () => this.#export()), button('import', T('Importieren'), () => file.click()), file)),
    );
    this.#renderPrompt(); this.#renderStages();
  }

  #renderPrompt() {
    if (!this.promptBox) return;
    const d = this.draft, busy = !!this.#abort, m = this.promptMsg;
    const go = button('prompt-go', busy ? T('Abbrechen') : T('Effekt bauen'), () => (busy ? this.#abort?.abort() : this.#ask4effect()), { disabled: !busy && !d.prompt.trim() });
    const ta = h('textarea', { rows: 3, maxlength: 600, 'data-f': 'prompt', value: d.prompt, readonly: busy, placeholder: T('Eine blaue Kugel baut sich langsam auf, danach formen sich die Sterne zu einem roten Herz'),
      oninput: () => { d.prompt = ta.value; go.disabled = !ta.value.trim(); this.#touch(false); }, onkeydown: (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); this.#ask4effect(); } } });
    this.#keepFocus(() => { this.promptBox.setAttribute('aria-busy', busy); this.promptBox.replaceChildren(field(T('Beschreibe den Effekt'), ta), check('build', T('Auf dieser Rakete aufbauen'), this.build, (v) => { this.build = v; }), h('div', { className: 'ed-row ed-actions' }, go),
      h('p', { className: 'ed-msg' + (m?.bad ? ' ed-bad' : ''), role: 'status', hidden: !busy && !m }, busy ? T('Der Effekt wird entworfen …') : m?.text || '')); });
  }

  #renderStages() {
    const S = this.draft.stages, full = S.length >= MAX_STAGES;
    this.#keepFocus(() => this.stageBox.replaceChildren(h('h3', {}, T('Zündstufen')), ...S.map((s, i) => this.#card(s, i)),
      button('stage-add', full ? T('Höchstens {n} Stufen', { n: MAX_STAGES }) : T('Stufe hinzufügen'), () => { S.push(normalizeStage({ shape: 'ring', colors: S.at(-1).colors }, 1)); this.#restage(); }, { disabled: full })));
  }
  #restage() { this.#touch(); this.#renderStages(); }

  #card(s, i) {
    const S = this.draft.stages, u = this.#state(s), id = (k) => `s${i}-${k}`, set = (k) => (v) => { s[k] = v; this.#touch(); sum(); };
    const summary = h('span', { className: 'ed-sum' }), sum = () => { summary.textContent = `${T(SHAPES[s.shape].label)}, ${i ? T('nach {s}', { s: SEC(s.delay) }) : T('sofort')}`; }; sum();
    const move = (to) => { S.splice(i, 1); S.splice(to, 0, s); this.#restage(); this.#refocus(`s${to}-${to > i ? 'down' : 'up'}`); if (document.activeElement === this.root) this.#refocus(`s${to}-toggle`); };
    const head = h('div', { className: 'ed-cardhead' },
      button(id('toggle'), [h('strong', {}, T('Stufe {n}', { n: i + 1 })), summary], () => { u.open = !u.open; this.#renderStages(); }, { className: 'ed-toggle', 'aria-expanded': String(u.open) }),
      button(id('up'), '↑', () => move(i - 1), { disabled: !i, 'aria-label': T('Stufe {n} nach oben', { n: i + 1 }), title: T('Nach oben') }), button(id('down'), '↓', () => move(i + 1), { disabled: i === S.length - 1, 'aria-label': T('Stufe {n} nach unten', { n: i + 1 }), title: T('Nach unten') }),
      button(id('del'), T('Löschen'), () => { S.splice(i, 1); this.#restage(); }, { className: 'ed-danger', disabled: S.length < 2, 'aria-label': T('Stufe {n} löschen', { n: i + 1 }) }));
    if (!u.open) return h('article', { className: 'ed-card' }, head);
    const shape = (v) => { s.shape = v; if (v === 'punkte') this.#applyDrawing(s); else if (v === 'text') this.#applyText(s); else delete s.points; this.#restage(); };
    // Farbwechsel muss auch die Vorschau farbloser Punkte erreichen
    const col = (k) => (v) => { s.colors[k] = v; this.#touch(); u.paint?.(); };
    // In der ersten Stufe gibt es weder Verzögerung noch Vorgänger
    return h('article', { className: 'ed-card' }, head, h('div', { className: 'ed-cardbody' },
      i > 0 && slider(id('delay'), T('Zündet nach'), s.delay, [0.1, 4, 0.1], SEC, set('delay')),
      i > 0 && field(T('Ausgangspunkt'), select(id('origin'), s.origin, labels(ORIGINS), set('origin'))),
      field(T('Form'), select(id('shape'), s.shape, labels(SHAPES), shape)),
      s.shape === 'punkte' && this.#drawing(s, i), s.shape === 'text' && this.#text(s, i), TEILBAR.has(s.shape) && s.origin !== 'sterne' && s.origin !== 'verwandeln' && this.#aufbau(s, id, set), TEILBAR.has(s.shape) && slider(id('streuung'), T('Unregelmäßigkeit'), s.streuung || 0, [0, 1, 0.01], PCT, set('streuung')),
      h('div', { className: 'ed-two' }, color(id('c0'), T('Farbe 1'), s.colors[0], col(0)), color(id('c1'), T('Farbe 2'), s.colors[1], col(1))),
      slider(id('count'), T('Sterne'), s.count, [20, 700, 1], STK, set('count')),
      slider(id('size'), T('Ausdehnung'), s.size, [10, 130, 1], METER, set('size')),
      slider(id('life'), T('Leuchtdauer'), s.life, [0.4, 7, 0.1], SEC, set('life')),
      slider(id('trail'), T('Schweif'), s.trail, [0, 1, 0.01], PCT, set('trail')),
      slider(id('gravity'), T('Schwerkraft'), s.gravity, [0, 1.5, 0.01], PCT, set('gravity')),
      h('div', { className: 'ed-two' }, field(T('Effekt'), select(id('effect'), s.effect, labels(EFFECTS), set('effect'))), field(T('Bewegung'), select(id('motion'), s.motion, labels(MOTIONS), set('motion')))),
      field(T('Klang'), select(id('sound'), s.sound, labels(SOUNDS), set('sound')))));
  }
  /** Eine Explosion, Buchstabe für Buchstabe oder mehrere Raketen */
  #aufbau(s, id, set) {
    const wie = s.aufbau || 'zusammen', art = field(T('So entsteht das Bild'), select(id('aufbau'), wie, labels(AUFBAU), (v) => { s.aufbau = v; s.folge ??= 'links'; s.abstand ??= 0.16; s.teile ??= 1; this.#restage(); })); if (wie === 'zusammen') return art;
    const zeige = h('p', { className: 'ed-hint' }), zahl = () => { zeige.textContent = s.shape !== 'text' && s.shape !== 'punkte' || s.points?.length ? T('{n} Ladungen', { n: gruppen(s).length }) : ''; }; zahl(); this.#state(s).zahl = zahl;
    return h('div', { className: 'ed-draw' }, art, field(T('Reihenfolge'), select(id('folge'), s.folge, labels(FOLGE), set('folge'))), slider(id('abstand'), T('Abstand der Explosionen'), s.abstand, [0, 0.8, 0.01], SEC2, set('abstand')),
      s.shape !== 'text' && slider(id('teile'), T('Anzahl der Ladungen'), s.teile, [1, 12, 1], (v) => (v < 2 ? T('automatisch') : de(v)), (v) => { set('teile')(v); zahl(); }), field(T('Farben'), select(id('bunt'), s.bunt ? 'ja' : 'nein', [['nein', T('Alle gleich')], ['ja', T('Abwechselnd')]], (v) => set('bunt')(v === 'ja'))), zeige);
  }
  /** Regler „Sterne“ nachziehen, ohne die Karte neu aufzubauen */
  #syncCount(s, i) { this.#state(s).zahl?.(); const el = this.stageBox.querySelector(`[data-f="s${i}-count"]`); if (!el) return; el.value = s.count; const t = STK(s.count); el.setAttribute('aria-valuetext', t); el.closest('label').querySelector('output').textContent = t; }

  #text(s, i) {
    const u = this.#state(s), cv = this.#canvas(s, T('Vorschau des Textes')), hint = h('p', { className: 'ed-hint' }, T('Ohne Text zündet diese Stufe als Kugel.')), show = () => { hint.hidden = !!s.points; u.paint(); };
    const el = h('input', { type: 'text', maxlength: 14, value: s.text || '', 'data-f': `s${i}-text`, autocomplete: 'off', oninput: () => { s.text = el.value; if (this.draft.name === this.vorName) { this.draft.name = this.vorName = s.text.trim() || T('Mein Text'); this.#renderHead(); const n = this.root.querySelector('[data-f=name]'); if (n) n.value = this.vorName; } this.#applyText(s); this.#syncCount(s, i); show(); this.#touch(); } });
    show(); return h('div', { className: 'ed-draw' }, field(T('Text (bis 14 Zeichen)'), el), hint, cv);
  }

  #canvas(s, label) {
    const u = this.#state(s), W = 640, cv = h('canvas', { width: W, height: W, className: 'ed-canvas', role: 'img', 'aria-label': label }), g = cv.getContext('2d');
    if (s.shape === 'text') cv.height = W / 2;
    const H = cv.height, X = (x) => W / 2 + x * W / 2 * VIEW, Y = (y) => H / 2 - y * W / 2 * VIEW, srgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
    u.paint = () => {
      g.fillStyle = '#05070c'; g.fillRect(0, 0, W, H);
      for (const p of s.points || []) { g.fillStyle = p.length > 4 ? `rgb(${srgb(p[2])},${srgb(p[3])},${srgb(p[4])})` : s.colors[0]; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 3.2, 0, 7); g.fill(); }
      const l = u.live; if (l) { g.strokeStyle = g.fillStyle = l.color; g.lineWidth = 5; g.lineCap = g.lineJoin = 'round'; g.beginPath(); l.pts.forEach((p, k) => (k ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); if (l.pts.length < 2) g.lineTo(X(l.pts[0][0]), Y(l.pts[0][1])); g.stroke(); }
    };
    return cv;
  }

  #drawing(s, i) {
    const u = this.#state(s), id = (k) => `s${i}-${k}`, cv = this.#canvas(s, T('Zeichenfläche, zeigt auch die erkannten Punkte')), info = h('p', { className: 'ed-hint', role: 'status' }); cv.classList.add('ed-pen');
    const undo = button(id('undo'), T('Rückgängig'), () => { const b = u.undo.pop(); if (b) { Object.assign(u, b); update(true); } }), clear = button(id('clear'), T('Leeren'), () => { this.#snapshot(u); u.base = []; u.strokes = []; u.image = null; update(true); });
    const detail = slider(id('detail'), T('Detail der Bilderkennung'), u.detail, [0, 1, 0.01], PCT, (v) => { u.detail = v; clearTimeout(u.wait); u.wait = setTimeout(() => u.image && update(), 90); });
    const show = () => { u.paint(); undo.disabled = !u.undo.length; clear.disabled = !s.points && !u.image; detail.hidden = !u.image; info.textContent = u.note || (s.points ? T('{n} Punkte', { n: de(s.points.length) }) : T('Zeichne mit Maus, Finger oder Stift, oder lade ein Bild. Leer zündet diese Stufe als Kugel.')); };
    const update = (sync = false) => {
      if (s.shape !== 'punkte' || !this.draft.stages.includes(s)) return;
      this.#applyDrawing(s); this.#syncCount(s, this.draft.stages.indexOf(s)); if (sync) { const r = detail.querySelector('input'); r.value = u.detail; detail.querySelector('output').textContent = PCT(u.detail); } show(); this.#touch();
    };
    // Zeichnen
    const pos = (e) => { const b = cv.getBoundingClientRect(), f = (v) => clamp(v / VIEW, -1, 1); return [f((e.clientX - b.left) / b.width * 2 - 1), f(1 - (e.clientY - b.top) / b.height * 2)]; };
    let pid = null;
    cv.addEventListener('pointerdown', (e) => { if (pid !== null || e.button) return; e.preventDefault(); this.root.focus({ preventScroll: true }); pid = e.pointerId; cv.setPointerCapture(pid); u.live = { color: u.pen, pts: [pos(e)] }; u.paint(); });
    cv.addEventListener('pointermove', (e) => { if (e.pointerId !== pid) return; const P = u.live.pts, ev = e.getCoalescedEvents?.() || []; for (const q of ev.length ? ev : [e]) { const p = pos(q), l = P.at(-1); if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.006) P.push(p); } u.paint(); });
    const end = (e) => { if (e.pointerId !== pid) return; pid = null; this.#snapshot(u); u.strokes.push(u.live); u.live = null; update(); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(t, end);
    // Bild
    const load = async (file) => {
      if (!file) return; const fail = (t) => { u.note = t; show(); u.note = ''; };
      if (!file.type.startsWith('image/')) return fail(T('Das ist keine Bilddatei.')); if (file.size > 4e7) return fail(T('Das Bild ist größer als 40 MB.'));
      info.textContent = T('Bild wird gelesen …'); let im; try { im = await fileToImageData(file); } catch { return fail(T('Dieses Bild lässt sich nicht lesen. PNG, JPG, WebP und SVG gehen.')); }
      this.#snapshot(u); u.image = im; u.strokes = []; update();
    };
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { load(file.files[0]); file.value = ''; } });
    const box = h('div', { className: 'ed-draw', ondragover: (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; box.classList.add('ed-over'); }, ondragleave: (e) => { if (!box.contains(e.relatedTarget)) box.classList.remove('ed-over'); }, ondrop: (e) => { e.preventDefault(); box.classList.remove('ed-over'); load(e.dataTransfer.files[0]); } },
      cv, info, h('div', { className: 'ed-two ed-tools' }, color(id('pen'), T('Stiftfarbe'), u.pen, (v) => { u.pen = v; }), h('div', { className: 'ed-row ed-actions ed-end' }, undo, clear)),
      button(id('image'), T('Bild wählen oder hierher ziehen'), () => file.click()), file, detail);
    show(); return box;
  }
}
