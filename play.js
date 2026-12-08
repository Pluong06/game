// ===== HỌC SINH: kết nối tới máy chủ phòng, gửi thao tác, hiển thị kết quả =====
const AVATARS = [
  "🦊", "🐼", "🦁", "🐸", "🦄", "🤖", "🐯", "🐧", "🐙", "🦉", "🐨", "🐵",
  "🐶", "🐱", "🐭", "🐹", "🐰", "🐻", "🐷", "🐮", "🐔", "🐤", "🦆", "🦅",
  "🦇", "🐺", "🐗", "🐴", "🐝", "🦋", "🐌", "🐞", "🐢", "🐍", "🦖", "🦕",
  "🦀", "🦞", "🐠", "🐬", "🐳", "🦈", "🐊", "🦓", "🦒", "🦘", "🐘", "🦛",
  "🦏", "🐪", "🦙", "🦥", "🦦", "🦩", "🦚", "🦜", "🦔", "🐲", "👻", "👽",
  "👾", "🎃", "🤡", "🤠", "🥷", "🧙", "🧛", "🧜", "🧚", "🦸", "🦹", "🧞",
  "🍄", "🌵", "🍕", "🍩", "🍉", "⚽", "🏀", "🎸", "🚀", "💎", "🔥", "⭐"
];

const C = {
  peer: null, conn: null, rt: null,
  key: localStorage.getItem("p2parena_key") || (Math.random().toString(36).slice(2) + Date.now().toString(36)),
  code: "", name: "", avatar: AVATARS[0],
  myId: null, joined: false,
  players: [],
  view: "wait",
  qi: -1, qEndsAt: 0, qTotal: ROUND_TIME * 1000,
  lockedUntil: 0, jammedBy: null,
  answered: false, used5050: false, usedDouble: false,
  canSkill: false, pendingSkill: null, hasShield: false
};
localStorage.setItem("p2parena_key", C.key);

// ---------- Màn hình vào phòng ----------
C.avatar = localStorage.getItem("p2parena_avatar") || AVATARS[Math.floor(Math.random() * AVATARS.length)];
$("avatar-list").innerHTML = AVATARS.map(a =>
  `<button type="button" class="avatar-btn ${a === C.avatar ? "selected" : ""}" data-avatar="${a}">${a}</button>`).join("");
$("avatar-preview").textContent = C.avatar;
document.querySelectorAll(".avatar-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".avatar-btn").forEach(b => b.classList.remove("selected"));
    btn.classList.add("selected");
    C.avatar = btn.dataset.avatar;
    $("avatar-preview").textContent = C.avatar;
    localStorage.setItem("p2parena_avatar", C.avatar);
  });
});

const params = new URLSearchParams(location.search);
$("room-input").value = (params.get("room") || "").toUpperCase();
$("name-input").value = localStorage.getItem("p2parena_name") || "";
$("room-input").addEventListener("input", e => { e.target.value = e.target.value.toUpperCase(); });

$("join-form").addEventListener("submit", e => {
  e.preventDefault();
  if (audioCtx.state === "suspended") audioCtx.resume();
  C.code = $("room-input").value.trim().toUpperCase();
  C.name = $("name-input").value.trim();
  if (!C.code || !C.name) return;
  localStorage.setItem("p2parena_name", C.name);
  $("join-error").classList.add("hidden");
  $("join-btn").disabled = true;
  $("join-btn").textContent = "Đang kết nối...";
  connect();
});

function joinError(text) {
  $("join-error").textContent = text;
  $("join-error").classList.remove("hidden");
  $("join-btn").disabled = false;
  $("join-btn").textContent = "Vào Phòng ⚔️";
  if (C.peer) { try { C.peer.destroy(); } catch (e) {} C.peer = null; }
}

// ---------- Kết nối ----------
function connect() {
  if (C.peer) { try { C.peer.destroy(); } catch (e) {} }
  C.peer = new Peer(PEER_OPTS);
  C.peer.on("open", openConn);
  C.peer.on("disconnected", () => { if (C.peer && !C.peer.destroyed) C.peer.reconnect(); });
  C.peer.on("error", err => {
    if (err.type === "peer-unavailable") {
      if (!C.joined) joinError(`Không tìm thấy phòng "${C.code}". Kiểm tra lại mã nhé!`);
      else { showBanner("Không thấy chủ phòng... đang thử lại"); scheduleReconnect(); }
    } else if (["network", "server-error", "socket-error", "socket-closed"].includes(err.type)) {
      if (!C.joined) joinError("Lỗi mạng, không kết nối được. Kiểm tra Internet rồi thử lại.");
      else { showBanner("Mạng chập chờn... đang kết nối lại"); scheduleReconnect(); }
    } else {
      console.warn("Peer error", err.type, err);
    }
  });
}

