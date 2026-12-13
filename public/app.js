'use strict';
(function () {
const E = window.MafiaEngine, B = window.MafiaBots;
const STANDALONE = !!window.MAFIA_STANDALONE;
const $app = document.getElementById('app'), $overlay = document.getElementById('overlay'), $toast = document.getElementById('toast');

/* ---------- أدوات ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('mafia.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('mafia.' + k, JSON.stringify(v)); } catch (e) { /* التخزين مقفل */ } }
};
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;   // للرسومات الثابتة فقط، لا يمر منه نص لاعب
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter(x => x != null && x !== false));
  return el;
}
const fill = (el, ...kids) => el.replaceChildren(...kids.flat(3).filter(x => x != null && x !== false));
let toastTimer;
function toast(text) {
  $toast.textContent = text; $toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $toast.hidden = true; }, 3200);
}

/* ---------- الرسومات ---------- */
const AV = [
  // [لون الخلفية، البشرة، غطاء الرأس، لون الغطاء، إضافة]
  ['#6b3d3d','#c8956b','shemagh','#e9e4d8','beard'], ['#2f5d62','#e0b18a','hijab','#1f2a44',''],
  ['#394a7a','#b98260','shemagh','#c8414b',''], ['#6a4a73','#e6bc98','hijab','#8c3b4a',''],
  ['#4d6140','#cf9d75','cap','#22324a','glasses'], ['#7a5630','#d9a67e','long','#241712',''],
  ['#28404f','#c28e68','fedora','#15161d',''], ['#5b3a55','#e3b592','hijab','#c9b27c','glasses'],
  ['#52525e','#b5805c','shemagh','#c8414b','mustache'], ['#35596b','#e8c09c','bob','#3b2418',''],
  ['#7a2e36','#d2a079','fedora','#2b2230','mustache'], ['#223a33','#c99570','hood','#30384f','glasses']
];
function avatarSvg(i) {
  const [bg, skin, hat, c, extra] = AV[i % AV.length];
  let back = '', top = '', front = '';
  if (hat === 'shemagh') { back = `<path d="M22 44Q20 12 50 12T78 44L86 82H66L68 40H32L34 82H14Z" fill="${c}"/>`; top = `<path d="M29 35Q50 20 71 35L70 27Q50 8 30 27Z" fill="${c}"/><path d="M28 27Q50 16 72 27" stroke="#111" stroke-width="5" fill="none"/>`; }
  if (hat === 'hijab') { back = `<path d="M20 90Q14 12 50 12T80 90Z" fill="${c}"/>`; top = `<path d="M30 42Q32 24 50 23T70 42Q70 18 50 17T30 42Z" fill="${c}"/>`; }
  if (hat === 'cap') top = `<path d="M29 36Q30 16 50 16T71 36Z" fill="${c}"/><path d="M27 36H80V41H27Z" fill="${c}"/>`;
  if (hat === 'fedora') top = `<path d="M33 33L37 13Q50 20 63 13L67 33Z" fill="${c}"/><ellipse cx="50" cy="34" rx="32" ry="5.5" fill="${c}"/><path d="M34 28H66" stroke="#d8a54a" stroke-width="3"/>`;
  if (hat === 'long') { back = `<path d="M24 84Q18 16 50 16T76 84Z" fill="${c}"/>`; top = `<path d="M31 42Q50 38 62 26Q66 36 70 42Q70 20 50 19T31 42Z" fill="${c}"/>`; }
  if (hat === 'bob') { back = `<path d="M25 66Q20 16 50 16T75 66Z" fill="${c}"/>`; top = `<path d="M31 40H69Q68 19 50 19T31 40Z" fill="${c}"/>`; }
  if (hat === 'hood') { back = `<path d="M19 92Q14 10 50 10T81 92Z" fill="${c}"/>`; }
  if (extra === 'beard') front = `<path d="M33 52Q36 76 50 76T67 52Q60 62 50 60T33 52Z" fill="#d8d5cf"/><path d="M42 61Q50 57 58 61" stroke="#8d8a85" stroke-width="3" fill="none"/>`;
  if (extra === 'mustache') front = `<path d="M38 60Q50 52 62 60Q50 57 38 60Z" fill="#1c130d" stroke="#1c130d" stroke-width="2"/>`;
  if (extra === 'glasses') front = `<g fill="none" stroke="#111" stroke-width="2.4"><circle cx="41" cy="45" r="7"/><circle cx="59" cy="45" r="7"/><path d="M48 45h4"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/>${back}<path d="M16 100Q20 74 50 74T84 100Z" fill="${c}" opacity=".9"/><path d="M42 62h16v16q-8 7-16 0Z" fill="${skin}"/><ellipse cx="50" cy="46" rx="20" ry="23" fill="${skin}"/><circle cx="41" cy="45" r="2.6" fill="#1a1210"/><circle cx="59" cy="45" r="2.6" fill="#1a1210"/><path d="M43 62Q50 66 57 62" stroke="#7a3d33" stroke-width="2.4" fill="none" stroke-linecap="round"/>${front}${top}</svg>`;
}
const avatarUrl = a => /^a:/.test(a) ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(avatarSvg(+a.slice(2))) : a;
const ava = a => h('img', { class: 'ava', src: avatarUrl(a), alt: '' });

