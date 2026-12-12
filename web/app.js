(() => {
  "use strict";
  const KEY = "flip7-scorekeeper-v1";
  const MODS = [2, 4, 6, 8, 10];
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- State ----------
  // state = { phase: "setup"|"game", players: [{id,name}], target, rounds: [ {pid: entry} ], current: {pid: entry} }
  // entry = { nums: [int], x2: bool, mods: [int], bust: bool } or { manual: int }
  let state = load();

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.players)) return s;
    } catch (e) { /* ignore */ }
    return { phase: "setup", players: [], target: 200, rounds: [], current: {} };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }

  // ---------- Scoring ----------
  function breakdown(e) {
    if (!e) return null;
    if (typeof e.manual === "number") return { total: e.manual, manual: true };
    if (e.bust) return { total: 0, bust: true };
    const numSum = e.nums.reduce((a, b) => a + b, 0);
    const doubled = e.x2 ? numSum * 2 : numSum;
    const modSum = e.mods.reduce((a, b) => a + b, 0);
    const flip7 = e.nums.length === 7;
    const bonus = flip7 ? 15 : 0;
    return { numSum, doubled, modSum, flip7, bonus, total: doubled + modSum + bonus };
  }
  const score = (e) => (e ? breakdown(e).total : 0);

  function totals() {
    const t = {};
    state.players.forEach((p) => (t[p.id] = 0));
    state.rounds.forEach((r) => state.players.forEach((p) => (t[p.id] += score(r[p.id]))));
    return t;
  }

  // Game ends when, after a completed round, someone is at/over target and one player has the top total.
  function outcome() {
    if (!state.rounds.length) return null;
    const t = totals();
    const vals = state.players.map((p) => t[p.id]);
    const top = Math.max(...vals);
    if (top < state.target) return null;
    const leaders = state.players.filter((p) => t[p.id] === top);
    return leaders.length === 1 ? { winner: leaders[0], top } : { tie: leaders, top };
  }

  function describe(e) {
    const b = breakdown(e);
    if (b.manual) return "Typed score";
    if (b.bust) return "Bust";
    const parts = [];
    parts.push(e.nums.length ? [...e.nums].sort((a, b) => a - b).join(" · ") : "No numbers");
    if (e.x2) parts.push("×2");
    if (e.mods.length) parts.push([...e.mods].sort((a, b) => a - b).map((m) => "+" + m).join(" "));
    return parts.join("  ");
  }

  // ---------- Setup ----------
  let draftNames = [];
  function renderSetup() {
    if (!draftNames.length) draftNames = state.players.length ? state.players.map((p) => p.name) : ["", ""];
    const wrap = $("playerInputs");
    wrap.innerHTML = draftNames.map((n, i) => `
      <div class="player-row">
        <input type="text" data-i="${i}" value="${esc(n)}" placeholder="Player ${i + 1}" maxlength="24" autocomplete="off">
        <button class="btn small" data-rm="${i}" aria-label="Remove player" ${draftNames.length <= 1 ? "disabled" : ""}>✕</button>
      </div>`).join("");
    $("target").value = state.target || 200;
  }
  $("playerInputs").addEventListener("input", (ev) => {
    if (ev.target.dataset.i != null) draftNames[+ev.target.dataset.i] = ev.target.value;
  });
  $("playerInputs").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.dataset.i != null) {
      ev.preventDefault();
      const i = +ev.target.dataset.i;
      if (i === draftNames.length - 1) { draftNames.push(""); renderSetup(); }
      const next = $("playerInputs").querySelector(`input[data-i="${i + 1}"]`);
      if (next) next.focus();
    }
  });
  $("playerInputs").addEventListener("click", (ev) => {
    const rm = ev.target.closest("[data-rm]");
    if (rm) { draftNames.splice(+rm.dataset.rm, 1); renderSetup(); }
  });
  $("addPlayer").onclick = () => {
    draftNames.push(""); renderSetup();
    const ins = $("playerInputs").querySelectorAll("input");
    ins[ins.length - 1].focus();
  };
  $("startGame").onclick = () => {
    const names = draftNames.map((n, i) => n.trim() || `Player ${i + 1}`);
    const target = Math.max(1, parseInt($("target").value, 10) || 200);
    state = {
      phase: "game", target, rounds: [], current: {},
      players: names.map((name, i) => ({ id: "p" + i + "_" + Date.now().toString(36), name })),
    };
    draftNames = [];
    save(); render();
  };

  // ---------- Game ----------
  function render() {
    const inGame = state.phase === "game";
    $("setup").classList.toggle("hidden", inGame);
    $("game").classList.toggle("hidden", !inGame);
    if (!inGame) { renderSetup(); return; }

    const t = totals();
    const res = outcome();
    const over = !!(res && res.winner);
    const top = Math.max(...state.players.map((p) => t[p.id]));

    // Banner
    const banner = $("banner");
    if (res && res.winner) {
      banner.innerHTML = `<div class="banner win"><strong>🏆 ${esc(res.winner.name)} wins with ${res.top}!</strong>Start a rematch with the same players, or undo the last round to fix a mistake.</div>`;
    } else if (res && res.tie) {
      banner.innerHTML = `<div class="banner tie"><strong>Tie at ${res.top}</strong>${res.tie.map((p) => esc(p.name)).join(" and ")} are tied for the lead. Play another round to break it.</div>`;
    } else banner.innerHTML = "";

    // Board (sorted by total, stable on seat order)
    $("targetLabel").textContent = `Playing to ${state.target}`;
    const sorted = state.players.map((p, i) => ({ p, i })).sort((a, b) => t[b.p.id] - t[a.p.id] || a.i - b.i);
    $("board").innerHTML = sorted.map(({ p }) => {
      const tot = t[p.id];
      const pct = Math.min(100, (tot / state.target) * 100);
      const isWin = over && res.winner.id === p.id;
      const isLead = !over && state.rounds.length && tot === top && tot > 0;
      const need = Math.max(0, state.target - tot);
      return `<div class="pl ${isWin ? "winner" : isLead ? "leader" : ""}">
        <div class="pl-top">
          <span class="pl-name">${esc(p.name)}</span>
          ${isWin ? '<span class="crown">WINNER</span>' : isLead ? '<span class="crown">LEADER</span>' : ""}
          <span class="pl-total">${tot}</span>
        </div>
        <div class="pl-need">${need > 0 ? need + " to go" : "Reached " + state.target}</div>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>`;
    }).join("");

    // Current round
    $("roundPanel").classList.toggle("hidden", over);
    const rn = state.rounds.length + 1;
    $("roundTitle").textContent = `Round ${rn}`;
    const done = state.players.filter((p) => state.current[p.id]).length;
    const live = view() === "all";
    document.querySelectorAll(".seg [data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === view()));
    if (live) {
      $("roundHint").textContent = "Tap cards as they're flipped. Tap again to remove one.";
      $("entryList").innerHTML = `<div class="live-grid">${state.players.map((p) => liveCard(p, t[p.id])).join("")}</div>`;
      $("finishRound").disabled = false;
      $("finishRound").textContent = `Finish round ${rn}`;
    } else {
      $("roundHint").textContent = `${done} of ${state.players.length} scored`;
    }
    if (!live) $("entryList").innerHTML = '<div class="entry-list">' + state.players.map((p) => {
      const e = state.current[p.id];
      if (!e) return `<button class="entry todo" data-pid="${p.id}"><span class="nm">${esc(p.name)}</span><span class="pts">Tap to score</span></button>`;
      const b = breakdown(e);
      const tags = (b.flip7 ? '<span class="tag f7">FLIP 7</span>' : "") + (b.bust ? '<span class="tag bust">BUST</span>' : "");
      return `<button class="entry ${b.bust ? "bust" : ""}" data-pid="${p.id}">
        <span class="nm">${esc(p.name)}${tags}<div class="desc">${esc(describe(e))}</div></span>
        <span class="pts">${b.total}</span></button>`;
    }).join("") + "</div>";
    if (!live) {
      $("finishRound").disabled = done !== state.players.length;
      $("finishRound").textContent = done === state.players.length ? `Finish round ${rn}` : `Score everyone to finish`;
    }

    // History
    $("histPanel").classList.toggle("hidden", !state.rounds.length);
    $("undoRound").disabled = !state.rounds.length;
    const head = `<thead><tr><th>Round</th>${state.players.map((p) => `<th>${esc(p.name)}</th>`).join("")}</tr></thead>`;
    const body = state.rounds.map((r, ri) => `<tr><td>${ri + 1}</td>${state.players.map((p) => {
      const s = score(r[p.id]);
      const b = r[p.id] ? breakdown(r[p.id]) : null;
      return `<td class="${s === 0 ? "zero" : ""}"><button data-r="${ri}" data-pid="${p.id}" title="${esc(r[p.id] ? describe(r[p.id]) : "")}">${s}${b && b.flip7 ? "★" : ""}</button></td>`;
    }).join("")}</tr>`).join("");
    const foot = `<tfoot><tr><td>Total</td>${state.players.map((p) => `<td>${t[p.id]}</td>`).join("")}</tr></tfoot>`;
    $("hist").innerHTML = head + "<tbody>" + body + "</tbody>" + foot;
  }

  function liveCard(p, total) {
    const e = state.current[p.id];
    const ee = e || blank();
    const b = e ? breakdown(e) : null;
    const manual = !!(b && b.manual);
    const sc = b ? b.total : 0;
    const full = ee.nums.length >= 7;
    let status = "Nothing yet", cls = "";
    if (b && b.manual) status = "Typed score";
    else if (b && b.bust) { status = "BUST"; cls = "bad"; }
    else if (b && b.flip7) { status = "FLIP 7! +15"; cls = "good"; }
    else if (e && (ee.nums.length || ee.mods.length || ee.x2)) status = `${ee.nums.length} number card${ee.nums.length === 1 ? "" : "s"}`;
    const nums = Array.from({ length: 13 }, (_, n) => {
      const on = !manual && ee.nums.includes(n);
      return `<button class="chip ${on ? "on" : ""}" data-op="n" data-v="${n}" aria-pressed="${on}" ${!on && full && !manual ? "disabled" : ""}>${n}</button>`;
    }).join("");
    const mods = `<button class="chip mod ${!manual && ee.x2 ? "on" : ""}" data-op="x2" aria-pressed="${!manual && ee.x2}">×2</button>` +
      MODS.map((m) => {
        const on = !manual && ee.mods.includes(m);
        return `<button class="chip mod ${on ? "on" : ""}" data-op="m" data-v="${m}" aria-pressed="${on}">+${m}</button>`;
      }).join("");
    const bust = !!(b && b.bust);
    return `<div class="lp ${bust ? "bust" : b && b.flip7 ? "f7" : ""}" data-live="${p.id}">
      <div class="lp-head">
        <div class="lp-who"><div class="lp-name">${esc(p.name)}</div><div class="lp-status ${cls}">${status}</div></div>
        <div class="lp-score"><b>${sc}</b><span>${total} → ${total + sc}</span></div>
      </div>
      <div class="chips">${nums}</div>
      <div class="chips mods">${mods}</div>
      <div class="lp-foot">
        <button class="lp-btn bust ${bust ? "on" : ""}" data-op="bust" aria-pressed="${bust}">${bust ? "💥 Busted" : "Bust"}</button>
        <button class="lp-btn" data-op="clear" ${e ? "" : "disabled"}>Clear</button>
        <button class="lp-btn" data-op="edit">Type score</button>
      </div>
    </div>`;
  }

  // Shared card toggling for the live grid and the editor sheet. Any card tap replaces a typed score.
  function applyOp(e, op, v) {
    delete e.manual;
    if (op === "n") {
      const i = e.nums.indexOf(v);
      if (i >= 0) e.nums.splice(i, 1); else if (e.nums.length < 7) e.nums.push(v);
    } else if (op === "m") {
      const i = e.mods.indexOf(v);
      if (i >= 0) e.mods.splice(i, 1); else e.mods.push(v);
    } else if (op === "x2") e.x2 = !e.x2;
    else if (op === "bust") e.bust = !e.bust;
  }

  const view = () => state.view || "all";
  document.querySelectorAll(".seg [data-view]").forEach((b) => {
    b.onclick = () => { state.view = b.dataset.view; save(); render(); };
  });

  $("entryList").addEventListener("click", (ev) => {
    const op = ev.target.closest("[data-op]");
    if (op) {
      const pid = op.closest("[data-live]").dataset.live;
      if (op.dataset.op === "edit") openEditor(pid, null);
      else if (op.dataset.op === "clear") { delete state.current[pid]; save(); render(); }
      else {
        const e = state.current[pid] || (state.current[pid] = blank());
        applyOp(e, op.dataset.op, +op.dataset.v);
        save(); render();
      }
      return;
    }
    const b = ev.target.closest(".entry[data-pid]");
    if (b) openEditor(b.dataset.pid, null);
  });
  $("hist").addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-r]");
    if (b) openEditor(b.dataset.pid, +b.dataset.r);
  });
  $("finishRound").onclick = () => {
    const missing = state.players.filter((p) => !state.current[p.id]);
    if (missing.length) {
      if (view() !== "all") return;
      const names = missing.map((p) => p.name).join(", ");
      if (!confirm(`Nothing entered for ${names}. Score ${missing.length === 1 ? "them" : "each of them"} 0 and finish the round?`)) return;
      missing.forEach((p) => (state.current[p.id] = blank()));
    }
    state.rounds.push(state.current);
    state.current = {};
    save(); render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  $("undoRound").onclick = () => {
    if (!state.rounds.length) return;
    if (!confirm(`Undo round ${state.rounds.length}? Its scores go back into the round entry so you can fix them.`)) return;
    state.current = state.rounds.pop();
    save(); render();
  };
  $("rematch").onclick = () => {
    if (state.rounds.length && !outcome()?.winner && !confirm("Start over with the same players? Current scores will be cleared.")) return;
    state.rounds = []; state.current = {};
    save(); render();
  };
  $("newGame").onclick = () => {
    if ((state.rounds.length || Object.keys(state.current).length) && !confirm("Start a new game? Current scores will be cleared.")) return;
    draftNames = state.players.map((p) => p.name);
    state.phase = "setup"; state.rounds = []; state.current = {};
    save(); render();
  };

  // ---------- Editor ----------
  let ed = null; // { pid, round, e }
  const blank = () => ({ nums: [], x2: false, mods: [], bust: false });

  function openEditor(pid, round) {
    const src = round == null ? state.current[pid] : state.rounds[round][pid];
    const e = src ? JSON.parse(JSON.stringify(src)) : blank();
    ed = { pid, round, e };
    const p = state.players.find((x) => x.id === pid);
    $("sheetTitle").textContent = p ? p.name : "Player";
    $("sheetRound").textContent = `Round ${round == null ? state.rounds.length + 1 : round + 1}`;
    $("manualScore").value = typeof e.manual === "number" ? e.manual : "";
    if (typeof e.manual === "number") ed.e = { ...blank(), manual: e.manual };
    renderEditor();
    $("sheetBg").classList.add("open");
    document.body.style.overflow = "hidden";
  }
  function closeEditor() {
    $("sheetBg").classList.remove("open");
    document.body.style.overflow = "";
    ed = null;
  }

  function renderEditor() {
    const e = ed.e;
    const full = e.nums.length >= 7;
    $("numCards").innerHTML = Array.from({ length: 13 }, (_, n) => {
      const on = e.nums.includes(n);
      return `<button class="card ${on ? "on" : ""}" data-n="${n}" aria-pressed="${on}" ${!on && full ? "disabled" : ""}>${n}</button>`;
    }).join("");
    $("modCards").innerHTML =
      `<button class="card mod ${e.x2 ? "on" : ""}" data-x2="1" aria-pressed="${e.x2}">×2</button>` +
      MODS.map((m) => {
        const on = e.mods.includes(m);
        return `<button class="card mod ${on ? "on" : ""}" data-m="${m}" aria-pressed="${on}">+${m}</button>`;
      }).join("");
    $("numCount").textContent = `${e.nums.length} / 7`;
    $("bustBtn").classList.toggle("on", !!e.bust);
    $("bustBtn").textContent = e.bust ? "💥 Busted — scores 0" : "Busted?";
    $("sheet").classList.toggle("busted", !!e.bust);

    let html;
    if (typeof e.manual === "number") {
      html = `<div class="line"><span>Typed score</span><span>${e.manual}</span></div>`;
    } else if (e.bust) {
      html = `<div class="line"><span>Bust — nothing counts this round</span><span></span></div>`;
    } else {
      const b = breakdown(e);
      html = `<div class="line"><span>Number cards</span><span>${b.numSum}</span></div>`;
      if (e.x2) html += `<div class="line"><span>×2</span><span>${b.doubled}</span></div>`;
      if (b.modSum) html += `<div class="line"><span>Modifiers</span><span>+${b.modSum}</span></div>`;
      if (b.flip7) html += `<div class="line" style="color:var(--good)"><span>Flip 7 bonus</span><span>+15</span></div>`;
    }
    html += `<div class="tot"><span>Round score</span><span>${score(e)}</span></div>`;
    $("calc").innerHTML = html;
  }

  function dropManual() {
    if (typeof ed.e.manual === "number") { delete ed.e.manual; $("manualScore").value = ""; }
  }
  $("numCards").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-n]");
    if (!b || b.disabled) return;
    dropManual();
    const n = +b.dataset.n, e = ed.e;
    const i = e.nums.indexOf(n);
    if (i >= 0) e.nums.splice(i, 1); else if (e.nums.length < 7) e.nums.push(n);
    renderEditor();
  });
  $("modCards").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    dropManual();
    const e = ed.e;
    if (b.dataset.x2) e.x2 = !e.x2;
    else {
      const m = +b.dataset.m, i = e.mods.indexOf(m);
      if (i >= 0) e.mods.splice(i, 1); else e.mods.push(m);
    }
    renderEditor();
  });
  $("bustBtn").onclick = () => { dropManual(); ed.e.bust = !ed.e.bust; renderEditor(); };
  $("manualScore").addEventListener("input", () => {
    const v = $("manualScore").value.trim();
    const n = parseInt(v, 10);
    if (v === "" || isNaN(n)) delete ed.e.manual;
    else ed.e = { ...blank(), manual: Math.max(0, n) };
    renderEditor();
  });
  $("saveEntry").onclick = () => {
    if (ed.round == null) state.current[ed.pid] = ed.e;
    else state.rounds[ed.round][ed.pid] = ed.e;
    save(); closeEditor(); render();
  };
  $("clearEntry").onclick = () => {
    if (ed.round == null) { delete state.current[ed.pid]; save(); closeEditor(); render(); }
    else { ed.e = blank(); $("manualScore").value = ""; renderEditor(); }
  };
  $("cancelEntry").onclick = closeEditor;
  $("sheetBg").addEventListener("click", (ev) => { if (ev.target === $("sheetBg")) closeEditor(); });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && ed) closeEditor(); });

  render();
})();
