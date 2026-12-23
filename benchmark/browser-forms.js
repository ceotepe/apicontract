/**
 * Remplit et enregistre de vrais formulaires (React, MUI) dans des iframes. À n'utiliser que sur une copie de la base.
 *   const f = await import(".../browser-forms.js"); await f.run([{ name, url, steps: async (p) => { await p.fill(); await p.click("Enregistrer"); } }])
 * Rend, par formulaire, les écritures parties (méthode, chemin, champs, statut) et les erreurs affichées.
 */
export const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
export const state = { results: [], bodies: [], done: false };
const visible = (el) => el.getClientRects().length > 0;
const norm = (s) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

async function until(test, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(60)) { const v = test(); if (v) return v; }
  return null;
}

function page(frame) {
  const win = frame.contentWindow;
  const doc = () => win.document;
  const sent = [];
  const send = win.XMLHttpRequest.prototype.send;
  const { open } = win.XMLHttpRequest.prototype;
  win.XMLHttpRequest.prototype.open = function (method, url, ...rest) { this.__req = { method: method.toUpperCase(), url: new URL(url, win.location.href).pathname }; return open.call(this, method, url, ...rest); };
  const { setRequestHeader } = win.XMLHttpRequest.prototype;
  win.XMLHttpRequest.prototype.setRequestHeader = function (name, value) { (this.__headers ??= {})[name] = value; return setRequestHeader.call(this, name, value); };
  win.XMLHttpRequest.prototype.send = function (body) {
    const r = this.__req;
    if (r.method !== "GET" && r.url.startsWith("/api/")) {
      let keys = [];
      try { keys = body instanceof win.FormData ? [...new Set(body.keys())] : Object.keys(JSON.parse(body ?? "{}")); } catch { /* corps non lisible */ }
      const entry = { ...r, keys, status: null };
      state.bodies.push({ entry, headers: this.__headers ?? {}, form: body instanceof win.FormData ? [...body] : null, json: typeof body === "string" ? body : null });
      sent.push(entry);
      this.addEventListener("loadend", () => { entry.status = this.status; if (this.status >= 400) entry.error = String(this.responseText).slice(0, 160); });
    }
    return send.call(this, body);
  };

  /** Partie active : la dernière boîte de dialogue ouverte, sinon la page. */
  const root = () => [...doc().querySelectorAll('[role="dialog"], .MuiDrawer-paper')].filter(visible).at(-1) ?? doc().querySelector("main") ?? doc().body;
  const press = (el) => { for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) el.dispatchEvent(new win.MouseEvent(t, { bubbles: true, cancelable: true, view: win, button: 0 })); };
  const type = (el, value) => {
    const proto = el.tagName === "TEXTAREA" ? win.HTMLTextAreaElement : win.HTMLInputElement;
    el.focus();
    Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, String(value));
    el.dispatchEvent(new win.Event("input", { bubbles: true }));
    el.dispatchEvent(new win.Event("change", { bubbles: true }));
    el.blur();
  };
  const labelOf = (el) => norm(el.closest(".MuiFormControl-root, label")?.querySelector("label, .MuiFormControlLabel-label")?.textContent || el.placeholder || el.name || el.getAttribute("aria-label"));
  const option = async (index = 0) => {
    const list = await until(() => { const o = [...doc().querySelectorAll('[role="listbox"] [role="option"]')].filter((x) => visible(x) && x.getAttribute("aria-disabled") !== "true"); return o.length ? o : null; }, 2500);
    if (!list) return null;
    const real = list.filter((o) => norm(o.textContent) && o.getAttribute("data-value") !== "" && !/^(aucun|none|sélectionner|choisir)/.test(norm(o.textContent)));
    const pick = real[index] ?? real[0] ?? list[0];
    const text = pick.textContent.trim();
    press(pick);
    const closed = () => ![...doc().querySelectorAll('[role="listbox"]')].some(visible);
    if (!(await until(closed, 700))) { doc().activeElement?.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await until(closed, 700); } // choix multiple
    return text;
  };
  let n = Date.now() % 1e7;
  const guess = (el) => {
    const key = `${el.name} ${labelOf(el)}`.toLowerCase();
    n += 1;
    if (el.type === "number" || /inputmode/.test(el.outerHTML.slice(0, 200)) || el.inputMode === "decimal" || el.inputMode === "numeric") return 2;
    if (el.type === "email" || /mail/.test(key)) return `essai${n}@exemple.test`;
    if (/phone|téléphone|whatsapp|numéro de tel/.test(key) || el.type === "tel") return `${el.closest(".MuiTelInput-TextField") ? "" : "+228"}90${String(n).slice(-6)}`;
    if (/url|site|lien|facebook|linkedin|twitter|instagram|tiktok/.test(key)) return "https://exemple.test";
    return `Essai ${n}`;
  };

  const api = {
    doc, win, sent, wait, until, root, press, type,
    text: () => norm(root().innerText),
    /** Remplit chaque champ vide. values : { nom ou libellé: valeur } ; skip : expression des champs à laisser. */
    async fill(values = {}, { skip = /$^/, all = false } = {}) {
      const done = {};
      const want = (el) => Object.entries(values).find(([k]) => el.name === k || labelOf(el).replace(/ \*$/, "") === norm(k))?.[1];
      for (const el of root().querySelectorAll("input, textarea")) {
        if (!el.isConnected || el.disabled || el.readOnly && !el.closest(".MuiAutocomplete-root") || ["hidden", "file", "checkbox", "radio", "search"].includes(el.type) || el.getAttribute("aria-hidden") === "true") continue;
        if (!visible(el)) continue;
        const key = el.name || labelOf(el);
        const value = want(el);
        const phone = /phone|téléphone|whatsapp/i.test(key + labelOf(el)) && el.value.replace(/\D/g, "").length < 8;
        if (value === undefined && (el.value !== "" && !all && !phone || skip.test(key) || /recherch|search/i.test(key))) continue;
        if (el.closest(".MuiAutocomplete-root")) {
          for (let i = 0; i < 4 && !(el.value && done[key]); i++) { // une autre iframe peut prendre le focus et fermer la liste
            win.focus(); el.focus(); press(el);
            if (value !== undefined) { Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value").set.call(el, String(value)); el.dispatchEvent(new win.Event("input", { bubbles: true })); await wait(1200); }
            done[key] = await option();
          }
          el.blur();
        } else if (/[jd]{2}\/mm|mm\/|aaaa|yyyy/i.test(el.placeholder)) { type(el, value ?? (/deliv|born|birth|délivr|naiss|start|début/i.test(key + labelOf(el)) ? "15/06/2020" : "15/06/2027")); done[key] = "date"; } else { type(el, value ?? guess(el)); done[key] = el.value; }
        await wait(40);
      }
      for (const box of [...root().querySelectorAll('[role="combobox"].MuiSelect-select')].filter(visible)) {
        const input = box.parentElement.querySelector("input");
        const value = want(input);
        if (value === undefined && (input.value && !all || skip.test(input.name)) || box.getAttribute("aria-disabled") === "true") continue;
        press(box);
        done[input.name || labelOf(input)] = await option(typeof value === "number" ? value : 0);
      }
      return done;
    },
    async click(text, { exact = true, ms = 5000, where = root } = {}) {
      const list = Array.isArray(text) ? text.map(norm) : [norm(text)];
      const el = await until(() => [...where().querySelectorAll('button, a, [role="menuitem"], [role="tab"]')].filter((b) => visible(b) && !b.disabled).find((b) => { const t = norm(b.textContent) || norm(b.getAttribute("aria-label")); return exact ? list.includes(t) : list.some((l) => t.includes(l)); }), ms);
      if (!el) throw new Error(`bouton introuvable : ${text} ; présents : ${[...where().querySelectorAll("button")].filter(visible).map((b) => norm(b.textContent)).filter(Boolean).slice(0, 25).join(" | ")}`);
      press(el);
      await wait(350);
      return el;
    },
    check(name, on = true) { const el = root().querySelector(`input[name="${name}"]`); if (el && el.checked !== on) el.click(); },
    errors: () => [...root().querySelectorAll(".Mui-error.MuiFormHelperText-root")].map((e) => `${labelOf(e)} : ${norm(e.textContent)}`),
    toasts: () => [...doc().querySelectorAll('.notistack-SnackbarContainer, [class*="notistack"], [class*="Snackbar"]')].map((e) => norm(e.textContent)).filter(Boolean),
    /** Attend une écriture terminée. */
    async saved(count = 1, ms = 8000) { await until(() => sent.filter((s) => s.status !== null).length >= count, ms); await wait(1200); return sent.length >= count; },
  };
  return api;
}