const ROLES = {
  mafia: { name: 'مافيا', desc: 'اختاروا ضحية كل ليلة، ولا تنكشفون بالنهار.',
    art: '<path d="M30 46l8-30q22 10 44 0l8 30z" fill="currentColor"/><ellipse cx="60" cy="48" rx="50" ry="8" fill="currentColor"/><path d="M36 56h48v10q-4 30-24 34-20-4-24-34z" fill="#05070c" stroke="currentColor" stroke-width="2"/><path d="M42 68l13 4-12 4zM78 68l-13 4 12 4z" fill="currentColor"/><path d="M24 118q10-20 30-18l6 12 6-12q20-2 30 18z" fill="currentColor" opacity=".8"/>' },
  doctor: { name: 'الدكتور', desc: 'احمِ شخصاً كل ليلة. إذا كان هو الهدف ينجو.',
    art: '<path d="M42 40v-10q0-8 8-8h20q8 0 8 8v10" fill="none" stroke="currentColor" stroke-width="7"/><rect x="16" y="38" width="88" height="68" rx="14" fill="none" stroke="currentColor" stroke-width="5"/><path d="M24 74h22l7-18 13 34 8-16h22" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' },
  shayeb: { name: 'الشايب', desc: 'اسأل عن لاعب كل ليلة وتعرف سراً إذا كان مافيا.',
    art: '<path d="M22 60q-4-48 34-48t34 48l8 46H76l2-52H34l2 52H14z" fill="#e9e4d8"/><path d="M30 30q26-14 52 0" stroke="#111" stroke-width="7" fill="none"/><ellipse cx="56" cy="54" rx="22" ry="25" fill="#c8956b"/><path d="M34 62q4 44 22 46 18-2 22-46-12 14-22 10-10 4-22-10z" fill="#f4f2ee"/><path d="M42 48h10M62 48h10" stroke="#eee" stroke-width="4"/><circle cx="47" cy="55" r="2.5"/><circle cx="66" cy="55" r="2.5"/><circle cx="88" cy="82" r="17" fill="#7f9cf033" stroke="currentColor" stroke-width="5"/><path d="M100 94l13 16" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>' },
  citizen: { name: 'مواطن', desc: 'ما عندك قدرة خاصة. سلاحك الملاحظة والنقاش والتصويت.',
    art: '<path d="M14 58L60 20l46 38" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M26 54v52h68V54" fill="none" stroke="currentColor" stroke-width="5"/><rect x="48" y="70" width="24" height="36" fill="currentColor"/><circle cx="60" cy="48" r="8" fill="currentColor"/>' }
};
const roleArt = r => h('span', { style: 'display:contents', html: `<svg viewBox="0 0 120 124">${ROLES[r].art}</svg>` });
const ICON = {
  play: '<svg viewBox="0 0 48 48" fill="currentColor"><circle cx="17" cy="16" r="7"/><circle cx="33" cy="19" r="5.5"/><path d="M5 40q0-14 12-14t12 14zM30 40q0-9-3-12 14-5 16 12z"/></svg>',
  key: '<svg viewBox="0 0 48 48" fill="none" stroke="#d8a54a" stroke-width="4" stroke-linecap="round"><circle cx="17" cy="24" r="9"/><path d="M26 24h17M37 24v8M43 24v6"/></svg>',
  cpu: '<svg viewBox="0 0 48 48" fill="none" stroke="#d8a54a" stroke-width="3.5"><rect x="12" y="12" width="24" height="24" rx="5"/><path d="M19 4v8M29 4v8M19 36v8M29 36v8M4 19h8M4 29h8M36 19h8M36 29h8"/><circle cx="20" cy="22" r="2"/><circle cx="28" cy="22" r="2"/><path d="M19 29h10"/></svg>'
};

/* ---------- الأصوات (تتولد بالمتصفح) ---------- */
let audio, muted = store.get('muted', false);
document.addEventListener('pointerdown', () => {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) { audio = null; }
});
function tone(freq, dur, type, vol, delay, slide) {
  if (!audio || muted) return;
  const t = audio.currentTime + (delay || 0), o = audio.createOscillator(), g = audio.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur + 0.05);
}
const SFX = {
  card: () => { tone(220, .25, 'triangle', .1); tone(440, .5, 'triangle', .08, .12); },
  night: () => { tone(110, 2.2, 'sine', .18, 0, 82); tone(165, 2, 'sine', .08, .2, 123); },
  turn: () => { tone(660, .18, 'triangle', .12); tone(880, .3, 'triangle', .1, .15); },
  dawn: () => [523, 659, 784].forEach((f, i) => tone(f, .9, 'sine', .09, i * .14)),
  death: () => { tone(160, .9, 'sawtooth', .1, 0, 45); tone(80, 1.1, 'sine', .25, .05, 40); },
  vote: () => tone(300, .15, 'square', .07),
  msg: () => tone(900, .07, 'sine', .04),
  tick: () => tone(1200, .05, 'square', .05),
  win: () => [392, 523, 659, 784].forEach((f, i) => tone(f, .6, 'triangle', .12, i * .16))
};

/* ---------- الملف الشخصي ---------- */
const profile = Object.assign({ name: '', avatar: 'a:' + Math.floor(Math.random() * 12), token: null }, store.get('profile', {}));
const saveProfile = () => store.set('profile', profile);
const myName = () => profile.name || 'المحقق';

/* ---------- اللعب المحلي ضد الكمبيوتر ---------- */
const local = {
  game: null, driver: null, opts: { size: 7, discussion: 90, role: 'random' },
  start() {
    this.stop();
    const { size, discussion, role } = this.opts;
    const bots = B.CAST.filter(c => c.name !== myName()).sort(() => Math.random() - .5).slice(0, size - 1);
    const players = [{ id: 'me', name: myName(), avatar: profile.avatar },
      ...bots.map((c, i) => ({ id: 'b' + i, name: c.name, avatar: c.avatar, bot: true, personality: c.style }))];
    this.game = new E.Game({ players, settings: Object.assign(E.clampSettings({ size, discussion }), { speed: window.MAFIA_SPEED || 1 }),
      onUpdate: () => { this.driver.onUpdate(); this.push(); } });
    this.driver = new B.BotDriver(this.game);
    if (role !== 'random') {   // تدريب: اختر دورك
      const me = this.game.get('me'), other = this.game.players.find(p => p.role === role);
      if (other && me.role !== role) [me.role, other.role] = [other.role, me.role];
    }
    this.game.start();
  },
  push() { if (this.game) onState({ type: 'state', you: 'me', room: null, game: this.game.viewFor('me') }, 'local'); },
  stop() { if (this.game) { this.game.stop(); this.driver.stop(); this.game = null; } }
};

