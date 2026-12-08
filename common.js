// ===== Dùng chung cho host.html & play.html =====
const ROOM_PREFIX = "p2parena-v1-";
const PEER_OPTS = { debug: 1 };

const ROUND_TIME = 20;   // giây trả lời mỗi câu
const JAM_TIME = 10;     // giây bị khoá khi dính Làm nhiễu
const STEAL_RATE = 0.15; // giật 15% điểm
const STEAL_MIN = 200;   // tối thiểu 200đ (nếu đối thủ có đủ)

const SKILLS = {
  steal:  { icon: "🗡️", name: "Giật điểm" },
  shield: { icon: "🛡️", name: "Khiên" },
  jam:    { icon: "🌀", name: "Làm nhiễu" }
};

const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const fmt = n => Number(n).toLocaleString("vi-VN");
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}
function stealAmount(score) {
  return Math.min(score, Math.max(STEAL_MIN, Math.round(score * STEAL_RATE)));
}

// Câu chữ cho sự kiện tung chiêu. meId = id người đang xem (để hiện "Bạn")
function eventText(ev, meId) {
  const nm = p => `${p.avatar} <b>${escapeHtml(p.id === meId ? "Bạn" : p.name)}</b>`;
  const A = ev.a && nm(ev.a);
  const T = ev.t && nm(ev.t);
  switch (ev.kind) {
    case "shield":  return `${A} bật 🛡️ <b>Khiên</b>`;
    case "steal":   return `${A} 🗡️ giật <b>${fmt(ev.amt)}đ</b> của ${T}`;
    case "jam":     return `${A} 🌀 làm nhiễu ${T} — khoá ${JAM_TIME}s! <i class="leu">Lêu lêu 😝</i>`;
    case "jamNext": return `${A} 🌀 gài nhiễu ${T} — dính ${JAM_TIME}s ở câu tới! <i class="leu">Lêu lêu 😜</i>`;
    case "finish":  return `🏁 ${A} đã hoàn thành ${ev.total} câu với <b>${fmt(ev.score)}đ</b>!`;
    case "blocked": return `${T} 🛡️ chặn đứng ${SKILLS[ev.skill].icon} của ${A}!`;
    case "empty":   return `${A} định 🗡️ giật ${T} nhưng... ví trống trơn 😂`;
    case "info":    return ev.text;
  }
  return "";
}
function eventTone(ev, meId) {
  if (!meId) return ev.kind === "blocked" ? "block" : ev.kind === "jamNext" ? "jam" : ev.kind;
  const aMe = ev.a && ev.a.id === meId;
  const tMe = ev.t && ev.t.id === meId;
  if (ev.kind === "blocked") return tMe ? "good" : aMe ? "bad" : "";
  if (aMe) return "good";
  if (tMe) return "bad";
  return "";
}

// ===== Âm thanh (Web Audio, không cần file) =====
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
const sfx = {
  correct() { playTone(523.25, "sine", 0.15, 0); playTone(659.25, "sine", 0.15, 0.08); playTone(783.99, "triangle", 0.25, 0.16); },
  wrong()   { playTone(220, "sawtooth", 0.2, 0); playTone(175, "sawtooth", 0.3, 0.14); },
  win()     { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, "triangle", 0.25, i * 0.1)); },
  steal()   { playTone(1318, "square", 0.08, 0, 0.06); playTone(1760, "square", 0.18, 0.07, 0.06); },
  shield()  { playTone(880, "triangle", 0.12, 0, 0.12); playTone(1320, "triangle", 0.3, 0.05, 0.08); },
  jam()     { playTone(600, "sawtooth", 0.5, 0, 0.07, 120); playTone(300, "square", 0.5, 0.05, 0.04, 900); },
  ouch()    { playTone(160, "square", 0.25, 0, 0.1, 80); },
  tick()    { playTone(1000, "sine", 0.05, 0, 0.05); },
  join()    { playTone(660, "sine", 0.1, 0, 0.06); playTone(990, "sine", 0.12, 0.06, 0.06); }
};

function shake(el) {
  el.classList.remove("shake");
  void el.offsetWidth;
  el.classList.add("shake");
}

function launchConfetti() {
  const canvas = $("confetti-canvas");
  const ctx = canvas.getContext("2d");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const colors = ["#38bdf8", "#ec4899", "#facc15", "#4ade80", "#a855f7"];
  const pieces = Array.from({ length: 120 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height - canvas.height,
    r: Math.random() * 6 + 4,
    color: pick(colors),
    vy: Math.random() * 3 + 2,
    vx: Math.random() * 2 - 1
  }));
  let frame = 0;
  (function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces.forEach(p => {
      p.y += p.vy;
      p.x += p.vx;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.r, p.r * 1.4);
    });
    if (++frame < 180) requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  })();
}