function openConn() {
  const conn = C.peer.connect(ROOM_PREFIX + C.code, { reliable: true });
  C.conn = conn;
  const timeout = setTimeout(() => {
    if (conn.open) return;
    try { conn.close(); } catch (e) {}
    if (!C.joined) joinError("Kết nối quá lâu. Thử lại, hoặc đổi mạng (Wi-Fi ↔ 4G).");
    else scheduleReconnect();
  }, 15000);
  conn.on("open", () => {
    clearTimeout(timeout);
    conn.send({ t: "join", key: C.key, name: C.name, avatar: C.avatar });
  });
  conn.on("data", onMsg);
  conn.on("close", () => {
    if (C.conn !== conn || !C.joined) return;
    showBanner("Mất kết nối... đang vào lại phòng");
    scheduleReconnect();
  });
}

function scheduleReconnect() {
  clearTimeout(C.rt);
  C.rt = setTimeout(() => {
    if (!C.peer || C.peer.destroyed) return connect();
    if (C.peer.disconnected) C.peer.reconnect();
    if (C.conn && C.conn.open) return;
    openConn();
  }, 2000);
}

function sendHost(msg) {
  if (C.conn && C.conn.open) C.conn.send(msg);
}

function showBanner(text) { const b = $("conn-banner"); b.textContent = text; b.classList.remove("hidden"); }
function hideBanner() { $("conn-banner").classList.add("hidden"); }

// ---------- Giao diện ----------
function showView(name) {
  C.view = name;
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + name));
}

let toastTimer = null;
function toast(html, tone = "") {
  const t = $("toast");
  t.innerHTML = html;
  t.className = `toast ${tone}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), 2600);
}

function me() { return C.players.find(p => p.id === C.myId); }

function renderHud() {
  const p = me();
  if (!p) return;
  $("hud-score").textContent = fmt(p.score);
  $("hud-rank").textContent = `#${C.players.indexOf(p) + 1}/${C.players.length}`;
  C.hasShield = p.shield;
  const st = [];
  if (p.shield) st.push(`<span class="st shield">🛡️ Đang có khiên</span>`);
  if (p.pendingJam) st.push(`<span class="st jam">🌀 Câu sau bị khoá ${JAM_TIME}s</span>`);
  if (p.streak >= 2) st.push(`<span class="st streak">🔥 Chuỗi ${p.streak}</span>`);
  $("hud-status").innerHTML = st.join("");
}

function renderWaitPlayers() {
  $("wait-players").innerHTML = C.players.map(p =>
    `<div class="lobby-chip ${p.id === C.myId ? "me" : ""}"><span>${p.avatar}</span>${escapeHtml(p.name)}</div>`).join("");
}

function logEvent(ev) {
  const feed = $("event-feed");
  const el = document.createElement("div");
  el.className = `ev ${eventTone(ev, C.myId)}`;
  el.innerHTML = eventText(ev, C.myId);
  feed.prepend(el);
  while (feed.children.length > 3) feed.lastChild.remove();
}