/* ---------- الاتصال بالسيرفر ---------- */
const net = {
  stream: null, pid: null, connecting: null,
  async post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await r.json();
    if (r.status === 401) { this.close(); }
    return data;
  },
  async hello() {
    const d = await this.post('api/hello', { token: profile.token, name: myName(), avatar: profile.avatar });
    if (!d.token) throw new Error('hello');
    profile.token = d.token; this.pid = d.pid; saveProfile();
  },
  connect() {
    if (this.stream) return Promise.resolve();
    if (this.connecting) return this.connecting;
    this.connecting = this.hello().then(() => {
      this.stream = new EventSource('api/events?token=' + profile.token);
      this.stream.onmessage = e => onState(JSON.parse(e.data), 'net');
      this.stream.onopen = () => { $toast.hidden = true; };
      this.stream.onerror = () => {
        toast('انقطع الاتصال. نحاول من جديد…');
        if (this.stream && this.stream.readyState === 2) { this.close(); setTimeout(() => this.connect().catch(() => {}), 2000); }
      };
    }).finally(() => { this.connecting = null; });
    return this.connecting;
  },
  close() { if (this.stream) this.stream.close(); this.stream = null; },
  async cmd(cmd, extra) {
    try {
      await this.connect();
      const d = await this.post('api/cmd', Object.assign({ token: profile.token, cmd }, extra));
      if (d.error) toast(d.error);
      return !d.error;
    } catch (e) { toast('ما قدرنا نوصل للسيرفر. تأكد إنه شغال وجرب من جديد.'); return false; }
  }
};

/* ---------- الحالة العامة ---------- */
let mode = null;      // local | net
let screen = 'home';
let state = null, deadline = 0, ui = {};

function act(kind, target) {
  if (mode === 'local') local.game.action('me', kind, target);
  else net.cmd('action', { kind, target });
}
function chat(text) {
  if (mode === 'local') local.game.say('me', text);
  else net.cmd('chat', { text });
}
function mood(m) { document.body.dataset.mood = m; }
function closeOverlay() { $overlay.hidden = true; $overlay.replaceChildren(); ui.overlay = null; }
function openOverlay(key, ...kids) { ui.overlay = key; fill($overlay, h('div', { class: 'sheet' }, kids)); $overlay.hidden = false; }

function onState(msg, from) {
  if (msg.type === 'notice') return toast(msg.text);
  if (from !== mode) {
    /* رجوع لاعب انقطع: إذا عنده غرفة مفتوحة نرجعه لها */
    if (from === 'net' && msg.room && screen === 'home') mode = 'net'; else return;
  }
  const prev = state;
  state = msg;
  if (msg.game) { deadline = Date.now() + msg.game.left; renderGame(prev && prev.game); }
  else if (msg.room) renderLobby();
  else if (screen === 'game' || screen === 'lobby') goHome();
}

/* ---------- الشاشات ---------- */
function show(name, ...kids) {
  screen = name; ui = {}; closeOverlay(); mood('home');
  fill($app, ...kids); window.scrollTo(0, 0);
}
function goHome() {
  local.stop(); mode = null; state = null;
  const item = (cls, icon, title, sub, fn) => h('button', { class: cls, onclick: fn },
    h('span', { html: ICON[icon] }), h('span', {}, h('strong', {}, title), h('small', {}, sub)));
  show('home', h('div', { class: 'stack' },
    h('div', { class: 'row between' },
      h('button', { class: 'me-chip', onclick: showProfile }, ava(profile.avatar), h('span', {}, myName(), h('br'), h('small', { class: 'dim' }, 'تعديل الملف'))),
      soundButton()),
    h('header', { class: 'hero' }, h('h1', {}, 'مافيا'), h('p', { class: 'dim' }, 'المدينة تنام، والمافيا تختار. مين بينكم يكذب؟')),
    h('nav', { class: 'menu' },
      item('primary', 'play', 'العب أونلاين', 'ندوّر لك لاعبين', () => online(showQuick)),
      item('', 'key', 'غرفة لعب خاصة', 'أنشئ غرفة أو ادخل بكود', () => online(showPrivate)),
      item('', 'cpu', 'سولو', 'العب لحالك ضد الكمبيوتر', showSolo)),
    h('footer', { class: 'credit' }, h('a', { href: 'https://x.com/dr_soppy', target: '_blank', rel: 'noopener', dir: 'ltr' }, 'X : dr_soppy'))));
}
function soundButton() {
  const b = h('button', { class: 'ghost', onclick: () => { muted = !muted; store.set('muted', muted); b.textContent = muted ? 'الصوت: مطفي' : 'الصوت: شغال'; } }, muted ? 'الصوت: مطفي' : 'الصوت: شغال');
  return b;
}
const back = () => h('button', { class: 'ghost', onclick: goHome }, '→ رجوع');
const page = (title, ...kids) => h('div', { class: 'stack narrow' }, h('div', { class: 'row between' }, h('h2', {}, title), back()), h('div', { class: 'panel stack' }, kids));

function chips(options, value, onPick, label) {
  const box = h('div', { class: 'chips', role: 'group', 'aria-label': label });
  const draw = v => fill(box, options.map(([val, text]) => h('button', { type: 'button', 'aria-pressed': String(val === v), onclick: () => { draw(val); onPick(val); } }, text)));
  draw(value);
  return box;
}
const SIZES = [5, 6, 7, 8, 9].map(n => [n, String(n)]);
const TALK = [[60, 'دقيقة'], [90, 'دقيقة ونص'], [120, 'دقيقتين'], [180, '٣ دقايق']];

function showProfile() {
  let avatar = profile.avatar;
  const name = h('input', { id: 'nick', maxlength: 16, value: profile.name, placeholder: 'اسمك في اللعبة' });
  const grid = h('div', { class: 'avatars' });
  const draw = () => {
    const list = AV.map((_, i) => 'a:' + i);
    if (avatar.startsWith('data:')) list.unshift(avatar);
    fill(grid, list.map((a, i) => h('button', { type: 'button', 'aria-label': 'صورة ' + (i + 1), 'aria-pressed': String(a === avatar), onclick: () => { avatar = a; draw(); } }, ava(a))));
  };
  draw();
  const file = h('input', { id: 'photo', type: 'file', accept: 'image/*', onchange: () => {
    const f = file.files[0]; if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 96;
        const s = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 96, 96);
        avatar = c.toDataURL('image/jpeg', .82); draw();
      };
      img.onerror = () => toast('ما قدرنا نقرأ الصورة. جرب صورة JPG أو PNG.');
      img.src = reader.result;
    };
    reader.readAsDataURL(f);
  } });
  show('profile', page('ملفك الشخصي',
    h('label', { class: 'field' }, 'الاسم', name),
    h('div', { class: 'stack' }, h('span', { class: 'dim' }, 'اختر شخصيتك'), grid),
    h('label', { class: 'field' }, 'أو ارفع صورتك', file),
    h('button', { class: 'primary', onclick: async () => {
      const nick = name.value.replace(/[<>]/g, '').trim().slice(0, 16);
      if (E.censor(nick) !== nick) return toast('هذا الاسم ما ينفع. اختر اسم ثاني.');
      profile.name = nick; profile.avatar = avatar; saveProfile();
      if (!STANDALONE && profile.token) { try { await net.hello(); } catch (e) { /* نحفظ محلياً */ } }
      goHome(); toast('انحفظ ملفك');
    } }, 'حفظ')));
}