export async function run(jobs, { parallel = 3 } = {}) {
  Object.assign(state, { results: [], done: false });
  const queue = [...jobs];
  await Promise.all(Array.from({ length: parallel }, async () => {
    while (queue.length) {
      const { name, url, steps } = queue.shift();
      const frame = document.createElement("iframe");
      frame.style.cssText = "position:fixed;left:0;top:0;width:1500px;height:1000px;opacity:.01;pointer-events:none";
      const out = { name, url };
      const load = new Promise((r) => { frame.onload = r; });
      frame.src = url;
      document.body.append(frame);
      await load;
      const p = page(frame);
      try {
        await until(() => p.doc().querySelector("main") && !p.doc().querySelector("main .MuiSkeleton-root"), 15000);
        await until(() => p.doc().querySelector("main input:not([type=hidden]), main button"), 15000);
        await wait(2500);
        out.note = await steps(p);
      } catch (e) { out.failed = e.message.slice(0, 500); }
      Object.assign(out, { sent: p.sent, errors: p.errors(), toasts: p.toasts().slice(-2), end: p.win.location.pathname });
      await wait(1700); // le rapport du front part toutes les 1,5 s
      state.results.push(out);
      frame.remove();
    }
  }));
  state.done = true;
  return state.results;
}

/**
 * Rejoue chaque enregistrement réussi, avec à chaque fois un champ mal nommé, comme si le front et l'API ne s'accordaient plus.
 * Une panne compte si la réponse de l'API change par rapport à deux envois normaux. L'API doit tourner avec APICONTRACT_GROUP=x-essai.
 */
