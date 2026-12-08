
// ================== CẤU HÌNH ==================
const QUESTION_TIME = 20;      // giây mỗi câu
const JAM_TIME = 5;            // giây bị khoá khi dính "Làm nhiễu"
const STEAL_RATE = 0.15;       // giật 15% điểm đối thủ
const STEAL_MIN = 200;         // tối thiểu giật được 200đ (nếu đối thủ có đủ)
const BOT_TARGET_PLAYER = 0.45; // xác suất bot nhắm vào người chơi
const STORAGE_KEY = "p2p_lending_leaderboard_v1";

// Đối thủ máy, mỗi người một tính cách
const BOT_POOL = [
  { name: "Cá Mập Vốn",     avatar: "🦈", acc: 0.72, speed: [3, 9],  style: "aggressive" },
  { name: "Bà Chủ Hụi",     avatar: "👵", acc: 0.65, speed: [4, 12], style: "sneaky" },
  { name: "Ông Ngân Hàng",  avatar: "🏦", acc: 0.70, speed: [6, 14], style: "defensive" },
  { name: "Shark Lãi Kép",  avatar: "🤑", acc: 0.60, speed: [2, 8],  style: "aggressive" },
  { name: "Kế Toán Trưởng", avatar: "🧮", acc: 0.78, speed: [7, 15], style: "defensive" }
];

const STYLE_WEIGHTS = {
  aggressive: { steal: 0.6, jam: 0.25, shield: 0.15 },
  sneaky:     { steal: 0.3, jam: 0.5,  shield: 0.2 },
  defensive:  { steal: 0.35, jam: 0.2, shield: 0.45 }
};

const SKILLS = {
  steal:  { icon: "🗡️", name: "Giật điểm" },
  shield: { icon: "🛡️", name: "Khiên" },
  jam:    { icon: "🌀", name: "Làm nhiễu" }
};

let profile = { name: "", avatar: "🦊" };
let game = null;
let tickId = null;

const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function weightedPick(weights) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  if (!entries.length) return null;
  let r = Math.random() * entries.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of entries) { if ((r -= w) <= 0) return k; }
  return entries[entries.length - 1][0];
}
const me = () => game.players[0];

// ================== ÂM THANH (Web Audio) ==================
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playTone(freq, type, duration, delay = 0, vol = 0.12, slideTo = null) {
  try {
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + duration);
  } catch (e) {}
}
function sfxCorrect() {
  playTone(523.25, "sine", 0.15, 0);
  playTone(659.25, "sine", 0.15, 0.08);
  playTone(783.99, "triangle", 0.25, 0.16);
}
function sfxWrong() {
  playTone(220, "sawtooth", 0.2, 0);
  playTone(175, "sawtooth", 0.3, 0.14);
}
function sfxWin() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, "triangle", 0.25, i * 0.1));
}
function sfxSteal() {
  playTone(1318, "square", 0.08, 0, 0.06);
  playTone(1760, "square", 0.18, 0.07, 0.06);
}
function sfxShield() {
  playTone(880, "triangle", 0.12, 0, 0.12);
  playTone(1320, "triangle", 0.3, 0.05, 0.08);
}
function sfxJam() {
  playTone(600, "sawtooth", 0.5, 0, 0.07, 120);
  playTone(300, "square", 0.5, 0.05, 0.04, 900);
}
function sfxOuch() {
  playTone(160, "square", 0.25, 0, 0.1, 80);
}

// ================== MÀN HÌNH ==================
const screens = {
  login: $("login-screen"),
  quiz: $("quiz-screen"),
  result: $("result-screen")
};
function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove("active"));
  screens[name].classList.add("active");
}

document.querySelectorAll(".avatar-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".avatar-btn").forEach(b => b.classList.remove("selected"));
    btn.classList.add("selected");
    profile.avatar = btn.dataset.avatar;
  });
});