async function online(next) {
  if (STANDALONE) {
    openOverlay('offline', h('div', { class: 'panel stack' }, h('h3', {}, 'اللعب الأونلاين يحتاج السيرفر'),
      h('p', { class: 'dim' }, 'هذي نسخة السولو. اللعب الجماعي والغرف الخاصة يشتغلون لما تشغّل ملفات اللعبة على سيرفر (الخطوات في ملف README).'),
      h('button', { class: 'primary', onclick: () => { closeOverlay(); showSolo(); } }, 'العب سولو'),
      h('button', { onclick: closeOverlay }, 'إغلاق')));
    return;
  }
  local.stop(); mode = 'net';
  try { await net.connect(); next(); }
  catch (e) { mode = null; toast('ما قدرنا نوصل للسيرفر. جرب بعد شوي.'); }
}
function showQuick() {
  let size = 7;
  show('quick', page('العب أونلاين',
    h('p', { class: 'dim' }, 'اختر حجم الطاولة، ونجمعك مع لاعبين يبون نفس العدد.'),
    chips(SIZES, size, v => { size = v; }, 'عدد اللاعبين'),
    h('button', { class: 'primary', onclick: () => net.cmd('quick', { size }) }, 'دوّر لي لعبة')));
}
function showPrivate() {
  const settings = { size: 7, discussion: 90, fillBots: false };
  const code = h('input', { id: 'code', maxlength: 6, placeholder: 'مثال: K7PQ2M', autocomplete: 'off', dir: 'ltr', style: 'text-transform:uppercase;text-align:center;letter-spacing:.2em' });
  const join = e => { e.preventDefault(); net.cmd('join', { code: code.value }); };
  show('private', h('div', { class: 'stack narrow' },
    h('div', { class: 'row between' }, h('h2', {}, 'غرفة لعب خاصة'), back()),
    h('form', { class: 'panel stack', onsubmit: join }, h('label', { class: 'field' }, 'عندك كود؟', code), h('button', { class: 'primary', type: 'submit' }, 'ادخل الغرفة')),
    h('div', { class: 'panel stack' }, h('h3', {}, 'أو أنشئ غرفتك'),
      chips(SIZES, settings.size, v => { settings.size = v; }, 'عدد اللاعبين'),
      h('button', { onclick: () => net.cmd('create', { settings }) }, 'أنشئ غرفة'))));
}
function showSolo() {
  const o = local.opts;
  show('solo', page('سولو',
    h('div', { class: 'stack' }, h('span', { class: 'dim' }, 'عدد اللاعبين (أنت منهم)'), chips(SIZES, o.size, v => { o.size = v; }, 'عدد اللاعبين')),
    h('div', { class: 'stack' }, h('span', { class: 'dim' }, 'مدة النقاش'), chips(TALK, o.discussion, v => { o.discussion = v; }, 'مدة النقاش')),
    h('div', { class: 'stack' }, h('span', { class: 'dim' }, 'دورك (للتدريب)'),
      chips([['random', 'عشوائي'], ['citizen', 'مواطن'], ['mafia', 'مافيا'], ['doctor', 'دكتور'], ['shayeb', 'شايب']], o.role, v => { o.role = v; }, 'دورك')),
    h('button', { class: 'primary', onclick: () => { mode = 'local'; local.start(); } }, 'ابدأ اللعبة')));
}

/* ---------- الطاولة الدائرية ---------- */
/* مقعدي دائماً تحت، والباقين حول الطاولة بالترتيب */
function seatAt(el, i, n) {
  const a = Math.PI / 2 + i * 2 * Math.PI / n;
  el.style.setProperty('--c', Math.cos(a).toFixed(4));
  el.style.setProperty('--s', Math.sin(a).toFixed(4));
  return el;
}
const fromMe = (list, id) => { const i = Math.max(0, list.findIndex(p => p && p.id === id)); return list.slice(i).concat(list.slice(0, i)); };

