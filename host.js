// ===== CHỦ PHÒNG: giữ toàn bộ trạng thái trận đấu, học sinh chỉ gửi thao tác =====
const H = {
  peer: null,
  code: "",
  players: new Map(), // key -> player
  phase: "lobby",     // lobby | question | skill | review | done
  questions: [],
  index: -1,
  round: 0,
  endsAt: 0,
  timerId: null,
  lastSec: null
};
let idCounter = 0;

const screens = { lobby: $("lobby-screen"), game: $("game-screen"), end: $("end-screen") };
function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove("active"));
  screens[name].classList.add("active");
}

// ---------- Phòng ----------
function genCode() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 5 }, () => pick([...chars])).join("");
}

function createRoom() {
  H.code = genCode();
  H.peer = new Peer(ROOM_PREFIX + H.code, PEER_OPTS);
  H.peer.on("open", () => {
    hideBanner();
    $("room-code").textContent = H.code;
    const url = new URL(`play.html?room=${H.code}`, location.href).href;
    $("join-link").innerHTML = `<a href="${url}" target="_blank">${escapeHtml(url)}</a>`;
    if (location.protocol === "file:") $("file-warning").classList.remove("hidden");
    try {
      const qr = qrcode(0, "M");
      qr.addData(url);
      qr.make();
      $("qr-box").innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    } catch (e) {
      $("qr-box").textContent = "";
    }
  });
  H.peer.on("connection", conn => {
    conn.on("data", msg => onMessage(conn, msg));
    conn.on("close", () => onClose(conn));
    conn.on("error", () => onClose(conn));
  });
  H.peer.on("disconnected", () => {
    showBanner("Mất kết nối máy chủ trung gian, đang nối lại...");
    setTimeout(() => { if (!H.peer.destroyed) H.peer.reconnect(); }, 1000);
  });
  H.peer.on("error", err => {
    if (err.type === "unavailable-id") {
      H.peer.destroy();
      createRoom();
    } else if (err.type === "network" || err.type === "server-error" || err.type === "socket-error") {
      showBanner("Lỗi mạng: không kết nối được máy chủ trung gian. Kiểm tra Internet rồi tải lại trang.");
    } else {
      console.warn("Peer error", err.type, err);
    }
  });
}

function showBanner(text) { const b = $("conn-banner"); b.textContent = text; b.classList.remove("hidden"); }
function hideBanner() { $("conn-banner").classList.add("hidden"); }

// ---------- Gửi tin ----------
function send(p, msg) {
  if (p.conn && p.conn.open) {
    try { p.conn.send(msg); } catch (e) {}
  }
}
function broadcast(msg) { H.players.forEach(p => send(p, msg)); }

function pub(p) {
  return {
    id: p.id, name: p.name, avatar: p.avatar, score: p.score,
    shield: p.shield, online: p.online, answered: p.answered,
    pendingJam: !!p.pendingJam, correct: p.correct, streak: p.streak
  };
}
function ranking() {
  return [...H.players.values()].sort((a, b) => b.score - a.score || b.correct - a.correct);
}
function brief(p) { return { id: p.id, name: p.name, avatar: p.avatar }; }

let syncTimer = null;
function sync() {
  renderHost();
  if (syncTimer) return;
  syncTimer = setTimeout(() => {
    syncTimer = null;
    const list = ranking().map(pub);
    broadcast({ t: "players", players: list });
  }, 150);
}

// ---------- Nhận tin ----------
function onMessage(conn, msg) {
  if (!msg || typeof msg !== "object") return;
  if (msg.t === "join") return onJoin(conn, msg);
  const p = H.players.get(conn.playerKey);
  if (!p) return;
  switch (msg.t) {
    case "answer":   return onAnswer(p, msg);
    case "lifeline": return onLifeline(p, msg);
    case "skill":    return onSkill(p, msg);
  }
}

