(() => {
  const $ = id => document.getElementById(id), Q = window.QURAN, E = window.Engine;
  const st = { sura: 1, words: [], pos: 0, status: [], mode: "hidden", rec: null, on: false, base: 0, log: [], startedAt: null };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  // ---- setup
  for (const s of Object.keys(Q.s)) $("sura").add(new Option(s + ". " + Q.names[s], s));
  function load() {
    st.sura = +$("sura").value; const ays = Q.s[st.sura]; st.words = [];
    ays.forEach((ay, a) => ay.forEach((w, i) => st.words.push({ d: w, a: a + 1, last: i === ay.length - 1, key: E.skeleton(E.normalize(w)) })));
    st.status = new Array(st.words.length).fill(null);
    const a0 = Math.min(Math.max(+$("ayah").value || 1, 1), ays.length); $("ayah").value = a0; $("ayah").max = ays.length;
    st.pos = st.words.findIndex(w => w.a === a0); st.log = []; render();
  }
  // ---- render (display text comes only from the frozen reference; the page never edits it)
  function render() {
    const m = $("text"); m.textContent = "";
    if (st.sura !== 1 && st.sura !== 9) { const h = document.createElement("div"); h.className = "surah"; h.textContent = Q.names[st.sura]; m.append(h); }
    st.words.forEach((w, i) => {
      const s = document.createElement("span"); s.className = "w"; s.id = "w" + i; s.textContent = w.d;
      const k = st.status[i]; s.className += k ? " " + k : (st.mode === "hidden" ? " hide" : " unread");
      if (i === st.pos) s.className += " cur"; m.append(s);
      if (w.last) { const n = document.createElement("span"); n.className = "n"; n.textContent = "﴿" + w.a + "﴾"; m.append(n); }
    });
    const c = $("w" + st.pos); if (c) c.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function paintWord(i) { const s = $("w" + i); if (!s) return; const k = st.status[i];
    s.className = "w" + (k ? " " + k : (st.mode === "hidden" ? " hide" : " unread")) + (i === st.pos ? " cur" : ""); }
  // ---- processing a recognition result
  function process(tokens, isFinal, base) {
    const hyp = tokens.map(t => ({ key: E.skeleton(E.normalize(t.text)), conf: t.conf })).filter(h => h.key.length || true);
    if (!hyp.length) return;
    const r = E.align(st.words, base, hyp), tail = isFinal ? 0 : 2, fresh = new Map();
    for (const e of r.events) {
      if (e.kind === "insertion") { if (e.hyp < hyp.length - tail) fresh.set("ins" + e.hyp, { kind: "insertion", heard: tokens[e.hyp].text, at: r.events.find(x => x.ref != null && x.hyp > e.hyp)?.ref ?? r.next }); continue; }
      const pending = e.hyp != null && e.hyp >= hyp.length - tail && e.kind !== "ok";
      if (pending) continue;
      fresh.set(e.ref, { kind: e.kind === "ok" ? "ok" : e.kind === "uncertain" ? "unc" : "err", raw: e.kind });
    }
    for (let i = base; i < r.next; i++) { const f = fresh.get(i); st.status[i] = f ? f.kind : (st.status[i] === "ok" ? "ok" : null); }
    st.sessionLog = [...fresh.entries()].filter(([k, v]) => v.kind !== "ok").map(([k, v]) => ({ k, v }));
    st.sessionEnd = r.next; for (let i = base; i < r.next; i++) paintWord(i);
    st.pos = r.next; render();
    $("live").textContent = tokens.map(t => t.text).slice(-6).join(" ");
  }
  function commitSession() { // merge errors of finished session into the log
    for (const { k, v } of st.sessionLog || []) { if (v.kind === "insertion") st.log.push({ type: "زيادة", heard: v.heard, ref: v.at });
      else st.log.push({ type: { substitution: "استبدال", omission: "نسيان", uncertain: "لم تتضح" }[v.raw], ref: k }); }
    st.sessionLog = []; st.base = st.pos;
  }
  // ---- Web Speech API
  function start() {
    if (!SR) { $("note").textContent = "المتصفح لا يدعم التعرف على الكلام. استخدم Chrome على أندرويد، أو وضع التجربة بالكتابة."; return; }
    const rec = new SR(); rec.lang = "ar-SA"; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    st.base = st.pos; st.rec = rec; st.on = true; st.startedAt = st.startedAt || Date.now();
    rec.onresult = ev => { const toks = []; let fin = true;
      for (let i = 0; i < ev.results.length; i++) { const r = ev.results[i], alt = r[0]; if (!r.isFinal) fin = false;
        alt.transcript.trim().split(/\s+/).filter(Boolean).forEach(t => toks.push({ text: t, conf: r.isFinal ? (alt.confidence || 0.9) : 0.9 })); }
      process(toks, fin, st.base); };
    rec.onerror = e => { $("note").textContent = e.error === "not-allowed" ? "لم يُمنح إذن الميكروفون." : e.error === "no-speech" ? "" : "خطأ في التعرف: " + e.error; if (e.error === "not-allowed" || e.error === "network") stop(); };
    rec.onend = () => { commitSession(); if (st.on) { try { start(); } catch (_) {} } };
    try { rec.start(); } catch (_) { return; }
    $("mic").textContent = "⏸ إيقاف مؤقت"; $("mic").classList.add("on");
    $("note").textContent = "ملاحظة: التعرف الصوتي في Chrome يرسل الصوت إلى خدمة Google عبر الإنترنت.";
  }
  function stop() { st.on = false; try { st.rec && st.rec.stop(); } catch (_) {} $("mic").textContent = "🎙 استئناف"; $("mic").classList.remove("on"); }
  // ---- controls
  $("mic").onclick = () => st.on ? stop() : start();
  $("sura").onchange = $("ayah").onchange = load; $("mode").onchange = () => { st.mode = $("mode").value; render(); };
  $("repeat").onclick = () => { const a = st.words[Math.min(st.pos, st.words.length - 1)].a; st.words.forEach((w, i) => { if (w.a === a) st.status[i] = null; });
    st.pos = st.words.findIndex(w => w.a === a); st.base = st.pos; render(); };
  $("hint").onclick = () => { const w = st.words[st.pos]; if (!w) return; const s = $("w" + st.pos); s.classList.remove("hide"); s.classList.add("unread"); setTimeout(() => paintWord(st.pos), 2500); };
  $("night").onclick = () => document.documentElement.classList.toggle("dark");
  let fs = 30; $("fplus").onclick = () => { fs = Math.min(fs + 3, 60); document.documentElement.style.setProperty("--fs", fs + "px"); };
  $("fminus").onclick = () => { fs = Math.max(fs - 3, 18); document.documentElement.style.setProperty("--fs", fs + "px"); };
  $("typedIn").onkeydown = e => { if (e.key !== "Enter") return; const t = e.target.value.trim().split(/\s+/).filter(Boolean).map(x => ({ text: x, conf: 1 }));
    st.base = st.pos; process(t, true, st.base); commitSession(); e.target.value = ""; };
  $("report").onclick = () => { const L = st.log, cnt = {}; L.forEach(x => cnt[x.type] = (cnt[x.type] || 0) + 1);
    const ok = st.status.filter(s => s === "ok").length, mins = st.startedAt ? Math.round((Date.now() - st.startedAt) / 60000) : 0;
    let h = `<h3>تقرير الجلسة — ${Q.names[st.sura]}</h3><div class="row"><span>كلمات صحيحة</span><b>${ok}</b></div>` +
      Object.entries(cnt).map(([k, v]) => `<div class="row"><span>${k}</span><b>${v}</b></div>`).join("") + `<div class="row"><span>المدة (دقيقة)</span><b>${mins}</b></div><hr>`;
    h += L.length ? L.map(x => { const w = st.words[x.ref]; return `<div class="row"><span>${x.type} — آية ${w ? w.a : ""}</span><span>${x.heard ? "سُمعت: " + x.heard : (w ? w.d : "")}</span></div>`; }).join("") : "<p>لا أخطاء مسجّلة.</p>";
    h += "<p style='font-size:.8rem;opacity:.7'>التعرف الصوتي الآلي قد يخطئ؛ المعلومات للمساعدة ولا تغني عن مقرئ مختص.</p>"; $("dlgBody").innerHTML = h; $("dlg").showModal(); };
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  load();
})();