/* ---------- غرفة الانتظار ---------- */
function renderLobby() {
  const { room, you } = state;
  const host = room.host === you, isPrivate = room.type === 'private', s = room.settings;
  if (screen !== 'lobby') show('lobby');
  if (ui.overlay !== 'kick') closeOverlay();
  mood('home');
  const set = patch => net.cmd('settings', { settings: patch });
  const chairs = Array.from({ length: s.size }, (_, i) => room.members[i] || null);
  const seats = fromMe(chairs, you).map((m, i) => seatAt(m
    ? h('div', { class: 'seat' }, ava(m.avatar), h('span', { class: 'nm' }, m.name),
      m.id === you ? h('span', { class: 'tag gold' }, 'أنت') : m.id === room.host ? h('span', { class: 'tag' }, 'صاحب الغرفة') : null,
      isPrivate && host && m.id !== you && h('button', { class: 'kick', 'aria-label': 'طرد ' + m.name, onclick: () => confirmKick(m) }, 'طرد'))
    : h('div', { class: 'seat empty' }, h('span', { class: 'ava' }), h('span', { class: 'nm' }, s.fillBots ? 'فاضي' : 'ننتظر…')), i, s.size));
  const table = h('div', { class: 'table', 'data-n': s.size }, h('div', { class: 'felt' }),
    h('div', { class: 'center' }, h('div', { class: 'brand' }, 'مافيا'),
      isPrivate && h('div', { class: 'code' }, room.code),
      h('p', { class: 'dim' }, `${room.members.length} من ${s.size}`)), seats);
  const settingsBlock = isPrivate && h('div', { class: 'panel stack' }, h('h3', {}, 'إعدادات الغرفة'),
    host ? [
      h('span', { class: 'dim' }, 'عدد اللاعبين'), chips(SIZES, s.size, v => set({ size: v }), 'عدد اللاعبين'),
      h('span', { class: 'dim' }, 'مدة النقاش'), chips(TALK, s.discussion, v => set({ discussion: v }), 'مدة النقاش'),
      h('span', { class: 'dim' }, 'مدة التصويت'), chips([[20, '٢٠ ث'], [30, '٣٠ ث'], [45, '٤٥ ث']], s.voteTime, v => set({ voteTime: v }), 'مدة التصويت'),
      h('span', { class: 'dim' }, 'عند التعادل'), chips([['revote', 'إعادة تصويت'], ['skip', 'ما يطلع أحد']], s.tieRule, v => set({ tieRule: v }), 'عند التعادل'),
      ...[['doctorRepeat', 'الدكتور يقدر يحمي نفس الشخص ليلتين ورا بعض'], ['fillBots', 'أكمل المقاعد الفاضية بالكمبيوتر']].map(([k, text]) =>
        h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'set-' + k, checked: s[k], onchange: e => set({ [k]: e.target.checked }) }), text))
    ] : h('p', { class: 'dim' }, `${s.size} لاعبين، نقاش ${s.discussion} ثانية. صاحب الغرفة يغيّر الإعدادات ويبدأ.`));
  const ready = s.fillBots || room.members.length === s.size;
  const mine = room.members.find(m => m.id === you);
  fill($app, h('div', { class: 'stack narrow' },
    h('div', { class: 'row between' }, h('h2', {}, isPrivate ? 'غرفتك الخاصة' : 'نجمع اللاعبين'), h('button', { class: 'ghost', onclick: async () => { await net.cmd('leave'); goHome(); } }, 'مغادرة')),
    table,
    h('div', { class: 'panel stack' },
      isPrivate && h('button', { onclick: () => { navigator.clipboard ? navigator.clipboard.writeText(room.code).then(() => toast('انتسخ الكود'), () => toast('حدد الكود وانسخه')) : toast('حدد الكود وانسخه'); } }, 'انسخ الكود وأرسله لأصحابك'),
      isPrivate ? (host ? h('button', { class: 'primary', disabled: !ready, onclick: () => net.cmd('start') }, ready ? 'ابدأ اللعبة' : `باقي ${s.size - room.members.length}`) : h('p', { class: 'dim' }, 'ننتظر صاحب الغرفة يبدأ.'))
        : h('button', { disabled: mine.wantsFill, onclick: () => net.cmd('fill') }, mine.wantsFill ? 'ننتظر موافقة الباقين' : 'لا تنتظر: كمّل بالكمبيوتر')),
    settingsBlock));
}

/* ---------- اللعبة ---------- */
const PHASES = {
  reveal: ['توزيع البطاقات', 'شوف بطاقتك ولا توريها أحد'],
  mafia: ['الليل: دور المافيا', 'المدينة نايمة'],
  shayeb: ['الليل: دور الشايب', 'المدينة نايمة'],
  doctor: ['الليل: دور الدكتور', 'المدينة نايمة'],
  dawn: ['طلع الصبح', 'نتيجة الليلة'],
  discussion: ['النقاش', 'تكلموا، اتهموا، دافعوا'],
  vote: ['التصويت السري', 'مين تشك إنه مافيا؟'],
  result: ['نتيجة التصويت', ''],
  over: ['انتهت اللعبة', '']
};
const NIGHT = ['reveal', 'mafia', 'shayeb', 'doctor'];

function buildGame() {
  show('game');
  ui.title = h('h2'); ui.sub = h('p', { class: 'dim' }); ui.num = h('b');
  ui.timer = h('div', { class: 'timer', role: 'timer' }, h('span', { style: 'display:contents', html: '<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="26"/><circle class="run" cx="30" cy="30" r="26" stroke-dasharray="163.4"/></svg>' }), ui.num);
  ui.action = h('div', { class: 'action' }); ui.msg = h('div', { class: 'msg-center' }); ui.skip = h('button', { type: 'button', class: 'skip', hidden: true, onclick: () => act('ready') });
  ui.log = h('div', { class: 'log', 'aria-live': 'polite' });
  ui.input = h('input', { id: 'say', maxlength: 200, autocomplete: 'off', placeholder: 'اكتب رأيك…' });
  ui.send = h('button', { class: 'primary', type: 'submit' }, 'إرسال');
  ui.quick = h('div', { class: 'quick' });
  const form = h('form', { class: 'send', onsubmit: e => { e.preventDefault(); if (ui.input.value.trim()) { chat(ui.input.value); ui.input.value = ''; } } }, ui.input, ui.send);
  ui.center = h('div', { class: 'center', 'aria-live': 'polite' }, ui.msg, ui.action);
  ui.table = h('div', { class: 'table' }, h('div', { class: 'felt' }), ui.center);
  fill($app, h('div', { class: 'room' },
    h('div', { class: 'topbar' }, ui.timer, h('div', { class: 'grow' }, ui.title, ui.sub),
      h('button', { class: 'ghost', onclick: () => showCard(false) }, 'بطاقتي'),
      ui.kick = h('button', { class: 'ghost', hidden: true, onclick: chooseKick }, 'طرد'),
      h('button', { class: 'ghost', onclick: confirmLeave }, 'خروج')),
    ui.table,
    h('section', { class: 'talk', 'aria-label': 'الكلام' }, ui.skip, ui.quick, form),
    h('details', { class: 'panel history' }, h('summary', {}, 'سجل الكلام'), ui.log)));
  ui.seats = []; ui.queue = []; ui.current = null; ui.until = 0; ui.started = false;
  ui.seen = new Set(); ui.phaseSeq = null; ui.selected = null;
}
function confirmKick(p) {
  openOverlay('kick', h('div', { class: 'panel stack' }, h('h3', {}, `تطرد ${p.name}؟`),
    h('p', { class: 'dim' }, 'ما يقدر يرجع لهذي الغرفة.'),
    h('button', { class: 'danger', onclick: async () => { closeOverlay(); await net.cmd('kick', { target: p.id }); } }, 'اطرده'),
    h('button', { onclick: closeOverlay }, 'إلغاء')));
}
function chooseKick() {
  const g = state.game;
  const list = g.players.filter(p => !p.bot && p.id !== g.me.id && state.room.members.some(m => m.id === p.id));
  openOverlay('kick', h('div', { class: 'panel stack' }, h('h3', {}, 'مين تبي تطرد؟'),
    list.length ? h('div', { class: 'chips' }, list.map(p => h('button', { onclick: () => confirmKick(p) }, p.name))) : h('p', { class: 'dim' }, 'ما فيه لاعبين غيرك.'),
    h('button', { onclick: closeOverlay }, 'إلغاء')));
}
const canKick = () => mode === 'net' && state.room && state.room.type === 'private' && state.room.host === state.you;
function confirmLeave() {
  openOverlay('leave', h('div', { class: 'panel stack' }, h('h3', {}, 'تطلع من اللعبة؟'),
    h('p', { class: 'dim' }, mode === 'net' ? 'الكمبيوتر بيكمل مكانك.' : 'هذي الجولة بتنتهي.'),
    h('button', { class: 'danger', onclick: async () => { if (mode === 'net') await net.cmd('leave'); goHome(); } }, 'اطلع'),
    h('button', { onclick: closeOverlay }, 'أكمل اللعب')));
}
function showCard(first) {
  const g = state.game, me = g.me, r = ROLES[me.role];
  const mates = me.role === 'mafia' ? g.players.filter(p => p.role === 'mafia' && p.id !== me.id) : [];
  openOverlay(first ? 'reveal' : 'card',
    h('p', { class: 'dim' }, 'بطاقتك السرية'),
    h('div', { class: 'card3d' }, h('div', { class: 'inner' },
      h('div', { class: 'face r-' + me.role }, roleArt(me.role), h('h2', {}, r.name), h('p', {}, r.desc)),
      h('div', { class: 'face back' }, h('h2', {}, 'مافيا')))),
    mates.length > 0 && h('p', { class: 'r-mafia' }, 'زميلك في المافيا: ' + mates.map(p => p.name).join('، ')),
    me.role === 'shayeb' && me.checks.length > 0 && h('div', { class: 'stack' }, me.checks.map(c => h('p', { class: c.mafia ? 'r-mafia' : 'r-doctor' }, `الليلة ${c.round}: ${nameOf(c.target)} ${c.mafia ? 'مافيا' : 'مو مافيا'}`))),
    h('button', { class: 'primary', onclick: () => { closeOverlay(); if (first && state.game.phase === 'reveal') act('ready'); } }, first ? 'فهمت دوري' : 'إخفاء'));
  SFX.card();
}
const nameOf = id => { const p = state.game.players.find(p => p.id === id); return p ? p.name : ''; };