// ================== BẢNG XẾP HẠNG ==================
function getLeaderboard() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}
function saveScore(name, avatar, score, correct) {
  const lb = getLeaderboard();
  lb.push({
    name, avatar, score, correct,
    date: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
  });
  lb.sort((a, b) => b.score - a.score || b.correct - a.correct);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(lb.slice(0, 15)));
}
function renderLeaderboard(ulElement) {
  const lb = getLeaderboard();
  if (lb.length === 0) {
    ulElement.innerHTML = `<li class="lb-item" style="justify-content:center;color:#94a3b8;">Chưa có người chơi nào. Hãy là người đầu tiên!</li>`;
    return;
  }
  const medals = ["🥇", "🥈", "🥉"];
  ulElement.innerHTML = lb.map((item, idx) => {
    const rankClass = idx < 3 ? `top-${idx + 1}` : "";
    const rankLabel = idx < 3 ? medals[idx] : `#${idx + 1}`;
    return `
      <li class="lb-item ${rankClass}">
        <span class="lb-left">
          <span>${rankLabel}</span>
          <span>${item.avatar}</span>
          <span>${escapeHtml(item.name)}</span>
          <small style="color:#94a3b8;font-weight:400;">(${item.correct}/${QUESTIONS.length})</small>
        </span>
        <span class="lb-score">${item.score} đ</span>
      </li>
    `;
  }).join("");
}
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}
$("clear-lb-btn").addEventListener("click", () => {
  if (confirm("Xóa toàn bộ bảng xếp hạng trên máy này?")) {
    localStorage.removeItem(STORAGE_KEY);
    renderLeaderboard($("login-lb-list"));
  }
});

// Xáo trộn đáp án cho mỗi ván
function prepareQuestions() {
  return QUESTIONS.map(item => {
    const indexed = shuffle(item.options.map((text, idx) => ({ text, isCorrect: idx === item.answer })));
    return {
      q: item.q,
      options: indexed.map(o => o.text),
      answer: indexed.findIndex(o => o.isCorrect),
      explain: item.explain
    };
  });
}

// ================== KHỞI TẠO VÁN ==================
function makePlayer(base, isBot) {
  return {
    ...base,
    isBot,
    score: 0, streak: 0, maxStreak: 0, correct: 0,
    shield: false,
    lockedUntil: 0, jammedBy: null, pendingJam: null,
    answered: false, answerAt: 0, result: null, skillDone: false,
    el: null
  };
}

function newGame() {
  const bots = shuffle(BOT_POOL.filter(b => b.avatar !== profile.avatar)).slice(0, 3);
  game = {
    questions: prepareQuestions(),
    index: 0,
    players: [
      makePlayer({ id: "me", name: profile.name, avatar: profile.avatar }, false),
      ...bots.map((b, i) => makePlayer({ id: "bot" + i, ...b }, true))
    ],
    used5050: false,
    usedDouble: false,
    doubleActive: false,
    phase: "idle",
    round: 0,
    startTime: 0,
    endTime: 0,
    pendingSkill: null,
    pendingBotSkills: 0,
    events: []
  };

  $("hud-avatar").textContent = profile.avatar;
  $("hud-name").textContent = profile.name;
  $("event-feed").innerHTML = "";
  buildArena();
  showScreen("quiz");
  logEvent(`⚔️ Trận đấu bắt đầu! Đối thủ: ${game.players.slice(1).map(tag).join(", ")}`);
  loadQuestion();
}

$("login-form").addEventListener("submit", e => {
  e.preventDefault();
  const nameInput = $("player-name").value.trim();
  if (!nameInput) return;
  profile.name = nameInput;
  newGame();
});

// ================== ĐẤU TRƯỜNG (thẻ người chơi) ==================
function buildArena() {
  const arena = $("arena");
  arena.innerHTML = "";
  game.players.forEach(p => {
    const card = document.createElement("div");
    card.className = "pcard" + (p.isBot ? "" : " me");
    card.innerHTML = `
      <div class="pc-rank"></div>
      <div class="pc-avatar">${p.avatar}<span class="pc-shield">🛡️</span></div>
      <div class="pc-name">${escapeHtml(p.isBot ? p.name : "Bạn")}</div>
      <div class="pc-score">0</div>
      <div class="pc-status"></div>
    `;
    card.addEventListener("click", () => {
      if (game.pendingSkill && p.isBot) applyMySkill(game.pendingSkill, p);
    });
    arena.appendChild(card);
    p.el = {
      card,
      rank: card.querySelector(".pc-rank"),
      score: card.querySelector(".pc-score"),
      status: card.querySelector(".pc-status")
    };
  });
  renderArena();
}