function onJoin(conn, msg) {
  const key = String(msg.key || "").slice(0, 64);
  if (!key) return;
  const name = String(msg.name || "").trim().slice(0, 20) || "Ẩn danh";
  const avatar = String(msg.avatar || "🦊").slice(0, 4);
  let p = H.players.get(key);
  if (p) {
    if (p.conn && p.conn !== conn) { try { p.conn.close(); } catch (e) {} }
    p.conn = conn;
    p.online = true;
  } else {
    p = {
      key, id: "p" + (++idCounter), name, avatar, conn, online: true,
      score: 0, streak: 0, maxStreak: 0, correct: 0, shield: false,
      lockedUntil: 0, jammedBy: null, pendingJam: null,
      answered: false, answer: null, answerTime: 0, result: null, earned: 0,
      canSkill: false, used5050: false, usedDouble: false, doubleActive: false
    };
    H.players.set(key, p);
    if (H.phase === "lobby") sfx.join();
  }
  conn.playerKey = key;
  send(p, { t: "welcome", id: p.id, code: H.code, phase: H.phase, total: H.questions.length || QUESTIONS.length });
  sendSnapshot(p);
  sync();
}

function onClose(conn) {
  const p = H.players.get(conn.playerKey);
  if (p && p.conn === conn) {
    p.online = false;
    sync();
    checkAllAnswered();
  }
}

// Gửi trạng thái hiện tại cho người mới vào / vừa kết nối lại
function sendSnapshot(p) {
  if (H.phase === "question") sendQuestion(p);
  else if (H.phase === "skill") sendReveal(p);
  else if (H.phase === "review") send(p, { t: "review", rank: ranking().indexOf(p) + 1, score: p.score, last: H.index >= H.questions.length - 1 });
  else if (H.phase === "done") sendEnd(p);
}

// ---------- Vòng câu hỏi ----------
function startGame() {
  H.questions = QUESTIONS.map(item => {
    const opts = shuffle(item.options.map((text, idx) => ({ text, ok: idx === item.answer })));
    return { q: item.q, options: opts.map(o => o.text), answer: opts.findIndex(o => o.ok), explain: item.explain };
  });
  H.index = -1;
  H.players.forEach(p => {
    Object.assign(p, {
      score: 0, streak: 0, maxStreak: 0, correct: 0, shield: false,
      lockedUntil: 0, jammedBy: null, pendingJam: null,
      answered: false, answer: null, canSkill: false,
      used5050: false, usedDouble: false, doubleActive: false
    });
  });
  // bỏ người đã thoát trước khi bắt đầu
  H.players.forEach((p, k) => { if (!p.online) H.players.delete(k); });
  $("host-feed").innerHTML = "";
  showScreen("game");
  nextQuestion();
}

function nextQuestion() {
  H.index++;
  if (H.index >= H.questions.length) return endGame();
  H.round++;
  H.phase = "question";
  const now = Date.now();
  H.endsAt = now + ROUND_TIME * 1000;
  H.players.forEach(p => {
    p.answered = false;
    p.answer = null;
    p.result = null;
    p.earned = 0;
    p.canSkill = false;
    p.doubleActive = false;
    p.lockedUntil = 0;
    if (p.pendingJam) {
      p.lockedUntil = now + JAM_TIME * 1000;
      p.jammedBy = p.pendingJam;
      p.pendingJam = null;
    }
  });
  H.players.forEach(sendQuestion);
  renderQuestion();
  startTimer(endQuestion);
  sync();
}

function sendQuestion(p) {
  const q = H.questions[H.index];
  const now = Date.now();
  send(p, {
    t: "question",
    round: H.round, index: H.index, total: H.questions.length,
    q: q.q, options: q.options,
    ms: Math.max(0, H.endsAt - now),
    lockedMs: Math.max(0, p.lockedUntil - now),
    jammedBy: p.jammedBy ? brief(p.jammedBy) : null,
    answered: p.answered,
    used5050: p.used5050, usedDouble: p.usedDouble
  });
}

function onAnswer(p, msg) {
  if (H.phase !== "question" || msg.round !== H.round || p.answered) return;
  const now = Date.now();
  if (now < p.lockedUntil) {
    send(p, { t: "locked", ms: p.lockedUntil - now });
    return;
  }
  const idx = Number(msg.idx);
  if (!(idx >= 0 && idx < 4)) return;
  p.answered = true;
  p.answer = idx;
  p.answerTime = now;
  send(p, { t: "answered", idx });
  sync();
  checkAllAnswered();
}

