(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const VERDICTS = [
    { label: "Should have tag", short: "Yes" },
    { label: "Likely", short: "Likely" },
    { label: "Maybe", short: "Maybe" },
    { label: "Unlikely", short: "Unlikely" },
    { label: "No season data", short: "No data" },
  ];
  const STATUS = ["Confirmed", "Likely", "Possible", "Unlikely"];
  const PER = 100;

  let D, SEASONS, SBY, players;
  let verdict = null, sortKey = "v", sortDir = 1, page = 0, selId = null;

  const tname = (id) => (D.teams[id] || [])[0] || "Unknown team";
  const sshort = (s) => (s[2] === 0 ? "PS" : "S" + s[2]);
  const archived = (ts) => ts ? `https://web.archive.org/web/${ts}/` : null;

  fetch("data.json").then((r) => r.json()).then((data) => {
    D = data;
    SEASONS = D.seasons;
    SBY = Object.fromEntries(SEASONS.map((s) => [s[0], s]));
    players = D.players;
    for (const p of players) {
      p.h = p.h || []; p.e = p.e || {}; p.m = p.m || [];
      const teams = new Set(p.h.map((h) => h[1]));
      if (p.t) teams.add(p.t);
      p._teams = [...teams];
      p._s = [p.n, p.i, p.u || "", ...p._teams.map(tname)].join(" ").toLowerCase();
      p._conf = Object.values(p.e).filter((e) => e[0] === 0).length;
      p._played = p.m.filter((x) => x[1]).length;
      p._team = p.t ? tname(p.t) : (p.h.length ? tname(latest(p).h[1]) : "");
    }
    $("#built").textContent = D.built;
    for (const s of SEASONS) $("#season").add(new Option(s[1], s[0]));
    tiles(); head(); render();
    if (location.hash.length > 1) select(decodeURIComponent(location.hash.slice(1)), false);
  }).catch(() => { $("#rows").innerHTML = '<p class="none">Couldn\'t load the player data.</p>'; });

  function latest(p) {
    let best = null;
    for (const h of p.h) if (!best || (SBY[h[0]]?.[2] ?? -1) > (SBY[best[0]]?.[2] ?? -1)) best = h;
    return { h: best };
  }

  // ---------- filters ----------
  function tiles() {
    const c = [0, 0, 0, 0, 0];
    for (const p of players) c[p.v]++;
    const items = [[null, "All players", players.length, ""], ...VERDICTS.map((v, i) => [i, v.label, c[i], `var(--s${i})`])];
    $("#tiles").innerHTML = items.map(([k, l, n, col]) =>
      `<button class="tile" data-k="${k ?? ""}" aria-pressed="${verdict === k}" style="${col ? `--c:${col}` : ""}">
         <b>${n.toLocaleString()}</b><span>${l}</span></button>`).join("");
    $("#tiles").querySelectorAll(".tile").forEach((b) => b.onclick = () => {
      verdict = b.dataset.k === "" ? null : +b.dataset.k;
      page = 0; tiles(); render();
    });
  }
  ["q", "season", "sstatus", "pageonly"].forEach((id) => $("#" + id).addEventListener("input", () => { page = 0; render(); }));
  $("#prev").onclick = () => { if (page > 0) { page--; render(true); } };
  $("#next").onclick = () => { page++; render(true); };

  const COLS = [["n", "Player", "h-name"], ["v", "Tag", "h-tag"], ["_team", "Team", "h-team"], ["_conf", "Seasons", "h-seasons"]];
  function head() {
    $("#head").innerHTML = COLS.map(([k, l, cls]) =>
      `<div class="${cls}"><button data-k="${k}" class="${sortKey === k ? "on" : ""}" data-dir="${sortDir > 0 ? "↑" : "↓"}">${l}</button></div>`).join("");
    $("#head").querySelectorAll("button").forEach((b) => b.onclick = () => {
      const k = b.dataset.k;
      sortDir = sortKey === k ? -sortDir : (k === "_conf" ? -1 : 1);
      sortKey = k; head(); render();
    });
  }

  function filtered() {
    const q = $("#q").value.trim().toLowerCase();
    const sid = $("#season").value, st = $("#sstatus").value;
    const po = $("#pageonly").checked;
    return players.filter((p) =>
      (verdict === null || p.v === verdict) && (!po || p.p) && (!q || p._s.includes(q)) &&
      ((!sid && st === "") || Object.entries(p.e).some(([k, e]) => (!sid || k === sid) && (st === "" || e[0] === +st))));
  }

  function render(scroll) {
    const L = filtered();
    const k = sortKey;
    L.sort((a, b) => {
      const x = a[k] ?? "", y = b[k] ?? "";
      const d = typeof x === "number" ? x - y : String(x).localeCompare(String(y), undefined, { sensitivity: "base" });
      return d * sortDir || a.n.localeCompare(b.n, undefined, { sensitivity: "base" });
    });
    const pages = Math.max(1, Math.ceil(L.length / PER));
    page = Math.min(page, pages - 1);
    $("#count").textContent = `${L.length.toLocaleString()} player${L.length === 1 ? "" : "s"}`;
    $("#pg").textContent = `${page + 1} / ${pages}`;
    $("#prev").disabled = page === 0; $("#next").disabled = page >= pages - 1;
    const rows = L.slice(page * PER, page * PER + PER);
    $("#rows").innerHTML = rows.length ? rows.map(row).join("") : '<p class="none">No players match that.</p>';
    $("#rows").querySelectorAll(".row").forEach((r) => {
      r.onclick = () => select(r.dataset.id, true);
      r.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); select(r.dataset.id, true); } };
    });
    if (scroll) $(".v-list").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function row(p) {
    const sub = [p.c, p._played ? `${p._played} archived match${p._played === 1 ? "" : "es"}` : null].filter(Boolean).join(" · ");
    return `<div class="row ${p.i === selId ? "sel" : ""}" data-id="${esc(p.i)}" tabindex="0" role="button">
      <div><div class="pname">${esc(p.n)}${p.p ? "" : '<span class="roster" title="No archived page of their own; found on a roster or match page">roster</span>'}</div>
        <div class="psub">${esc(sub) || "&nbsp;"}</div></div>
      <div><span class="pill s${p.v}">${VERDICTS[p.v].short}</span></div>
      <div class="pteam">${esc(p._team)}</div>
      <div class="strip">${SEASONS.map((s) => {
        const e = p.e[s[0]];
        return e ? `<span class="sq s${e[0]}" title="${esc(s[1] + ": " + STATUS[e[0]])}">${e[0] === 0 ? "✓" : ""}</span>`
                 : `<span class="sq e" title="${esc(s[1])}: not on a team"></span>`;
      }).join("")}</div></div>`;
  }

  // ---------- detail ----------
  function why(e, need) {
    const [st, own, arch, gp] = e;
    const seen = arch ? `Played ${own} of the team's ${arch} archived match${arch === 1 ? "" : "es"}` : "No archived matches for this team";
    if (st === 0) return `Played ${own} archived match${own === 1 ? "" : "es"}; ${need}+ needed.`;
    if (st === 1) return `${seen}, and the team played ${gp}. ${need}+ needed.`;
    if (st === 3) return gp != null && gp < need
      ? `The team only played ${gp} match${gp === 1 ? "" : "es"}; ${need}+ needed.`
      : `${seen}, so likely a bench sub.`;
    return `${seen}. ${gp != null ? `The team played ${gp}` : "The team's match count wasn't archived"}; ${need}+ needed.`;
  }

  function select(id, push) {
    const p = players.find((x) => x.i === id);
    if (!p) return;
    selId = id;
    if (push) history.replaceState(null, "", "#" + encodeURIComponent(id));
    document.querySelectorAll(".row").forEach((r) => r.classList.toggle("sel", r.dataset.id === id));

    const seasonCards = SEASONS.filter((s) => p.e[s[0]]).reverse().map((s) => {
      const e = p.e[s[0]], need = s[3];
      const pct = Math.min(100, Math.round((e[1] / need) * 100));
      return `<div class="sc s${e[0]}">
        <div class="sc-top"><b>${esc(s[1])}</b><span class="pill s${e[0]}">${STATUS[e[0]]}</span></div>
        <div class="sc-why">${esc(why(e, need))}</div>
        <div class="bar" title="${e[1]} of ${need} needed, from archived matches"><i style="width:${pct}%"></i></div>
        ${e[0] === 0 && e[4] ? `<div class="sc-tag">Tag ${esc(e[4])}</div>` : ""}</div>`;
    }).join("");

    const hist = [...p.h].sort((a, b) => (SBY[b[0]]?.[2] ?? -1) - (SBY[a[0]]?.[2] ?? -1)).map((h) => {
      const s = SBY[h[0]];
      return `<tr><td>${s ? sshort(s) : "?"}</td><td>${esc(tname(h[1]))}${h[4] ? "" : ' <span class="roster">roster</span>'}
        ${h[2] ? `<div class="psub">${esc(h[2])}</div>` : ""}</td><td class="r">${h[3] ? h[3] + " MMR" : ""}</td></tr>`;
    }).join("");

    const ms = [...p.m].map((x) => [x, D.matches[x[0]]]).filter(([, M]) => M)
      .sort((a, b) => String(b[1][1]).localeCompare(String(a[1][1])));
    const matchRow = ([x, M]) => {
      const s = SBY[M[0]];
      const link = archived(M[6]) ? archived(M[6]) + "https://vrmasterleague.com/EchoArena/Match/" + encodeURIComponent(x[0]) : null;
      const vs = `${esc(tname(M[2]))} <span class="dim">vs</span> ${esc(tname(M[3]))}`;
      return `<tr class="${x[1] ? "" : "dim"}" ${x[1] ? "" : 'title="Their team scored 0 here, so it doesn\'t count"'}>
        <td>${s ? sshort(s) : ""}</td><td>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${vs}</a>` : vs}
        <div class="psub">${/^\d{4}-/.test(M[1] || "") ? esc(M[1]) : ""}</div></td><td class="r">${M[4] ?? "?"} – ${M[5] ?? "?"}</td></tr>`;
    };
    const SHOW = 12;

    const meta = [p.c ? "Plays from " + esc(p.c) : null, p._team ? esc(p._team) : null].filter(Boolean).join(" · ");
    const vrmlUrl = "https://vrmasterleague.com/EchoArena/Players/" + encodeURIComponent(p.i);
    const det = $("#detail");
    det.innerHTML = `
      <div class="d-top s${p.v}">
        <button class="d-close" aria-label="Close">×</button>
        <h2>${esc(p.n)}</h2>
        <div class="d-meta">${meta || "&nbsp;"}</div>
        <div class="d-verdict"><span class="pill s${p.v}">${VERDICTS[p.v].label}</span>
          ${p._conf ? `<span class="pill s0">${p._conf} confirmed season${p._conf === 1 ? "" : "s"}</span>` : ""}
          ${p.p ? "" : '<span class="roster">roster only</span>'}</div>
      </div>
      <div class="d-sec"><h3>Seasons</h3><div class="seasons">${seasonCards || '<p class="psub">No season history in the archive.</p>'}</div></div>
      ${hist ? `<div class="d-sec"><h3>Teams</h3><table class="dt">${hist}</table></div>` : ""}
      <div class="d-sec"><h3>Archived matches played · ${ms.length}</h3>
        ${ms.length ? `<table class="dt" id="mt">${ms.slice(0, SHOW).map(matchRow).join("")}</table>
          ${ms.length > SHOW ? `<button class="more" id="more">Show all ${ms.length}</button>` : ""}`
          : '<p class="psub">None of their matches were archived.</p>'}</div>
      <div class="d-sec"><h3>Links</h3>
        <div class="d-links">
          ${p.ts ? `<a href="${esc(archived(p.ts) + vrmlUrl)}" target="_blank" rel="noopener">Archived VRML page</a>` : ""}
          <a href="${esc("https://web.archive.org/web/*/" + vrmlUrl)}" target="_blank" rel="noopener">All captures</a>
        </div>
        <div class="ids" style="margin-top:12px">Player ID <code>${esc(p.i)}</code>${p.u ? `<br>VRML user ID <code>${esc(p.u)}</code>` : ""}</div>
      </div>`;
    det.classList.add("open");
    det.scrollTop = 0;
    det.querySelector(".d-close").onclick = close;
    const more = det.querySelector("#more");
    if (more) more.onclick = () => { det.querySelector("#mt").innerHTML = ms.map(matchRow).join(""); more.remove(); };
  }

  function close() {
    selId = null;
    history.replaceState(null, "", location.pathname);
    $("#detail").classList.remove("open");
    $("#detail").innerHTML = `<div class="placeholder"><div class="ph-icon">◎</div>
      <p>Pick a player to see their seasons, teams and the matches the archive saw them play.</p></div>`;
    document.querySelectorAll(".row.sel").forEach((r) => r.classList.remove("sel"));
  }
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && selId) close(); });
})();