// ---------- Nhận tin từ chủ phòng ----------
function onMsg(msg) {
  if (!msg || typeof msg !== "object") return;
  switch (msg.t) {
    case "welcome":
      C.joined = true;
      C.myId = msg.id;
      hideBanner();
      $("hud-avatar").textContent = C.avatar;
      $("hud-name").textContent = C.name;
      $("wait-code").textContent = msg.code;
      document.querySelectorAll(".card").forEach(s => s.classList.remove("active"));
      $("game-screen").classList.add("active");
      if (msg.phase === "lobby") showView("wait");
      break;

    case "players":
      C.players = msg.players;
      renderHud();
      if (C.view === "wait") renderWaitPlayers();
      if (C.view === "finished") renderFinished();
      break;

    case "lobby":
      $("event-feed").innerHTML = "";
      showView("wait");
      break;

    case "start":
      $("event-feed").innerHTML = "";
      break;

    case "question": return onQuestion(msg);

    case "locked": {
      const fresh = performance.now() >= C.lockedUntil;
      C.lockedUntil = performance.now() + msg.ms;
      if (msg.by) C.jammedBy = msg.by;
      if (C.answered) { // bấm đúng lúc bị khoá -> mở lại để chọn sau
        C.answered = false;
        document.querySelectorAll(".option-btn").forEach(b => { b.disabled = false; b.classList.remove("picked"); });
        $("answered-msg").classList.add("hidden");
      }
      if (fresh) { sfx.jam(); shake($("game-screen")); }
      break;
    }

    case "result": return onResult(msg);

    case "skillDone":
      C.canSkill = false;
      $("skill-panel").classList.add("hidden");
      $("skill-wait").textContent = "✅ Đã tung chiêu! Qua câu tiếp thôi 👉";
      $("skill-wait").classList.remove("hidden");
      break;

    case "event": return onEvent(msg.ev);

    case "finished":
      C.finishedInfo = msg;
      showView("finished");
      renderFinished();
      sfx.win();
      break;

    case "end": return onEnd(msg);
  }
}

function onQuestion(msg) {
  const now = performance.now();
  C.qi = msg.qi;
  C.qEndsAt = now + msg.ms;
  C.lockedUntil = now + msg.lockedMs;
  C.jammedBy = msg.jammedBy;
  C.answered = false;
  C.canSkill = false;

  $("question-counter").textContent = `Câu ${msg.qi + 1} / ${msg.total}`;
  $("question-text").textContent = msg.q;
  const letters = ["A", "B", "C", "D"];
  $("options-grid").innerHTML = msg.options.map((opt, i) => `
    <button type="button" class="option-btn" data-idx="${i}">
      <span class="opt-letter">${letters[i]}</span><span>${escapeHtml(opt)}</span>
    </button>`).join("");
  document.querySelectorAll(".option-btn").forEach(b => {
    b.addEventListener("click", () => {
      if (C.answered || performance.now() < C.lockedUntil) return;
      C.answered = true;
      document.querySelectorAll(".option-btn").forEach(x => (x.disabled = true));
      b.classList.add("picked");
      $("answered-msg").classList.remove("hidden");
      sendHost({ t: "answer", qi: C.qi, idx: Number(b.dataset.idx) });
    });
  });
  $("answered-msg").classList.add("hidden");
  showView("question");
  if (msg.lockedMs > 0) { sfx.jam(); shake($("game-screen")); }
}

function onResult(msg) {
  C.qi = msg.qi;
  C.answered = true;
  C.canSkill = msg.canSkill;
  C.pendingSkill = null;
  const letters = ["A", "B", "C", "D"];
  const banner = $("reveal-banner");
  if (msg.result === "correct") {
    sfx.correct();
    banner.className = "reveal-banner good";
    banner.innerHTML = `<div class="rb-big">✅ Chính xác!</div><div class="rb-pts">+${fmt(msg.earned)} điểm</div>`;
  } else {
    sfx.wrong();
    banner.className = "reveal-banner bad";
    banner.innerHTML = `<div class="rb-big">${msg.result === "timeout" ? "⌛ Hết giờ!" : "❌ Sai rồi!"}</div>
      <div class="rb-pts">Đáp án: ${letters[msg.answer]}. ${escapeHtml(msg.answerText)}</div>`;
  }
  $("reveal-explain").textContent = "💡 " + msg.explain;

  const panel = $("skill-panel");
  $("target-picker").classList.add("hidden");
  document.querySelectorAll(".skill-btn").forEach(b => {
    b.classList.remove("chosen");
    b.disabled = b.dataset.skill === "shield" && msg.hasShield;
  });
  panel.querySelector('[data-skill="shield"] small').textContent = msg.hasShield ? "Đã có rồi" : "Chặn 1 đòn";
  panel.classList.toggle("hidden", !C.canSkill);
  const wait = $("skill-wait");
  wait.textContent = C.canSkill ? "" : "😢 Sai thì không có chiêu. Làm nhanh câu tiếp để gỡ!";
  wait.classList.toggle("hidden", C.canSkill);

  const next = $("next-btn");
  next.disabled = false;
  next.textContent = msg.last
    ? (C.canSkill ? "Bỏ qua chiêu & Về đích 🏁" : "Về đích 🏁")
    : (C.canSkill ? "Bỏ qua chiêu, câu tiếp ➔" : "Câu tiếp theo ➔");
  C.lastQuestion = msg.last;
  showView("reveal");
}