function renderArena(now = performance.now()) {
  if (!game) return;
  const sorted = [...game.players].sort((a, b) => b.score - a.score);
  game.players.forEach(p => {
    const rank = sorted.indexOf(p);
    p.el.card.style.order = rank;
    p.el.rank.textContent = rank === 0 && p.score > 0 ? "👑" : `#${rank + 1}`;
    p.el.score.textContent = p.score.toLocaleString("vi-VN");
    p.el.card.classList.toggle("has-shield", p.shield);
    p.el.card.classList.toggle("targetable", !!game.pendingSkill && p.isBot);

    const jammed = game.phase === "question" && !p.answered && now < p.lockedUntil;
    p.el.card.classList.toggle("jammed", jammed);

    let status;
    if (jammed) status = `🌀 ${Math.ceil((p.lockedUntil - now) / 1000)}s`;
    else if (game.phase !== "question" && game.phase !== "review") status = "";
    else if (!p.answered) status = p.isBot ? "🤔 nghĩ..." : "🎯 lượt bạn";
    else if (p.result === "correct") status = "✅ Đúng";
    else if (p.result === "wrong") status = "❌ Sai";
    else status = "⌛ Hết giờ";
    if (p.pendingJam) status += " · 🌀 câu sau";
    p.el.status.textContent = status;
  });
}

function floatText(p, text, cls) {
  const s = document.createElement("span");
  s.className = `float-text ${cls}`;
  s.textContent = text;
  p.el.card.appendChild(s);
  s.addEventListener("animationend", () => s.remove());
}

function flashCard(p, cls) {
  const c = p.el.card;
  c.classList.remove(cls);
  void c.offsetWidth;
  c.classList.add(cls);
  setTimeout(() => c.classList.remove(cls), 700);
}