function renderGame(prev) {
  if (screen !== 'game' || !prev) buildGame();
  const g = state.game, me = g.me;
  const fresh = ui.phaseSeq !== g.phaseSeq;
  if (fresh) {
    ui.phaseSeq = g.phaseSeq; ui.selected = null; ui.lastTick = null;
    if (ui.overlay && ui.overlay !== 'leave' && ui.overlay !== 'kick') closeOverlay();
    mood(NIGHT.includes(g.phase) ? 'night' : 'day');
    ui.title.textContent = PHASES[g.phase][0] + (g.round && !['reveal', 'over'].includes(g.phase) ? ` · ${g.round}` : '');
  }
  ui.sub.textContent = !me.alive && g.phase !== 'over' ? 'خرجت من اللعبة، تقدر تتفرج' : PHASES[g.phase][1];
  ui.timer.hidden = g.phase === 'over';
  ui.kick.hidden = !canKick();

  renderSeats(g);
  renderAction(g);
  renderChat(g);
  if (fresh) { ui.queue = []; ui.current = null; ui.until = 0; }
  pumpSpeech();
  renderCenter();

  if (!fresh) return;
  if (g.phase === 'reveal') showCard(true);
  if (g.phase === 'mafia') SFX.night();
  if ((g.phase === 'mafia' && me.role === 'mafia' || g.phase === 'shayeb' && me.role === 'shayeb' || g.phase === 'doctor' && me.role === 'doctor') && me.alive) SFX.turn();
  if (g.phase === 'vote') SFX.vote();
  if (g.phase === 'dawn') announce(g);
  if (g.phase === 'over') gameOver(g);
}

/* من يحق لي أختاره في هذي المرحلة */
function targetable(g, p) {
  const me = g.me;
  if (!me.alive || !p.alive) return false;
  if (g.phase === 'mafia') return me.role === 'mafia' && p.role !== 'mafia';
  if (g.phase === 'shayeb') return me.role === 'shayeb' && !me.checked && p.id !== me.id;
  if (g.phase === 'doctor') return me.role === 'doctor' && !me.protect && p.id !== me.lastProtected;
  if (g.phase === 'vote') return !me.vote && p.id !== me.id && (!g.tieRevote || g.tieRevote.includes(p.id));
  return false;
}
/* نص الطاولة: كلام اللاعبين وقت النقاش، وإعلان المرحلة في غيره */
function renderCenter() {
  const g = state.game;
  const m = g.phase === 'discussion' ? ui.current : null;
  const p = m && g.players.find(x => x.id === m.pid);
  const key = p ? 'm' + m.id : [g.phaseSeq, g.votedCount, g.readyCount].join(':');
  for (const el of ui.seats) el.classList.toggle('speaking', !!p && el.dataset.pid === p.id);
  if (ui.centerKey === key) return;
  ui.centerKey = key;
  if (p) return fill(ui.msg, h('div', { class: 'speech' + (m.text.length > 70 ? ' long' : '') }, h('b', {}, p.name), h('span', {}, m.text)));
  const line = (t, cls) => h('p', { class: cls || 'headline' }, t);
  let kids = [h('div', { class: 'brand' }, 'مافيا')];
  if (['mafia', 'shayeb', 'doctor'].includes(g.phase)) kids.push(line('المدينة نايمة', 'dim'));
  else if (g.phase === 'dawn') kids.push(line(g.lastNight.victim ? `خسرنا ${nameOf(g.lastNight.victim)}` : 'الكل صحي الليلة'));
  else if (g.phase === 'discussion') kids.push(line('الطاولة لكم، تكلموا', 'dim'));
  else if (g.phase === 'vote') kids.push(line(g.tieRevote ? 'تعادل! صوتوا من جديد' : 'وقت التصويت'), line(`صوّت ${g.votedCount} من ${g.players.filter(x => x.alive).length}`, 'dim'));
  else if (g.phase === 'result') {
    const { tally, out, tie } = g.lastVote;
    const max = Math.max(1, ...Object.values(tally));
    kids = [line(out ? `وداعاً ${nameOf(out)}` : tie ? 'تعادل، ما خرج أحد' : 'ما خرج أحد'),
      Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => h('div', { class: 'bar' }, h('span', {}, nameOf(id)), h('span', {}, h('i', { style: `width:${n / max * 100}%` })), h('b', {}, String(n))))];
  }
  else if (g.phase === 'over') kids.push(line(g.winner === 'mafia' ? 'فازت المافيا' : 'فاز المواطنين'));
  fill(ui.msg, kids);
}
/* كل رسالة تاخذ وقتها في نص الطاولة، وإذا تزاحمت تمشي أسرع */
function pumpSpeech() {
  if (!state || !state.game || state.game.phase !== 'discussion') return;
  if (ui.queue.length && Date.now() >= ui.until) {
    ui.current = ui.queue.shift();
    const hold = Math.min(5000, 1600 + ui.current.text.length * 45);
    ui.until = Date.now() + (ui.queue.length > 1 ? 1400 : hold);
    if (ui.current.pid !== state.game.me.id) SFX.msg();
    renderCenter();
  }
}

