// ===== CHỦ PHÒNG: giữ toàn bộ trạng thái, hiện bảng xếp hạng trực tiếp =====
// Mỗi học sinh tự làm theo tốc độ riêng: trả lời xong -> biết kết quả -> tung chiêu -> qua câu tiếp.
const GRACE_MS = 1500; // bù độ trễ mạng khi chấm hết giờ

const H = {
  peer: null,
  code: "",
  players: new Map(), // key -> player
  phase: "lobby",     // lobby | playing | done
  questions: [],
  startedAt: 0,
  tickId: null,
  endTimer: null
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
    } else if (["network", "server-error", "socket-error"].includes(err.type)) {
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

function progress(p) {
  if (p.state === "finished") return H.questions.length;
  if (p.state === "result") return p.qIndex + 1;
  return Math.max(0, p.qIndex);
}
function pub(p) {
  return {
    id: p.id, name: p.name, avatar: p.avatar, score: p.score,
    shield: p.shield, online: p.online, correct: p.correct, streak: p.streak,
    pendingJam: !!p.pendingJam, finished: p.state === "finished", progress: progress(p)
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
    broadcast({ t: "players", players: ranking().map(pub) });
  }, H.players.size > 20 ? 500 : 200);
}

// ---------- Nhận tin ----------
function onMessage(conn, msg) {
  if (!msg || typeof msg !== "object") return;
  if (msg.t === "join") return onJoin(conn, msg);
  const p = H.players.get(conn.playerKey);
  if (!p || H.phase !== "playing") return;
  switch (msg.t) {
    case "next":     return onNext(p);
    case "answer":   return onAnswer(p, msg);
    case "skill":    return onSkill(p, msg);
  }
}

function newPlayer(key, name, avatar, conn) {
  return {
    key, id: "p" + (++idCounter), name, avatar, conn, online: true,
    score: 0, streak: 0, maxStreak: 0, correct: 0, shield: false,
    state: "idle", qIndex: -1, qDeadline: 0,
    lockedUntil: 0, jammedBy: null, pendingJam: null,
    answer: null, result: null, earned: 0, canSkill: false,
    used5050: false, usedDouble: false, doubleActive: false
  };
}

function resetPlayer(p) {
  Object.assign(p, {
    deck: null,
    score: 0, streak: 0, maxStreak: 0, correct: 0, shield: false,
    state: "idle", qIndex: -1, qDeadline: 0,
    lockedUntil: 0, jammedBy: null, pendingJam: null,
    answer: null, result: null, earned: 0, canSkill: false,
    used5050: false, usedDouble: false, doubleActive: false
  });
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
    p = newPlayer(key, name, avatar, conn);
    H.players.set(key, p);
    sfx.join();
  }
  conn.playerKey = key;
  send(p, { t: "welcome", id: p.id, code: H.code, phase: H.phase, total: QUESTIONS.length });
  // gửi lại trạng thái hiện tại (vào muộn / kết nối lại)
  if (H.phase === "playing") {
    if (p.state === "idle") serveNext(p);
    else if (p.state === "question") sendQuestion(p);
    else if (p.state === "result") sendResult(p);
    else if (p.state === "finished") sendFinished(p);
  } else if (H.phase === "done") {
    sendEnd(p);
  }
  sync();
}

function onClose(conn) {
  const p = H.players.get(conn.playerKey);
  if (p && p.conn === conn) {
    p.online = false;
    sync();
    checkAllFinished();
  }
}

// ---------- Bộ đề riêng cho từng người ----------
// Mỗi người: thứ tự câu hỏi khác nhau + thứ tự đáp án A/B/C/D khác nhau -> khó nhắc bài nhau
function buildDeck() {
  return shuffle(QUESTIONS).map(item => {
    const opts = shuffle(item.options.map((text, idx) => ({ text, ok: idx === item.answer })));
    return { q: item.q, options: opts.map(o => o.text), answer: opts.findIndex(o => o.ok), explain: item.explain };
  });
}
function myQ(p) {
  if (!p.deck) p.deck = buildDeck();
  return p.deck[p.qIndex];
}