function flyCoin(from, to, emoji = "💰") {
  const a = from.el.card.getBoundingClientRect();
  const b = to.el.card.getBoundingClientRect();
  const coin = document.createElement("div");
  coin.className = "fly-coin";
  coin.textContent = emoji;
  coin.style.left = `${a.left + a.width / 2}px`;
  coin.style.top = `${a.top + a.height / 2}px`;
  document.body.appendChild(coin);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const anim = coin.animate(
    [
      { transform: "translate(-50%,-50%) scale(0.6)", opacity: 1 },
      { transform: `translate(calc(-50% + ${dx / 2}px), calc(-50% + ${dy / 2 - 50}px)) scale(1.6)`, opacity: 1, offset: 0.5 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.8)`, opacity: 0.9 }
    ],
    { duration: 700, easing: "ease-in-out" }
  );
  anim.onfinish = () => coin.remove();
}

function tag(p) {
  return `${p.avatar} <b>${escapeHtml(p.isBot ? p.name : "Bạn")}</b>`;
}

function logEvent(html, tone = "") {
  const feed = $("event-feed");
  const ev = document.createElement("div");
  ev.className = `ev ${tone}`;
  ev.innerHTML = html;
  feed.prepend(ev);
  while (feed.children.length > 3) feed.lastChild.remove();
}

// ================== VÒNG CÂU HỎI ==================
function updateHUD() {
  $("hud-score").textContent = me().score.toLocaleString("vi-VN");
  $("hud-streak").textContent = me().streak;
}

function loadQuestion() {
  clearInterval(tickId);
  game.round++;
  game.phase = "question";
  game.doubleActive = false;
  game.pendingSkill = null;
  const now = performance.now();
  game.startTime = now;
  game.endTime = now + QUESTION_TIME * 1000;

  game.players.forEach(p => {
    p.answered = false;
    p.result = null;
    p.skillDone = false;
    p.lockedUntil = 0;
    if (p.pendingJam) {
      p.lockedUntil = now + JAM_TIME * 1000;
      p.jammedBy = p.pendingJam;
      p.pendingJam = null;
    }
    if (p.isBot) {
      p.answerAt = now + rand(p.speed[0], p.speed[1]) * 1000;
      if (p.lockedUntil) p.answerAt = Math.max(p.answerAt, p.lockedUntil + rand(300, 1500));
    }
  });

  if (me().lockedUntil) {
    sfxJam();
    shakeScreen();
  }

  const btnDouble = $("btn-double");
  btnDouble.classList.remove("active-power");
  btnDouble.disabled = game.usedDouble;
  $("btn-5050").disabled = game.used5050;

  const qObj = game.questions[game.index];
  $("question-counter").textContent = `Câu ${game.index + 1} / ${game.questions.length}`;
  $("question-text").textContent = qObj.q;

  $("feedback-banner").classList.add("hidden");
  hideSkillPanel();

  const grid = $("options-grid");
  const letters = ["A", "B", "C", "D"];
  grid.innerHTML = qObj.options.map((opt, idx) => `
    <button type="button" class="option-btn" data-idx="${idx}">
      <span class="opt-letter">${letters[idx]}</span>
      <span>${escapeHtml(opt)}</span>
    </button>
  `).join("");
  grid.querySelectorAll(".option-btn").forEach(btn => {
    btn.addEventListener("click", () => handleAnswer(Number(btn.dataset.idx)));
  });

  updateHUD();
  renderArena(now);
  tickId = setInterval(tick, 100);
  tick();
}

function tick() {
  if (!game || game.phase !== "question") return;
  const now = performance.now();
  const msLeft = Math.max(0, game.endTime - now);
  const sec = Math.ceil(msLeft / 1000);
  $("timer-text").textContent = `⏱️ ${sec}s`;
  $("timer-fill").style.width = `${(msLeft / (QUESTION_TIME * 1000)) * 100}%`;
  $("timer-text").classList.toggle("urgent", sec <= 5 && !me().answered);

  updateJamOverlay(now);

  game.players.forEach(p => {
    if (p.isBot && !p.answered && now >= p.answerAt && now < game.endTime) botAnswer(p, now);
  });

  if (msLeft <= 0) {
    if (!me().answered) handleAnswer(-1);
    game.players.forEach(p => {
      if (p.isBot && !p.answered) {
        p.answered = true;
        p.result = "timeout";
        p.streak = 0;
        p.skillDone = true;
      }
    });
  }

  renderArena(now);
  checkRoundEnd();
}

function updateJamOverlay(now) {
  const p = me();
  const overlay = $("jam-overlay");
  const grid = $("options-grid");
  if (game.phase === "question" && !p.answered && now < p.lockedUntil) {
    overlay.classList.remove("hidden");
    grid.classList.add("jammed");
    $("jam-text").innerHTML = `${tag(p.jammedBy)} đang làm nhiễu bạn!`;
    $("jam-count").textContent = Math.ceil((p.lockedUntil - now) / 1000);
  } else {
    overlay.classList.add("hidden");
    grid.classList.remove("jammed");
  }
}

function shakeScreen() {
  const el = screens.quiz;
  el.classList.remove("shake");
  void el.offsetWidth;
  el.classList.add("shake");
}

function calcPoints(secLeft, streak) {
  return 500 + secLeft * 15 + (streak - 1) * 50;
}

// ================== NGƯỜI CHƠI TRẢ LỜI ==================
function handleAnswer(selectedIdx) {
  const p = me();
  if (!game || game.phase !== "question" || p.answered) return;
  const now = performance.now();
  if (selectedIdx >= 0 && now < p.lockedUntil) return; // đang bị nhiễu

  p.answered = true;
  updateJamOverlay(now);

  const qObj = game.questions[game.index];
  const optionBtns = document.querySelectorAll(".option-btn");
  optionBtns.forEach(b => (b.disabled = true));
  optionBtns[qObj.answer].classList.add("correct");
  const isCorrect = selectedIdx === qObj.answer;
  const secLeft = Math.ceil(Math.max(0, game.endTime - now) / 1000);
  const feedbackMsg = $("feedback-msg");

  if (isCorrect) {
    sfxCorrect();
    p.result = "correct";
    p.correct++;
    p.streak++;
    p.maxStreak = Math.max(p.maxStreak, p.streak);
    let earned = calcPoints(secLeft, p.streak);
    if (game.doubleActive) earned *= 2;
    p.score += earned;
    floatText(p, `+${earned}`, "gain");
    feedbackMsg.innerHTML = `<strong style="color:#4ade80;">Chính xác! +${earned} điểm</strong><br><small style="color:#cbd5e1;">${qObj.explain}</small>`;
    showSkillPanel();
  } else {
    sfxWrong();
    p.result = selectedIdx === -1 ? "timeout" : "wrong";
    p.streak = 0;
    p.skillDone = true;
    if (selectedIdx >= 0) optionBtns[selectedIdx].classList.add("wrong");
    const reason = selectedIdx === -1 ? "Hết giờ mất rồi!" : "Chưa chính xác!";
    feedbackMsg.innerHTML = `<strong style="color:#f87171;">${reason} Không có chiêu cho câu này 😢</strong><br><small style="color:#cbd5e1;">${qObj.explain}</small>`;
    fastForwardBots();
  }

  const nextBtn = $("next-btn");
  nextBtn.disabled = true;
  nextBtn.textContent = "⏳ Chờ đối thủ...";
  $("feedback-banner").classList.remove("hidden");
  updateHUD();
  renderArena(now);
  checkRoundEnd();
}

// Sau khi bạn xong lượt, bot còn lại trả lời nhanh hơn cho đỡ phải chờ
function fastForwardBots() {
  const now = performance.now();
  game.players.forEach(p => {
    if (p.isBot && !p.answered) {
      p.answerAt = Math.min(p.answerAt, now + rand(500, 2000));
      if (p.lockedUntil > now) p.answerAt = Math.max(p.answerAt, p.lockedUntil + rand(200, 900));
    }
  });
}

// ================== CHỌN CHIÊU (người chơi) ==================
function showSkillPanel() {
  const panel = $("skill-panel");
  panel.classList.remove("hidden");
  $("target-picker").classList.add("hidden");
  panel.querySelectorAll(".skill-btn").forEach(b => {
    b.classList.remove("chosen");
    b.disabled = b.dataset.skill === "shield" && me().shield;
  });
  panel.querySelector('[data-skill="shield"] small').textContent = me().shield ? "Đang có khiên" : "Chặn 1 đòn";
}

function hideSkillPanel() {
  $("skill-panel").classList.add("hidden");
  game.pendingSkill = null;
}

document.querySelectorAll(".skill-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    if (!game || me().skillDone) return;
    const skill = btn.dataset.skill;
    if (skill === "shield") {
      applyMySkill("shield", null);
      return;
    }
    game.pendingSkill = skill;
    document.querySelectorAll(".skill-btn").forEach(b => b.classList.toggle("chosen", b === btn));
    $("target-title").textContent = skill === "steal"
      ? "🗡️ Giật điểm của ai? (chạm vào thẻ trên đấu trường cũng được)"
      : "🌀 Làm nhiễu ai?";
    $("target-list").innerHTML = game.players.filter(p => p.isBot).map(p => `
      <button type="button" class="target-btn" data-id="${p.id}">
        <span class="t-ava">${p.avatar}</span>
        <span class="t-name">${escapeHtml(p.name)}${p.shield ? " 🛡️" : ""}</span>
        <span class="t-score">${p.score.toLocaleString("vi-VN")}đ</span>
        ${skill === "steal" ? `<span class="t-gain">+${stealAmount(p)}</span>` : ""}
      </button>
    `).join("");
    $("target-list").querySelectorAll(".target-btn").forEach(tb => {
      tb.addEventListener("click", () => {
        const target = game.players.find(p => p.id === tb.dataset.id);
        applyMySkill(game.pendingSkill, target);
      });
    });
    $("target-picker").classList.remove("hidden");
    renderArena();
  });
});

$("skip-skill-btn").addEventListener("click", () => {
  if (!game || me().skillDone) return;
  finishMySkill();
});

function applyMySkill(skill, target) {
  if (me().skillDone) return;
  useSkill(me(), skill, target);
  finishMySkill();
}

function finishMySkill() {
  me().skillDone = true;
  hideSkillPanel();
  fastForwardBots();
  renderArena();
  checkRoundEnd();
}

// ================== BOT ==================
function botAnswer(bot, now) {
  bot.answered = true;
  const secLeft = Math.ceil(Math.max(0, game.endTime - now) / 1000);
  if (Math.random() < bot.acc) {
    bot.result = "correct";
    bot.correct++;
    bot.streak++;
    bot.maxStreak = Math.max(bot.maxStreak, bot.streak);
    const earned = calcPoints(secLeft, bot.streak);
    bot.score += earned;
    floatText(bot, `+${earned}`, "gain");
    // tung chiêu sau một nhịp cho kịch tính
    game.pendingBotSkills++;
    const round = game.round;
    setTimeout(() => {
      if (!game || game.round !== round) return;
      game.pendingBotSkills--;
      botUseSkill(bot);
      checkRoundEnd();
    }, rand(400, 900));
  } else {
    bot.result = "wrong";
    bot.streak = 0;
  }
  bot.skillDone = true;
}

function botUseSkill(bot) {
  const others = game.players.filter(p => p !== bot);
  const w = { ...STYLE_WEIGHTS[bot.style] };
  if (bot.shield) w.shield = 0;
  if (others.every(p => p.score <= 0)) w.steal = 0;
  const skill = weightedPick(w);
  if (!skill) return;
  if (skill === "shield") return useSkill(bot, "shield");

  let target;
  if (Math.random() < BOT_TARGET_PLAYER) {
    target = me();
  } else if (skill === "steal") {
    target = others.reduce((a, c) => (c.score > a.score ? c : a)); // nhắm kẻ dẫn đầu
  } else {
    const stillThinking = others.filter(p => !p.answered);
    target = pick(stillThinking.length ? stillThinking : others);
  }
  useSkill(bot, skill, target);
}

// ================== HIỆU ỨNG CHIÊU ==================
function stealAmount(target) {
  return Math.min(target.score, Math.max(STEAL_MIN, Math.round(target.score * STEAL_RATE)));
}

function toneFor(actor, target) {
  if (!actor.isBot) return "good";
  if (target && !target.isBot) return "bad";
  return "";
}

function useSkill(actor, skill, target) {
  if (skill === "shield") {
    actor.shield = true;
    sfxShield();
    floatText(actor, "🛡️ ON", "info");
    logEvent(`${tag(actor)} bật 🛡️ <b>Khiên</b>`, toneFor(actor));
    renderArena();
    return;
  }

  if (target.shield) {
    target.shield = false;
    sfxShield();
    flashCard(target, "blocked");
    floatText(target, "CHẶN!", "block");
    logEvent(`${tag(target)} 🛡️ chặn đứng ${SKILLS[skill].icon} của ${tag(actor)}!`, target.isBot ? (actor.isBot ? "" : "bad") : "good");
    renderArena();
    return;
  }

  if (skill === "steal") {
    const amt = stealAmount(target);
    if (amt <= 0) {
      logEvent(`${tag(actor)} định 🗡️ giật điểm ${tag(target)} nhưng... ví trống trơn 😂`);
      return;
    }
    target.score -= amt;
    actor.score += amt;
    sfxSteal();
    if (!target.isBot) { sfxOuch(); shakeScreen(); }
    flashCard(target, "hit");
    flyCoin(target, actor);
    floatText(target, `-${amt}`, "loss");
    setTimeout(() => floatText(actor, `+${amt}`, "gain"), 550);
    logEvent(`${tag(actor)} 🗡️ giật <b>${amt}đ</b> của ${tag(target)}`, toneFor(actor, target));
  }

  if (skill === "jam") {
    const now = performance.now();
    sfxJam();
    flashCard(target, "hit");
    flyCoin(actor, target, "🌀");
    if (game.phase === "question" && !target.answered && now < game.endTime) {
      target.lockedUntil = now + JAM_TIME * 1000;
      target.jammedBy = actor;
      if (target.isBot) target.answerAt = Math.max(target.answerAt, target.lockedUntil + rand(200, 1200));
      else shakeScreen();
      logEvent(`${tag(actor)} 🌀 làm nhiễu ${tag(target)} — khoá ${JAM_TIME}s!`, toneFor(actor, target));
    } else {
      target.pendingJam = actor;
      logEvent(`${tag(actor)} 🌀 gài nhiễu ${tag(target)} — dính ${JAM_TIME}s ở câu sau!`, toneFor(actor, target));
    }
  }

  updateHUD();
  renderArena();
}

// ================== KẾT THÚC VÒNG ==================
function checkRoundEnd() {
  if (!game || game.phase !== "question") return;
  const p = me();
  if (!(p.answered && p.skillDone)) return;
  if (game.players.some(x => x.isBot && !x.answered)) return;
  if (game.pendingBotSkills > 0) return;
  endRound();
}

function endRound() {
  game.phase = "review";
  clearInterval(tickId);
  updateJamOverlay(performance.now());
  $("timer-text").classList.remove("urgent");
  const nextBtn = $("next-btn");
  nextBtn.disabled = false;
  nextBtn.textContent = game.index === game.questions.length - 1 ? "Xem Kết Quả 🏆" : "Câu tiếp theo ➔";
  renderArena();
}

// ================== LIFELINES ==================
$("btn-5050").addEventListener("click", () => {
  if (!game || game.used5050 || me().answered) return;
  game.used5050 = true;
  $("btn-5050").disabled = true;
  const qObj = game.questions[game.index];
  const toHide = shuffle([0, 1, 2, 3].filter(i => i !== qObj.answer)).slice(0, 2);
  document.querySelectorAll(".option-btn").forEach(optBtn => {
    if (toHide.includes(Number(optBtn.dataset.idx))) optBtn.classList.add("eliminated");
  });
});

$("btn-double").addEventListener("click", () => {
  if (!game || game.usedDouble || me().answered) return;
  game.usedDouble = true;
  game.doubleActive = true;
  const btn = $("btn-double");
  btn.disabled = true;
  btn.classList.add("active-power");
});

$("next-btn").addEventListener("click", () => {
  if (!game || game.phase !== "review") return;
  game.index++;
  if (game.index < game.questions.length) loadQuestion();
  else finishGame();
});

// ================== KẾT QUẢ ==================
function finishGame() {
  clearInterval(tickId);
  game.phase = "done";
  sfxWin();
  const p = me();
  saveScore(profile.name, profile.avatar, p.score, p.correct);

  const ranking = [...game.players].sort((a, b) => b.score - a.score);
  const myRank = ranking.indexOf(p) + 1;
  const medals = ["🥇", "🥈", "🥉", "4️⃣"];
  $("final-ranking").innerHTML = ranking.map((x, i) => `
    <li class="fr-item ${x.isBot ? "" : "me"} ${i === 0 ? "first" : ""}">
      <span class="fr-left"><span>${medals[i]}</span><span>${x.avatar}</span><span>${escapeHtml(x.isBot ? x.name : x.name + " (Bạn)")}</span></span>
      <span class="fr-score">${x.score.toLocaleString("vi-VN")} đ</span>
    </li>
  `).join("");

  $("final-score").textContent = p.score.toLocaleString("vi-VN");
  $("final-correct").textContent = `${p.correct}/${game.questions.length}`;
  $("final-streak").textContent = `${p.maxStreak}🔥`;

  const titles = [
    ["👑", "Vô Địch Đấu Trường!"],
    ["🥈", "Á Quân Sát Nút!"],
    ["🥉", "Top 3 Rồi Đó!"],
    ["😵", "Bị Đối Thủ Vùi Dập..."]
  ];
  const [trophy, title] = titles[myRank - 1];
  $("result-trophy").textContent = trophy;
  $("result-title").textContent = title;
  $("result-subtitle").textContent = `${profile.avatar} ${profile.name} xếp hạng #${myRank} / ${game.players.length} trong đấu trường Unit 4!`;

  renderLeaderboard($("result-lb-list"));
  showScreen("result");
  if (myRank === 1) launchConfetti();
}

$("play-again-btn").addEventListener("click", newGame);

$("switch-player-btn").addEventListener("click", () => {
  clearInterval(tickId);
  game = null;
  $("player-name").value = "";
  renderLeaderboard($("login-lb-list"));
  showScreen("login");
});

// ================== CONFETTI ==================
function launchConfetti() {
  const canvas = $("confetti-canvas");
  const ctx = canvas.getContext("2d");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const colors = ["#38bdf8", "#ec4899", "#facc15", "#4ade80", "#a855f7"];
  const pieces = Array.from({ length: 90 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height - canvas.height,
    r: Math.random() * 6 + 4,
    color: colors[Math.floor(Math.random() * colors.length)],
    vy: Math.random() * 3 + 2,
    vx: Math.random() * 2 - 1
  }));
  let frame = 0;
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces.forEach(p => {
      p.y += p.vy;
      p.x += p.vx;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.r, p.r * 1.4);
    });
    frame++;
    if (frame < 140) requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  draw();
}

renderLeaderboard($("login-lb-list"));