function renderSeats(g) {
  const me = g.me;
  const myTarget = me.picks ? (me.picks[me.id] || {}).target : me.protect || me.vote || ui.selected;
  ui.seats.forEach(el => el.remove());
  ui.table.dataset.n = g.players.length;
  ui.seats = fromMe(g.players, me.id).map((p, i) => {
    const can = targetable(g, p);
    const marks = me.picks ? Object.entries(me.picks).filter(([, v]) => v.target === p.id).map(([id]) => ava(g.players.find(x => x.id === id).avatar)) : [];
    const known = me.checks && me.checks.find(c => c.target === p.id);
    return seatAt(h('button', {
      'data-pid': p.id,
      class: ['seat', can && 'can', myTarget === p.id && 'sel', !p.alive && 'dead'].filter(Boolean).join(' '),
      disabled: !can, 'aria-pressed': can ? String(myTarget === p.id) : null,
      onclick: () => {
        if (g.phase === 'mafia') act('pick', p.id);
        else { ui.selected = p.id; renderSeats(state.game); renderAction(state.game); }
      }
    },
      h('span', { class: 'marks' }, marks), ava(p.avatar), h('span', { class: 'nm' }, p.name),
      !p.alive && h('span', { class: 'stamp' }, 'برّا'),
      p.role && p.id !== me.id ? h('span', { class: 'tag r-' + p.role }, ROLES[p.role].name)
        : known ? h('span', { class: 'tag ' + (known.mafia ? 'r-mafia' : 'r-doctor') }, known.mafia ? 'مافيا' : 'نظيف')
        : p.id === me.id ? h('span', { class: 'tag gold' }, 'أنت') : p.away ? h('span', { class: 'tag' }, 'منقطع') : p.bot ? h('span', { class: 'tag' }, 'كمبيوتر') : null), i, g.players.length);
  });
  ui.table.append(...ui.seats);
  ui.centerKey = null;
}
/* يظهر في نص الطاولة فقط لما يكون عندك قرار تاخذه */
function renderAction(g) {
  const me = g.me, sel = ui.selected;
  let kids = [];
  const title = t => h('h3', {}, t), note = t => h('p', { class: 'dim' }, t);
  if (g.phase === 'mafia' && me.role === 'mafia' && me.alive) {
    const mine = me.picks && me.picks[me.id];
    const others = g.players.filter(p => p.role === 'mafia' && p.alive && p.id !== me.id);
    kids = [title('مين تختارون تغتالون؟'),
      others.map(o => { const v = me.picks && me.picks[o.id]; return note(v ? `${o.name} ${v.confirmed ? 'أكّد' : 'يفكر في'} ${nameOf(v.target)}` : `${o.name} ما اختار للحين`); }),
      h('button', { class: 'danger', disabled: !mine || mine.confirmed, onclick: () => act('confirm') }, !mine ? 'اختر لاعب' : mine.confirmed ? `تأكد: ${nameOf(mine.target)}` : `أكّد: ${nameOf(mine.target)}`)];
  } else if (g.phase === 'shayeb' && me.role === 'shayeb' && me.alive) {
    const c = me.checked && me.checks[me.checks.length - 1];
    kids = c ? [note('الجواب لك وحدك'), h('p', { class: 'result-line ' + (c.mafia ? 'r-mafia' : 'r-doctor') }, `${nameOf(c.target)} ${c.mafia ? 'من المافيا' : 'مو مافيا'}`)]
      : [title('مين تشك فيه؟'), h('button', { class: 'primary', disabled: !sel, onclick: () => act('check', ui.selected) }, sel ? `اسأل عن ${nameOf(sel)}` : 'اختر لاعب')];
  } else if (g.phase === 'doctor' && me.role === 'doctor' && me.alive) {
    kids = me.protect ? [title(`${nameOf(me.protect)} تحت حمايتك`)]
      : [title('مين تبي تحمي؟'), h('button', { class: 'primary', disabled: !sel, onclick: () => act('protect', ui.selected) }, sel ? `احمِ ${nameOf(sel)}` : 'اختر لاعب')];
  } else if (g.phase === 'vote' && me.alive) {
    kids = me.vote ? [title(me.vote === 'skip' ? 'امتنعت' : `صوتك على ${nameOf(me.vote)}`), note(`صوّت ${g.votedCount} من ${g.players.filter(p => p.alive).length}`)]
      : [title(g.tieRevote ? 'تعادل! صوّت من جديد' : 'مين المافيا؟'),
        h('button', { class: 'danger', disabled: !sel, onclick: () => act('vote', ui.selected) }, sel ? `صوّت على ${nameOf(sel)}` : 'اختر لاعب'),
        h('button', { onclick: () => act('vote', 'skip') }, 'أمتنع')];
  } else if (g.phase === 'over') {
    kids = [title(g.winner === 'mafia' ? 'فازت المافيا' : 'فاز المواطنين'), h('button', { class: 'primary', onclick: () => gameOver(state.game) }, 'جولة جديدة')];
  }
  fill(ui.action, kids);
  ui.action.hidden = !kids.length;
  ui.msg.hidden = !!kids.length;

  const anyAliveHuman = g.players.some(p => p.alive && !p.bot && !p.away);
  ui.skip.hidden = !(g.phase === 'discussion' && (me.alive || !anyAliveHuman));
  ui.skip.disabled = me.ready;
  ui.skip.textContent = me.ready ? `ننتظر الباقين (${g.readyCount})` : me.alive ? 'خلصت، نصوّت' : 'سرّع للتصويت';
}
function renderChat(g) {
  const atBottom = ui.log.scrollHeight - ui.log.scrollTop - ui.log.clientHeight < 60;
  let added = false;
  for (const m of g.chat) {
    if (ui.seen.has(m.id)) continue;
    ui.seen.add(m.id); added = true;
    if (m.system) ui.log.append(h('div', { class: 'sys' }, m.text));
    else {
      const p = g.players.find(x => x.id === m.pid);
      if (!p) continue;
      ui.log.append(h('div', { class: 'msg' + (m.pid === g.me.id ? ' mine' : '') }, ava(p.avatar), h('div', { class: 'bubble' }, h('span', { class: 'who' }, p.name), m.text)));
      /* عند الرجوع للعبة لا نعيد كل الكلام القديم */
      if (ui.started && g.phase === 'discussion') { ui.queue.push(m); if (m.pid === g.me.id) { ui.queue = [m]; ui.until = 0; } }
    }
  }
  ui.started = true;
  if (added && atBottom) ui.log.scrollTop = ui.log.scrollHeight;
  const open = g.phase === 'discussion' && g.me.alive;
  ui.input.disabled = ui.send.disabled = !open;
  ui.input.placeholder = open ? 'اكتب رأيك…' : !g.me.alive ? 'الخارجين ما يتكلمون' : 'الشات مقفل';
  const target = open && g.players.filter(p => p.alive && p.id !== g.me.id);
  const key = open ? g.phaseSeq + ':' + target.length : '';
  if (ui.quickKey === key) return;
  ui.quickKey = key;
  if (!open) return fill(ui.quick);
  const insert = text => () => { ui.input.value = text; ui.input.focus(); };
  const phrase = tpl => () => {
    const sel = h('div', { class: 'chips' }, target.map(p => h('button', { onclick: () => { closeOverlay(); insert(tpl.replace('{n}', p.name))(); } }, p.name)));
    openOverlay('phrase', h('div', { class: 'panel stack' }, h('h3', {}, 'عن مين؟'), sel, h('button', { onclick: closeOverlay }, 'إلغاء')));
  };
  fill(ui.quick,
    h('button', { type: 'button', onclick: phrase('أنا شاك في {n}') }, 'أشك في…'),
    h('button', { type: 'button', onclick: phrase('{n} بريء برأيي') }, 'أدافع عن…'),
    h('button', { type: 'button', onclick: insert('أنا مو مافيا، أنا مواطن') }, 'أنا بريء'),
    h('button', { type: 'button', onclick: phrase('أنا الشايب و{n} مافيا') }, 'أنا الشايب…'),
    h('button', { type: 'button', onclick: insert('مين تشكون فيه؟') }, 'مين تشكون؟'));
}
function announce(g) {
  const v = g.lastNight.victim;
  const p = v && g.players.find(x => x.id === v);
  openOverlay('dawn', h('h2', { class: 'big' }, p ? 'ليلة دامية' : 'ليلة هادية'),
    p && h('div', { class: 'card3d', style: 'aspect-ratio:auto;width:auto' }, h('img', { class: 'ava', src: avatarUrl(p.avatar), alt: '', style: 'width:130px;height:130px;margin:0 auto;filter:grayscale(1)' })),
    h('p', {}, p ? `خسرنا ${p.name}. والدور يبقى سر.` : 'ما خرج أحد. المدينة كلها صحت.'),
    h('button', { class: 'primary', onclick: closeOverlay }, 'للنقاش'));
  (p ? SFX.death : SFX.dawn)();
}
function gameOver(g) {
  const mafiaWon = g.winner === 'mafia';
  const iWon = (g.me.role === 'mafia') === mafiaWon;
  const again = () => {
    if (mode === 'local') { closeOverlay(); screen = ''; state = null; local.start(); }
    else net.cmd('again');
  };
  const canAgain = mode === 'local' || state.room.type === 'public' || state.room.host === g.me.id;
  openOverlay('over', h('h2', { class: 'big ' + (mafiaWon ? 'r-mafia' : 'r-citizen') }, mafiaWon ? 'فازت المافيا' : 'فاز المواطنين'),
    h('p', {}, iWon ? 'مبروك، فريقك كسب.' : 'فريقك خسر هالمرة.'),
    h('div', { class: 'roster' }, g.players.map(p => h('div', { class: 'seat' }, ava(p.avatar), h('span', { class: 'nm' }, p.name), h('span', { class: 'tag r-' + p.role }, ROLES[p.role].name)))),
    canAgain ? h('button', { class: 'primary', onclick: again }, 'جولة جديدة') : h('p', { class: 'dim' }, 'ننتظر صاحب الغرفة يبدأ جولة جديدة.'),
    h('button', { onclick: async () => { if (mode === 'net') await net.cmd('leave'); goHome(); } }, 'القائمة الرئيسية'),
    h('button', { class: 'ghost', onclick: closeOverlay }, 'شوف الطاولة'));
  SFX.win();
}

setInterval(() => {
  if (screen === 'game' && ui.center) pumpSpeech();
  if (screen !== 'game' || !state || !state.game || !ui.timer) return;
  const g = state.game, left = Math.max(0, deadline - Date.now()), sec = Math.ceil(left / 1000);
  /* مرحلة الميت من صاحب الدور تبان مثل أي مرحلة ثانية */
  ui.num.textContent = sec;
  ui.timer.querySelector('.run').style.strokeDashoffset = 163.4 * (1 - (g.duration ? left / g.duration : 0));
  ui.timer.classList.toggle('low', sec <= 5);
  if (sec <= 3 && sec > 0 && ui.lastTick !== sec && ['mafia', 'vote', 'discussion'].includes(g.phase)) { ui.lastTick = sec; SFX.tick(); }
}, 200);

goHome();
/* إعادة الاتصال: لو كنت في غرفة قبل ما تقفل الصفحة ترجع لها */
if (!STANDALONE && profile.token) net.connect().catch(() => {});
})();