// ---------- Trận đấu ----------
function startGame() {
  H.questions = QUESTIONS; // chỉ dùng để biết tổng số câu
  H.players.forEach((p, k) => { if (!p.online) H.players.delete(k); });
  H.players.forEach(resetPlayer);
  H.phase = "playing";
  H.startedAt = Date.now();
  clearTimeout(H.endTimer);
  $("host-feed").innerHTML = "";
  $("live-board").innerHTML = "";
  rowEls.clear();
  lastOrderKey = "";
  $("live-sub").textContent = `Phòng ${H.code} · ${H.questions.length} câu · mỗi người tự làm theo tốc độ riêng`;
  showScreen("game");
  broadcast({ t: "start" });
  H.players.forEach(serveNext);
  clearInterval(H.tickId);
  H.tickId = setInterval(hostTick, 500);
  sync();
}

function serveNext(p) {
  if (p.state === "question" || p.state === "finished") return;
  p.canSkill = false;
  p.qIndex++;
  if (p.qIndex >= H.questions.length) return finishPlayer(p);
  const now = Date.now();
  p.state = "question";
  p.qDeadline = now + ROUND_TIME * 1000;
  p.answer = null;
  p.result = null;
  p.earned = 0;
  p.doubleActive = false;
  p.lockedUntil = 0;
  if (p.pendingJam) {
    p.lockedUntil = now + JAM_TIME * 1000;
    p.jammedBy = p.pendingJam;
    p.pendingJam = null;
  }
  sendQuestion(p);
  sync();
}

function sendQuestion(p) {
  const q = myQ(p);
  const now = Date.now();
  send(p, {
    t: "question",
    qi: p.qIndex, total: H.questions.length,
    q: q.q, options: q.options,
    ms: Math.max(0, p.qDeadline - now),
    lockedMs: Math.max(0, p.lockedUntil - now),
    jammedBy: p.jammedBy ? brief(p.jammedBy) : null
  });
}

function onNext(p) {
  if (p.state === "result" || p.state === "idle") serveNext(p);
}

function onAnswer(p, msg) {
  if (p.state !== "question" || msg.qi !== p.qIndex) return;
  const now = Date.now();
  const idx = Number(msg.idx);
  if (idx >= 0 && now < p.lockedUntil) {
    send(p, { t: "locked", ms: p.lockedUntil - now, by: p.jammedBy ? brief(p.jammedBy) : null });
    return;
  }
  resolveAnswer(p, idx >= 0 && idx < 4 ? idx : -1, now);
}

function resolveAnswer(p, idx, now) {
  const q = myQ(p);
  const inTime = now <= p.qDeadline + GRACE_MS;
  p.answer = idx >= 0 ? idx : null;
  if (idx >= 0 && inTime && idx === q.answer) {
    const secLeft = Math.max(0, Math.ceil((p.qDeadline - now) / 1000));
    p.streak++;
    p.maxStreak = Math.max(p.maxStreak, p.streak);
    p.correct++;
    let earned = 500 + secLeft * 15 + (p.streak - 1) * 50;
    p.earned = earned;
    p.score += earned;
    p.result = "correct";
    p.canSkill = true;
  } else {
    p.streak = 0;
    p.earned = 0;
    p.result = idx >= 0 && inTime ? "wrong" : "timeout";
    p.canSkill = false;
  }
  p.state = "result";
  sendResult(p);
  sync();
}

function sendResult(p) {
  const q = myQ(p);
  send(p, {
    t: "result",
    qi: p.qIndex,
    answer: q.answer,
    answerText: q.options[q.answer],
    explain: q.explain,
    myAnswer: p.answer,
    result: p.result,
    earned: p.earned,
    canSkill: p.canSkill,
    hasShield: p.shield,
    last: p.qIndex >= H.questions.length - 1
  });
}

// ---------- Chiêu ----------
function onSkill(p, msg) {
  if (p.state !== "result" || msg.qi !== p.qIndex || !p.canSkill) return;
  const skill = msg.skill;
  if (!SKILLS[skill]) return;
  let target = null;
  if (skill !== "shield") {
    target = [...H.players.values()].find(x => x.id === msg.target);
    if (!target || target === p) return;
    if (skill === "jam" && target.state === "finished") return;
  }
  p.canSkill = false;
  useSkill(p, skill, target);
  send(p, { t: "skillDone" });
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
    sfx.jam();
    const now = Date.now();
    if (target.state === "question") {
      // đang làm câu -> khoá ngay
      // không cộng dồn: bị nhiều người nhiễu cùng lúc cũng chỉ khoá tối đa JAM_TIME
      target.lockedUntil = Math.max(target.lockedUntil, now + JAM_TIME * 1000);
      target.jammedBy = actor;
      send(target, { t: "locked", ms: target.lockedUntil - now, by: brief(actor) });
      hostLog({ kind: "jam", a: brief(actor), t: brief(target) });
    } else {
      target.pendingJam = actor;
      hostLog({ kind: "jamNext", a: brief(actor), t: brief(target) });
    }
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
  while (feed.children.length > 10) feed.lastChild.remove();
}