export async function misname({ parallel = 6, perForm = 8, skip = /$^/ } = {}) {
  const out = { trials: [], unstable: [], done: false };
  state.faults = out;
  let n = Math.floor(Date.now() / 1000) % 1e6;
  const seen = new Set();
  const forms = state.bodies.filter(({ entry }) => {
    const key = `${entry.method} ${entry.url.replace(/c[a-z0-9]{24}/g, ":id")}`;
    return entry.status === 200 && !skip.test(entry.url) && !seen.has(key) && seen.add(key);
  });
  /** Valeurs d'essai renouvelées : les noms, adresses et numéros doivent rester uniques. */
  const send = async ({ entry, headers, form, json }, rename, tag) => {
    n += 1;
    const id = String(n).padStart(7, "0");
    const fresh = (v) => (typeof v === "string" ? v.replace(/Essai \d+/g, `Essai ${id}`).replace(/essai\d+@/g, `essai${id}@`).replace(/(\+22890|^\+228 ?90|^90)[ \d]{6,9}$/, (_, p) => `${p}${id.slice(-6)}`) : v);
    let body;
    if (form) { body = new FormData(); for (const [k, v] of form) { const top = k.split("[")[0]; body.append(top === rename.from ? rename.to + k.slice(top.length) : k, fresh(v)); } } else {
      body = JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(fresh(json))).map(([k, v]) => [k === rename.from ? rename.to : k, v])));
    }
    const h = Object.fromEntries(Object.entries(headers).filter(([k]) => !/content-type|socket/i.test(k)));
    if (!form) h["Content-Type"] = "application/json";
    const r = await fetch(entry.url, { method: entry.method, headers: { ...h, "x-essai": tag }, body, credentials: "include" });
    const text = await r.text();
    return `${r.status} ${text.replaceAll(id, "N").replaceAll(id.slice(-6), "N").replace(/c[a-z0-9]{24}/g, "ID").replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "D").replace(/"(reference|barcode|username|code|slug\w*|sku|token|password|receipt|num|number|order|amount\w*|balance\w*|quantity|stock\w*|available\w*)":("[^"]*"|-?[\d.]+)/gi, '"$1":R')}`;
  };
  const snake = (k) => k.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
  const queue = forms.map((f, i) => [f, i]);
  await Promise.all(Array.from({ length: parallel }, async () => {
    while (queue.length) {
      const [f, i] = queue.shift();
      const route = `${f.entry.method} ${f.entry.url.replace(/c[a-z0-9]{24}/g, ":id")}`;
      const values = f.form ?? Object.entries(JSON.parse(f.json));
      const fields = [...new Set(values.filter(([, v]) => v !== "" && v !== null && !["null", "undefined", "false"].includes(String(v))).map(([k]) => k.split("[")[0]))].filter((k) => !/^(agencyId|userId|mustBeRefresh|languageCode|userType)$/.test(k));
      const base = [await send(f, {}, `${i}-a`), await send(f, {}, `${i}-b`)];
      if (base[0] !== base[1]) { out.unstable.push(route); continue; }
      const step = Math.max(1, fields.length / perForm);
      for (let j = 0; j < fields.length; j += step) {
        const from = fields[Math.floor(j)];
        // même mot écrit autrement si possible, sinon un nom sans rapport
        for (const [kind, to] of [["proche", snake(from) !== from ? snake(from) : `${from}_value`], ["autre", "champInconnu"]]) {
          const tag = `${i}-${out.trials.length}-${kind}-${from}`;
          const trial = { route, tag, kind, from, to };
          out.trials.push(trial);
          const answer = await send(f, { from, to }, tag);
          trial.changed = answer !== base[0];
          trial.status = answer.slice(0, 3);
        }
      }
    }
  }));
  await wait(3500);
  const { causes } = await (await fetch("/__apicontract/data")).json();
  for (const t of out.trials) {
    const f = causes.flatMap((c) => c.findings).find((x) => x.route.endsWith(` #${t.tag}`) && x.field.startsWith("body"));
    t.level = f ? f.level : null;
    t.named = Boolean(f?.field.split(/[:,] */).includes(t.to));
  }
  out.done = true;
  return out;
}