$("next-btn").addEventListener("click", () => {
  $("next-btn").disabled = true;
  sendHost({ t: "next" });
});

document.querySelectorAll(".skill-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    if (!C.canSkill) return;
    const skill = btn.dataset.skill;
    if (skill === "shield") {
      sendHost({ t: "skill", qi: C.qi, skill: "shield" });
      return;
    }
    C.pendingSkill = skill;
    document.querySelectorAll(".skill-btn").forEach(b => b.classList.toggle("chosen", b === btn));
    $("target-search").value = "";
    renderTargets();
    $("target-picker").classList.remove("hidden");
  });
});

function renderTargets() {
  const skill = C.pendingSkill;
  $("target-title").textContent = skill === "steal" ? "🗡️ Giật điểm của ai?" : `🌀 Làm nhiễu ai? (đang làm câu thì bị khoá ngay ${JAM_TIME}s)`;
  const query = norm($("target-search").value);
  const list = C.players.map((p, i) => ({ p, rank: i + 1 }))
    .filter(x => x.p.id !== C.myId && (!query || norm(x.p.name).includes(query)));
  $("target-list").innerHTML = list.length ? list.map(({ p, rank }) => {
    const off = skill === "jam" && p.finished;
    return `
    <button type="button" class="target-btn" data-id="${p.id}" ${off ? "disabled" : ""}>
      <span class="t-rank">#${rank}</span>
      <span class="t-ava">${p.avatar}</span>
      <span class="t-name">${escapeHtml(p.name)}${p.shield ? " 🛡️" : ""}${p.finished ? " 🏁" : ""}</span>
      <span class="t-score">${fmt(p.score)}đ</span>
      ${skill === "steal" ? `<span class="t-gain">+${fmt(stealAmount(p.score))}</span>` : ""}
    </button>`;
  }).join("") : `<div class="empty-note">${query ? "Không tìm thấy ai tên như vậy" : "Không có ai khác trong phòng 😅"}</div>`;
  $("target-list").querySelectorAll(".target-btn").forEach(tb => {
    tb.addEventListener("click", () => {
      if (!C.canSkill || !C.pendingSkill) return;
      sendHost({ t: "skill", qi: C.qi, skill: C.pendingSkill, target: tb.dataset.id });
    });
  });
}

// bỏ dấu tiếng Việt để tìm tên dễ hơn
function norm(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim();
}
$("target-search").addEventListener("input", () => { if (C.pendingSkill) renderTargets(); });

function renderFinished() {
  const p = me();
  const info = C.finishedInfo || {};
  if (p) {
    const rank = C.players.indexOf(p) + 1;
    $("fin-title").textContent = `Về đích! Đang hạng #${rank}/${C.players.length}`;
  }
  const doneCount = C.players.filter(x => x.finished).length;
  $("fin-sub").textContent = `Đúng ${info.correct ?? "-"}/${info.total ?? "-"} câu · ${doneCount}/${C.players.length} người đã xong. Chờ mọi người...`;
  const medals = ["🥇", "🥈", "🥉", "#4", "#5"];
  $("fin-top").innerHTML = C.players.slice(0, 5).map((x, i) => `
    <li class="fr-item ${x.id === C.myId ? "me" : ""} ${i === 0 ? "first" : ""}">
      <span class="fr-left"><span>${medals[i]}</span><span>${x.avatar}</span><span>${escapeHtml(x.name)}</span>
      <small class="muted">${x.finished ? "🏁" : `câu ${Math.min(x.progress + 1, info.total || 12)}`}</small></span>
      <span class="fr-score">${fmt(x.score)} đ</span>
    </li>`).join("");
}