// ---------- Hoàn thành ----------
function finishPlayer(p) {
  p.state = "finished";
  p.qIndex = H.questions.length;
  p.canSkill = false;
  hostLog({ kind: "finish", a: brief(p), total: H.questions.length, score: p.score });
  sendFinished(p);
  sync();
  checkAllFinished();
}

function sendFinished(p) {
  send(p, { t: "finished", score: p.score, correct: p.correct, maxStreak: p.maxStreak, total: H.questions.length });
}

function checkAllFinished() {
  if (H.phase !== "playing") return;
  const online = [...H.players.values()].filter(p => p.online);
  if (online.length && online.every(p => p.state === "finished")) {
    clearTimeout(H.endTimer);
    H.endTimer = setTimeout(() => {
      const still = [...H.players.values()].filter(p => p.online);
      if (still.every(p => p.state === "finished")) endGame();
    }, 2500);
  }
}

function endGame() {
  if (H.phase === "done") return;
  clearInterval(H.tickId);
  clearTimeout(H.endTimer);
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
    top: rk.slice(0, 3).map(pub)
  });
}

// ---------- Đồng hồ máy chủ: chấm hết giờ + vẽ lại ----------
function hostTick() {
  if (H.phase !== "playing") return;
  const now = Date.now();
  H.players.forEach(p => {
    if (p.state === "question" && now > p.qDeadline + GRACE_MS) resolveAnswer(p, -1, now);
  });
  const s = Math.floor((now - H.startedAt) / 1000);
  $("elapsed").textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  renderBoard();
}

// ---------- Vẽ màn hình ----------
function renderHost() {
  if (H.phase === "lobby") return renderLobby();
  if (H.phase === "playing") renderBoard();
}

function renderLobby() {
  const list = [...H.players.values()];
  $("player-count").textContent = list.filter(p => p.online).length;
  $("start-btn").disabled = !list.some(p => p.online);
  $("lobby-players").innerHTML = list.length
    ? list.map(p => `<div class="lobby-chip ${p.online ? "" : "offline"}"><span>${p.avatar}</span>${escapeHtml(p.name)}</div>`).join("")
    : `<div class="empty-note">Chưa có ai vào phòng...</div>`;
}

const rowEls = new Map(); // id -> { li, lastScore }

let lastOrderKey = "";

function setText(el, cache, key, val) {
  if (cache[key] !== val) { cache[key] = val; el.textContent = val; }
}