function onLifeline(p, msg) {
  if (H.phase !== "question" || p.answered || msg.round !== H.round) return;
  if (msg.kind === "5050" && !p.used5050) {
    p.used5050 = true;
    const q = H.questions[H.index];
    const hide = shuffle([0, 1, 2, 3].filter(i => i !== q.answer)).slice(0, 2);
    send(p, { t: "5050", hide });
  } else if (msg.kind === "double" && !p.usedDouble) {
    p.usedDouble = true;
    p.doubleActive = true;
    send(p, { t: "double" });
  }
}

function checkAllAnswered() {
  if (H.phase !== "question") return;
  const online = [...H.players.values()].filter(p => p.online);
  if (online.length && online.every(p => p.answered)) endQuestion();
}

function endQuestion() {
  if (H.phase !== "question") return;
  stopTimer();
  const q = H.questions[H.index];
  H.players.forEach(p => {
    if (p.answered && p.answer === q.answer) {
      const secLeft = Math.max(0, Math.ceil((H.endsAt - p.answerTime) / 1000));
      p.streak++;
      p.maxStreak = Math.max(p.maxStreak, p.streak);
      p.correct++;
      let earned = 500 + secLeft * 15 + (p.streak - 1) * 50;
      if (p.doubleActive) earned *= 2;
      p.earned = earned;
      p.score += earned;
      p.result = "correct";
      p.canSkill = true;
    } else {
      p.streak = 0;
      p.earned = 0;
      p.result = p.answered ? "wrong" : "timeout";
      p.canSkill = false;
    }
  });

  H.phase = "skill";
  H.endsAt = Date.now() + SKILL_TIME * 1000;
  H.players.forEach(sendReveal);
  renderQuestion();
  const anyone = [...H.players.values()].some(p => p.canSkill && p.online);
  if (!anyone) {
    hostLog({ kind: "info", text: "😶 Không ai đúng câu này — không có chiêu nào được tung!" });
    return endSkill();
  }
  sfx.tick();
  startTimer(endSkill);
  sync();
}

function sendReveal(p) {
  const q = H.questions[H.index];
  send(p, {
    t: "reveal",
    round: H.round,
    answer: q.answer,
    answerText: q.options[q.answer],
    explain: q.explain,
    myAnswer: p.answer,
    result: p.result,
    earned: p.earned,
    canSkill: p.canSkill,
    hasShield: p.shield,
    ms: Math.max(0, H.endsAt - Date.now())
  });
}

// ---------- Chiêu ----------
function onSkill(p, msg) {
  if (H.phase !== "skill" || msg.round !== H.round || !p.canSkill) return;
  const skill = msg.skill;
  if (!SKILLS[skill]) return;
  let target = null;
  if (skill !== "shield") {
    target = [...H.players.values()].find(x => x.id === msg.target);
    if (!target || target === p) return;
  }
  p.canSkill = false;
  useSkill(p, skill, target);
  send(p, { t: "skillDone" });
  const remaining = [...H.players.values()].some(x => x.canSkill && x.online);
  if (!remaining) setTimeout(endSkill, 1200);
}

function useSkill(actor, skill, target) {
  if (skill === "shield") {
    actor.shield = true;
    sfx.shield();
    hostLog({ kind: "shield", a: brief(actor) });
  } else if (target.shield) {
    target.shield = false;
    sfx.shield();
    hostLog({ kind: "blocked", a: brief(actor), t: brief(target), skill });
  } else if (skill === "steal") {
    const amt = stealAmount(target.score);
    if (amt <= 0) {
      hostLog({ kind: "empty", a: brief(actor), t: brief(target) });
    } else {
      target.score -= amt;
      actor.score += amt;
      sfx.steal();
      hostLog({ kind: "steal", a: brief(actor), t: brief(target), amt });
    }
  } else if (skill === "jam") {
    target.pendingJam = actor;
    sfx.jam();
    hostLog({ kind: "jam", a: brief(actor), t: brief(target) });
  }
  sync();
}