function onEvent(ev) {
  logEvent(ev);
  const aMe = ev.a && ev.a.id === C.myId;
  const tMe = ev.t && ev.t.id === C.myId;
  const who = p => `${p.avatar} <b>${escapeHtml(p.name)}</b>`;
  if (tMe && ev.kind === "steal") {
    sfx.ouch();
    shake($("game-screen"));
    toast(`😱 ${who(ev.a)} vừa giật <b>${fmt(ev.amt)}đ</b> của bạn!`, "bad");
  } else if (tMe && ev.kind === "jam") {
    toast(`🌀 ${who(ev.a)} làm nhiễu bạn! Lêu lêu 😝 Khoá ${JAM_TIME} giây!`, "bad");
  } else if (tMe && ev.kind === "jamNext") {
    sfx.jam();
    shake($("game-screen"));
    toast(`🌀 ${who(ev.a)} gài nhiễu bạn! Lêu lêu 😜 Câu tới bị khoá ${JAM_TIME}s`, "bad");
  } else if (tMe && ev.kind === "blocked") {
    sfx.shield();
    toast(`🛡️ Khiên đã chặn đòn của ${who(ev.a)}!`, "good");
  } else if (aMe && ev.kind === "blocked") {
    sfx.wrong();
    toast(`😤 ${who(ev.t)} có khiên, chiêu bị chặn mất rồi!`, "bad");
  } else if (aMe && ev.kind === "steal") {
    sfx.steal();
    toast(`💰 Giật thành công <b>+${fmt(ev.amt)}đ</b>!`, "good");
  } else if (aMe && (ev.kind === "jam" || ev.kind === "jamNext")) {
    sfx.jam();
    toast(ev.kind === "jam" ? `🌀 ${who(ev.t)} bị khoá ${JAM_TIME}s! Lêu lêu 😝` : `🌀 ${who(ev.t)} sẽ bị khoá ${JAM_TIME}s ở câu tới! Lêu lêu 😜`, "good");
  } else if (aMe && ev.kind === "shield") {
    sfx.shield();
    toast(`🛡️ Đã bật khiên!`, "good");
  }
}

function onEnd(msg) {
  showView("end");
  const titles = { 1: ["👑", "VÔ ĐỊCH CẢ LỚP!"], 2: ["🥈", "Á Quân!"], 3: ["🥉", "Top 3!"] };
  const [trophy, title] = titles[msg.rank] || ["🎯", `Hạng #${msg.rank}`];
  $("end-trophy").textContent = trophy;
  $("end-title").textContent = title;
  $("end-sub").textContent = `Bạn xếp hạng ${msg.rank} / ${msg.total}`;
  $("end-score").textContent = fmt(msg.score);
  $("end-correct").textContent = msg.correct;
  $("end-streak").textContent = `${msg.maxStreak}🔥`;
  const medals = ["🥇", "🥈", "🥉", "#4", "#5"];
  $("end-top").innerHTML = msg.top.map((p, i) => `
    <li class="fr-item ${p.id === C.myId ? "me" : ""} ${i === 0 ? "first" : ""}">
      <span class="fr-left"><span>${medals[i]}</span><span>${p.avatar}</span><span>${escapeHtml(p.name)}</span></span>
      <span class="fr-score">${fmt(p.score)} đ</span>
    </li>`).join("");
  sfx.win();
  if (msg.rank <= 3) launchConfetti();
}

// ---------- Đồng hồ phía học sinh ----------
setInterval(() => {
  if (C.view !== "question") return;
  const now = performance.now();
  const ms = Math.max(0, C.qEndsAt - now);
  const sec = Math.ceil(ms / 1000);
  $("timer-text").textContent = `⏱️ ${sec}s`;
  $("timer-fill").style.width = `${(ms / C.qTotal) * 100}%`;
  $("timer-text").classList.toggle("urgent", sec <= 5 && !C.answered);

  if (ms <= 0 && !C.answered) {
    C.answered = true;
    document.querySelectorAll(".option-btn").forEach(x => (x.disabled = true));
    sendHost({ t: "answer", qi: C.qi, idx: -1 });
  }

  const jammed = !C.answered && now < C.lockedUntil;
  $("jam-overlay").classList.toggle("hidden", !jammed);
  $("options-grid").classList.toggle("jammed", jammed);
  if (jammed) {
    $("jam-text").innerHTML = C.jammedBy
      ? `${C.jammedBy.avatar} <b>${escapeHtml(C.jammedBy.name)}</b> đang làm nhiễu bạn!`
      : "Bạn đang bị làm nhiễu!";
    $("jam-count").textContent = Math.ceil((C.lockedUntil - now) / 1000);
  }
}, 100);