function renderBoard() {
  const board = $("live-board");
  const rk = ranking();
  const TOP = 10; // màn chiếu chỉ hiện top 10
  const total = H.questions.length;
  const now = Date.now();
  const top = rk.slice(0, TOP);

  const all = [...H.players.values()];
  $("finished-count").textContent = `${all.filter(p => p.state === "finished").length}/${all.filter(p => p.online || p.state === "finished").length}`;

  // tạo dòng cho người mới lọt top
  top.forEach(p => {
    if (rowEls.has(p.id)) return;
    const li = document.createElement("li");
    li.className = "lb-row";
    li.innerHTML = `
      <span class="lr-rank"></span>
      <span class="lr-ava">${p.avatar}</span>
      <span class="lr-main">
        <span class="lr-name">${escapeHtml(p.name)}</span>
        <span class="lr-prog"><span class="lr-bar"><span class="lr-fill"></span></span><span class="lr-q"></span></span>
      </span>
      <span class="lr-icons"></span>
      <span class="lr-score"></span>`;
    rowEls.set(p.id, {
      li, cache: {},
      rank: li.querySelector(".lr-rank"), fill: li.querySelector(".lr-fill"),
      q: li.querySelector(".lr-q"), icons: li.querySelector(".lr-icons"), score: li.querySelector(".lr-score"),
      shown: p.score, target: p.score
    });
  });

  // chỉ sắp xếp lại DOM khi thứ hạng top 10 thực sự đổi
  const orderKey = top.map(p => p.id).join(",");
  if (orderKey !== lastOrderKey) {
    lastOrderKey = orderKey;
    const oldPos = new Map();
    rowEls.forEach((r, id) => { if (r.li.isConnected) oldPos.set(id, r.li.getBoundingClientRect().top); });
    const inTop = new Set(top.map(p => p.id));
    rowEls.forEach((r, id) => { if (!inTop.has(id) && r.li.isConnected) r.li.remove(); });
    top.forEach(p => board.appendChild(rowEls.get(p.id).li));
    let more = $("lb-more");
    if (rk.length > TOP) {
      if (!more) { more = document.createElement("li"); more.id = "lb-more"; more.className = "lb-more"; }
      board.appendChild(more);
    } else if (more) more.remove();
    // trượt mượt tới vị trí mới
    top.forEach(p => {
      const r = rowEls.get(p.id);
      const old = oldPos.get(p.id);
      if (old == null) return;
      const dy = old - r.li.getBoundingClientRect().top;
      if (Math.abs(dy) > 2) {
        r.li.animate([{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }],
          { duration: 500, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      }
    });
  }
  const more = $("lb-more");
  if (more) setText(more, more, "_t", `... và ${rk.length - TOP} người khác đang chiến đấu`);

  top.forEach((p, i) => {
    const r = rowEls.get(p.id);
    const li = r.li;
    const jammedNow = p.state === "question" && now < p.lockedUntil;
    li.classList.toggle("lead", i === 0 && p.score > 0);
    li.classList.toggle("offline", !p.online && p.state !== "finished");
    li.classList.toggle("done", p.state === "finished");
    li.classList.toggle("jammed", jammedNow);
    setText(r.rank, r.cache, "rank", i === 0 && p.score > 0 ? "👑" : `#${i + 1}`);
    const w = `${(progress(p) / total) * 100}%`;
    if (r.cache.w !== w) { r.cache.w = w; r.fill.style.width = w; }
    setText(r.q, r.cache, "q", p.state === "finished" ? "🏁 Xong" : `Câu ${Math.min(p.qIndex + 1, total)}/${total}`);
    setText(r.icons, r.cache, "icons", [
      p.shield ? "🛡️" : "",
      jammedNow ? "🌀" : p.pendingJam ? "⏳🌀" : "",
      p.streak >= 3 ? `🔥${p.streak}` : ""
    ].filter(Boolean).join(" "));
    if (p.score !== r.target) tweenScore(r, p.score);
    else if (!r.tween) setText(r.score, r.cache, "score", fmt(p.score));
  });
}

// Điểm chạy thẳng trong dòng (xanh khi cộng, đỏ khi bị trừ)
function tweenScore(r, to) {
  const from = r.shown;
  r.target = to;
  r.score.classList.toggle("up", to > from);
  r.score.classList.toggle("down", to < from);
  const start = performance.now();
  const dur = 700;
  const id = {};
  r.tween = id;
  const step = t => {
    if (r.tween !== id) return;
    const k = Math.min(1, (t - start) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    r.shown = Math.round(from + (to - from) * e);
    setText(r.score, r.cache, "score", fmt(r.shown));
    if (k < 1) requestAnimationFrame(step);
    else {
      r.tween = null;
      setTimeout(() => { if (!r.tween) r.score.classList.remove("up", "down"); }, 500);
    }
  };
  requestAnimationFrame(step);
}

// ---------- Nút bấm ----------
$("start-btn").addEventListener("click", () => {
  if (audioCtx.state === "suspended") audioCtx.resume();
  startGame();
});
$("end-btn").addEventListener("click", () => {
  if (H.phase !== "playing") return;
  const notDone = [...H.players.values()].filter(p => p.online && p.state !== "finished").length;
  if (notDone && !confirm(`Còn ${notDone} người chưa làm xong. Kết thúc trận và trao giải luôn?`)) return;
  endGame();
});
$("restart-btn").addEventListener("click", () => {
  H.phase = "lobby";
  H.players.forEach((p, k) => { if (!p.online) H.players.delete(k); });
  H.players.forEach(resetPlayer);
  broadcast({ t: "lobby" });
  showScreen("lobby");
  renderLobby();
});
window.addEventListener("beforeunload", e => {
  if (H.phase === "playing") { e.preventDefault(); e.returnValue = ""; }
});

createRoom();