function hostLog(ev) {
  broadcast({ t: "event", ev });
  const feed = $("host-feed");
  const el = document.createElement("div");
  el.className = `ev big ${eventTone(ev, null)}`;
  el.innerHTML = eventText(ev, null);
  feed.prepend(el);
  while (feed.children.length > 8) feed.lastChild.remove();
}

function endSkill() {
  if (H.phase !== "skill") return;
  stopTimer();
  H.phase = "review";
  H.players.forEach(p => { p.canSkill = false; });
  const last = H.index >= H.questions.length - 1;
  const rk = ranking();
  H.players.forEach(p => send(p, { t: "review", rank: rk.indexOf(p) + 1, score: p.score, last }));
  renderQuestion();
  sync();
}

// ---------- Kết thúc ----------
function endGame() {
  stopTimer();
  H.phase = "done";
  H.players.forEach(sendEnd);
  const rk = ranking();
  const medals = ["🥇", "🥈", "🥉"];
  const order = [1, 0, 2]; // bục: 2 - 1 - 3
  $("podium").innerHTML = order.filter(i => rk[i]).map(i => `
    <div class="pod pod-${i + 1}">
      <div class="pod-ava">${rk[i].avatar}</div>
      <div class="pod-name">${escapeHtml(rk[i].name)}</div>
      <div class="pod-score">${fmt(rk[i].score)} đ</div>
      <div class="pod-block">${medals[i]}</div>
    </div>
  `).join("");
  $("end-ranking").innerHTML = rk.map((p, i) => `
    <li class="fr-item ${i === 0 ? "first" : ""}">
      <span class="fr-left"><span>#${i + 1}</span><span>${p.avatar}</span><span>${escapeHtml(p.name)}</span>
      <small class="muted">${p.correct}/${H.questions.length} đúng · chuỗi ${p.maxStreak}🔥</small></span>
      <span class="fr-score">${fmt(p.score)} đ</span>
    </li>
  `).join("");
  showScreen("end");
  sfx.win();
  launchConfetti();
}

function sendEnd(p) {
  const rk = ranking();
  send(p, {
    t: "end",
    rank: rk.indexOf(p) + 1,
    total: rk.length,
    score: p.score,
    correct: p.correct,
    maxStreak: p.maxStreak,
    top: rk.slice(0, 5).map(pub)
  });
}

// ---------- Đồng hồ ----------
function startTimer(onDone) {
  stopTimer();
  H.lastSec = null;
  const total = (H.phase === "skill" ? SKILL_TIME : ROUND_TIME) * 1000;
  const tick = () => {
    const ms = Math.max(0, H.endsAt - Date.now());
    const sec = Math.ceil(ms / 1000);
    $("timer-text").textContent = `⏱️ ${sec}s`;
    $("timer-fill").style.width = `${(ms / total) * 100}%`;
    $("timer-text").classList.toggle("urgent", sec <= 5);
    if (sec !== H.lastSec && sec <= 5 && sec > 0) sfx.tick();
    H.lastSec = sec;
    if (ms <= 0) onDone();
  };
  H.timerId = setInterval(tick, 200);
  tick();
}
function stopTimer() {
  clearInterval(H.timerId);
  H.timerId = null;
  $("timer-text").classList.remove("urgent");
}

// ---------- Vẽ màn hình ----------
function renderHost() {
  if (H.phase === "lobby") return renderLobby();
  renderBoard();
  renderAnsweredCount();
}

function renderLobby() {
  const list = [...H.players.values()];
  $("player-count").textContent = list.filter(p => p.online).length;
  $("start-btn").disabled = !list.some(p => p.online);
  $("lobby-players").innerHTML = list.length
    ? list.map(p => `<div class="lobby-chip ${p.online ? "" : "offline"}"><span>${p.avatar}</span>${escapeHtml(p.name)}</div>`).join("")
    : `<div class="empty-note">Chưa có ai vào phòng...</div>`;
}

function renderBoard() {
  const rk = ranking();
  $("host-board").innerHTML = rk.slice(0, 12).map((p, i) => {
    const icons = [
      p.shield ? "🛡️" : "",
      p.pendingJam ? "🌀" : "",
      H.phase === "question" && p.answered ? "✅" : "",
      p.streak >= 3 ? `🔥${p.streak}` : ""
    ].join(" ");
    return `
      <li class="hb-item ${p.online ? "" : "offline"} ${i === 0 && p.score > 0 ? "lead" : ""}">
        <span class="hb-rank">${i === 0 && p.score > 0 ? "👑" : "#" + (i + 1)}</span>
        <span class="hb-ava">${p.avatar}</span>
        <span class="hb-name">${escapeHtml(p.name)}</span>
        <span class="hb-icons">${icons}</span>
        <span class="hb-score">${fmt(p.score)}</span>
      </li>`;
  }).join("") + (rk.length > 12 ? `<li class="hb-more">... và ${rk.length - 12} người khác</li>` : "");
}

function renderAnsweredCount() {
  const online = [...H.players.values()].filter(p => p.online);
  const el = $("answered-count");
  if (H.phase === "question") {
    el.textContent = `✍️ ${online.filter(p => p.answered).length}/${online.length} đã trả lời`;
  } else if (H.phase === "skill") {
    el.textContent = `⚔️ ${online.filter(p => p.canSkill).length} người còn chưa tung chiêu`;
  } else {
    el.textContent = "";
  }
}

function renderQuestion() {
  const q = H.questions[H.index];
  const letters = ["A", "B", "C", "D"];
  $("question-counter").textContent = `Câu ${H.index + 1} / ${H.questions.length}`;
  $("question-text").textContent = q.q;

  const reveal = H.phase !== "question";
  const counts = [0, 0, 0, 0];
  if (reveal) H.players.forEach(p => { if (p.answer != null) counts[p.answer]++; });
  $("host-options").innerHTML = q.options.map((opt, i) => `
    <div class="host-opt opt-${i} ${reveal ? (i === q.answer ? "correct" : "dim") : ""}">
      <span class="opt-letter">${letters[i]}</span>
      <span class="ho-text">${escapeHtml(opt)}</span>
      ${reveal ? `<span class="ho-count">${counts[i]} 👤</span>` : ""}
    </div>
  `).join("");

  const label = $("phase-label");
  if (H.phase === "question") {
    label.textContent = "✍️ Trả lời";
    label.className = "phase-label";
  } else if (H.phase === "skill") {
    label.textContent = "⚔️ TUNG CHIÊU!";
    label.className = "phase-label skill";
  } else {
    label.textContent = "📊 Tổng kết";
    label.className = "phase-label review";
    $("timer-text").textContent = "";
    $("timer-fill").style.width = "0%";
  }

  const ex = $("host-explain");
  if (reveal) {
    ex.innerHTML = `💡 ${escapeHtml(q.explain)}`;
    ex.classList.remove("hidden");
  } else {
    ex.classList.add("hidden");
  }

  $("skip-btn").classList.toggle("hidden", H.phase === "review");
  $("skip-btn").textContent = H.phase === "skill" ? "Kết thúc tung chiêu ⏭️" : "Kết thúc sớm ⏭️";
  const next = $("next-btn");
  next.classList.toggle("hidden", H.phase !== "review");
  next.textContent = H.index >= H.questions.length - 1 ? "Xem Kết Quả 🏆" : "Câu tiếp theo ➔";
  renderHost();
}

// ---------- Nút bấm ----------
$("start-btn").addEventListener("click", () => {
  if (audioCtx.state === "suspended") audioCtx.resume();
  startGame();
});
$("skip-btn").addEventListener("click", () => {
  if (H.phase === "question") endQuestion();
  else if (H.phase === "skill") endSkill();
});
$("next-btn").addEventListener("click", () => {
  if (H.phase === "review") nextQuestion();
});
$("restart-btn").addEventListener("click", () => {
  H.phase = "lobby";
  H.players.forEach((p, k) => { if (!p.online) H.players.delete(k); });
  broadcast({ t: "lobby" });
  showScreen("lobby");
  renderLobby();
});
document.addEventListener("keydown", e => {
  if (e.key !== "Enter" && e.key !== " ") return;
  if (e.target.tagName === "BUTTON") return;
  if (H.phase === "review") nextQuestion();
});
window.addEventListener("beforeunload", e => {
  if (H.phase !== "lobby" && H.phase !== "done") { e.preventDefault(); e.returnValue = ""; }
});

createRoom();
