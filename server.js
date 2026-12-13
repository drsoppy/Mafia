// سيرفر لعبة المافيا. بدون أي مكتبات خارجية: node server.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Game, clampSettings, censor } = require('./shared/engine');
const { BotDriver, CAST } = require('./shared/bots');

const PORT = +process.env.PORT || 3000;
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const PROFILES = path.join(DATA, 'profiles.json');
const AWAY_AFTER = +process.env.AWAY_AFTER_MS || 25000; // بعدها يلعب الكمبيوتر مكان المنقطع
const rng = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;

const users = new Map();   // token -> user
const rooms = new Map();   // code -> room
let profiles = {};
try { profiles = JSON.parse(fs.readFileSync(PROFILES, 'utf8')); } catch (e) { profiles = {}; }
let saveTimer;
function saveProfiles() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFile(PROFILES, JSON.stringify(profiles), () => {});
  }, 500);
}

const cleanName = s => censor(String(s || '').replace(/[\u0000-\u001f<>\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16)).replace(/.*\*\*\*.*/, '');   // اسم مسيء = يرجع للافتراضي
const cleanAvatar = a => (typeof a === 'string' && (/^a:\d{1,2}$/.test(a) || (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a) && a.length < 40000))) ? a : 'a:0';

function uniqueName(room, name, self) {
  const taken = new Set(room.members.filter(m => m !== self).map(m => m.name));
  let n = name, i = 2;
  while (taken.has(n)) n = `${name} ${i++}`;
  return n;
}

/* ---------- الغرف ---------- */
function newCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code;
  do code = Array.from({ length: 6 }, () => chars[crypto.randomInt(chars.length)]).join('');
  while (rooms.has(code));
  return code;
}
function makeRoom(type, settings) {
  const room = { code: newCode(), type, settings: clampSettings(settings), members: [], banned: new Set(), host: null, game: null, driver: null, touched: Date.now() };
  rooms.set(room.code, room);
  return room;
}
function join(room, user) {
  leave(user);
  const member = { pid: user.pid, token: user.token, name: '', avatar: user.avatar, wantsFill: false };
  member.name = uniqueName(room, user.name, member);
  room.members.push(member);
  user.room = room.code;
  if (!room.host && room.type === 'private') room.host = user.pid;
  broadcast(room);
  if (room.type === 'public' && room.members.length >= room.settings.size) startGame(room);
}
function leave(user) {
  const room = rooms.get(user.room);
  user.room = null;
  if (!room) return;
  const i = room.members.findIndex(m => m.pid === user.pid);
  if (i < 0) return;
  room.members.splice(i, 1);
  if (room.game) {
    const p = room.game.get(user.pid);
    if (p) { p.bot = true; p.personality = p.personality || 'calm'; kickBots(room); }
  }
  if (!room.members.length) return destroy(room);
  if (room.host === user.pid) room.host = room.members[0].pid;
  broadcast(room);
}
function destroy(room) {
  if (room.game) room.game.stop();
  if (room.driver) room.driver.stop();
  rooms.delete(room.code);
}
/* إعادة تشغيل مخطط البوتات للمرحلة الحالية لما يتحول لاعب إلى الكمبيوتر */
function kickBots(room) {
  if (!room.driver || !room.game) return;
  room.driver.seenPhase = -1;
  room.driver.onUpdate();
  broadcast(room);
}

function startGame(room) {
  if (room.game && room.game.phase !== 'over') return;
  if (room.game) { room.game.stop(); room.driver.stop(); }
  const size = room.settings.size;
  const players = room.members.slice(0, size).map(m => ({ id: m.pid, name: m.name, avatar: m.avatar }));
  const bots = CAST.slice().sort(() => rng() - 0.5);
  while (players.length < size) {
    const c = bots.pop();
    players.push({ id: 'bot' + crypto.randomBytes(4).toString('hex'), name: uniqueName(room, c.name), avatar: c.avatar, bot: true, personality: c.style });
  }
  if (players.length < 5) return;
  room.game = new Game({ players, settings: Object.assign({}, room.settings, { speed: +process.env.GAME_SPEED || 1 }), rng, onUpdate: () => { room.driver.onUpdate(); broadcast(room); } });
  room.driver = new BotDriver(room.game, rng);
  room.game.start();
}

/* ---------- البث: كل لاعب يستلم نسخته الخاصة فقط ---------- */
function roomView(room, pid) {
  const avatarUrl = p => p.avatar.startsWith('data:') ? `/api/avatar/${p.id || p.pid}?v=${p.avatar.length}` : p.avatar;
  const view = {
    type: 'state',
    room: {
      code: room.type === 'private' ? room.code : null, type: room.type, host: room.host,
      settings: room.settings,
      members: room.members.map(m => ({ id: m.pid, name: m.name, avatar: avatarUrl(m), wantsFill: m.wantsFill }))
    },
    you: pid, game: null
  };
  if (room.game) {
    view.game = room.game.viewFor(pid);
    view.game.players = view.game.players.map(p => Object.assign(p, { avatar: avatarUrl(p) }));
  }
  return view;
}
function send(user, msg) { if (user && user.stream) user.stream.write(`data: ${JSON.stringify(msg)}\n\n`); }
function broadcast(room) {
  room.touched = Date.now();
  for (const m of room.members) send(users.get(m.token), roomView(room, m.pid));
}
function sync(user) {
  const room = rooms.get(user.room);
  send(user, room ? roomView(room, user.pid) : { type: 'state', room: null, game: null, you: user.pid });
}

/* ---------- الأوامر ---------- */
const joinFails = new Map();
const COMMANDS = {
  quick(user, body) {
    const size = clampSettings({ size: body.size }).size;
    let room = [...rooms.values()].find(r => r.type === 'public' && !r.game && r.settings.size === size && r.members.length < size);
    if (!room) room = makeRoom('public', { size });
    join(room, user);
  },
  create(user, body) { join(makeRoom('private', body.settings), user); },
  join(user, body, ip) {
    const f = joinFails.get(ip) || { n: 0, at: Date.now() };
    if (Date.now() - f.at > 60000) { f.n = 0; f.at = Date.now(); }
    if (f.n >= 10) return 'محاولات كثيرة. انتظر دقيقة وجرب من جديد.';
    const code = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const room = rooms.get(code);
    if (!room || room.type !== 'private') { f.n++; joinFails.set(ip, f); return 'ما لقينا غرفة بهذا الكود. تأكد منه.'; }
    if (user.room === code) return sync(user);
    if (room.banned.has(user.pid)) return 'صاحب الغرفة طلّعك منها.';
    if (room.game && room.game.phase !== 'over') return 'اللعبة بدأت في هذي الغرفة. انتظر الجولة الجاية.';
    if (room.members.length >= room.settings.size) return 'الغرفة ممتلئة.';
    join(room, user);
  },
  leave(user) { leave(user); sync(user); },
  kick(user, body, ip, room) {
    if (!room || room.type !== 'private' || room.host !== user.pid) return 'صاحب الغرفة الخاصة فقط يطرد.';
    const m = room.members.find(m => m.pid === String(body.target));
    if (!m || m.pid === user.pid) return 'هذا اللاعب مو موجود.';
    const target = users.get(m.token);
    room.banned.add(m.pid);
    leave(target);
    sync(target);
    send(target, { type: 'notice', text: 'صاحب الغرفة طلّعك منها.' });
  },
  settings(user, body, ip, room) {
    if (!room || room.host !== user.pid) return 'منشئ الغرفة فقط يغيّر الإعدادات.';
    if (room.game && room.game.phase !== 'over') return 'ما تقدر تغيّر الإعدادات أثناء اللعب.';
    const next = clampSettings(Object.assign({}, room.settings, body.settings));
    if (next.size < room.members.length) return 'العدد أقل من الموجودين في الغرفة.';
    room.settings = next;
    broadcast(room);
  },
  start(user, body, ip, room) {
    if (!room || room.type !== 'private' || room.host !== user.pid) return 'منشئ الغرفة فقط يبدأ اللعبة.';
    if (!room.settings.fillBots && room.members.length < room.settings.size)
      return `باقي ${room.settings.size - room.members.length} لاعبين. انتظرهم أو فعّل إكمال المقاعد بالكمبيوتر.`;
    startGame(room);
  },
  /* في المطابقة: تبدأ بالكمبيوتر إذا وافق كل الموجودين */
  fill(user, body, ip, room) {
    if (!room || room.type !== 'public' || room.game) return;
    room.members.find(m => m.pid === user.pid).wantsFill = true;
    if (room.members.every(m => m.wantsFill)) startGame(room);
    else broadcast(room);
  },
  again(user, body, ip, room) {
    if (!room || !room.game || room.game.phase !== 'over') return;
    if (room.type === 'private') {
      if (room.host !== user.pid) return 'منشئ الغرفة هو اللي يبدأ الجولة الجديدة.';
      room.game.stop(); room.driver.stop(); room.game = null; broadcast(room);
    } else {
      leave(user); COMMANDS.quick(user, { size: room.settings.size });
    }
  },
  action(user, body, ip, room) {
    if (room && room.game) room.game.action(user.pid, String(body.kind), body.target ? String(body.target) : null);
  },
  chat(user, body, ip, room) {
    if (!room || !room.game) return;
    if (Date.now() - user.lastChat < 900) return 'على مهلك، رسالة كل ثانية.';
    user.lastChat = Date.now();
    room.game.say(user.pid, body.text);
  }
};

/* ---------- HTTP ---------- */
const STATIC = {
  '/': ['public/index.html', 'text/html'],
  '/style.css': ['public/style.css', 'text/css'],
  '/app.js': ['public/app.js', 'text/javascript'],
  '/engine.js': ['shared/engine.js', 'text/javascript'],
  '/bots.js': ['shared/bots.js', 'text/javascript']
};
function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 60000) { reject(new Error('big')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const tokenOf = url => users.get(url.searchParams.get('token'));

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ip = req.socket.remoteAddress;
  try {
    if (req.method === 'GET' && STATIC[url.pathname]) {
      const [file, type] = STATIC[url.pathname];
      res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-cache' });
      return fs.createReadStream(path.join(__dirname, file)).pipe(res);
    }
    if (req.method === 'GET' && url.pathname.startsWith('/api/avatar/')) {
      const pid = url.pathname.split('/').pop();
      const found = [...users.values()].find(u => u.pid === pid);
      const m = found && found.avatar.match(/^data:(image\/\w+);base64,(.+)$/);
      if (!m) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': m[1], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'max-age=3600' });
      return res.end(Buffer.from(m[2], 'base64'));
    }
    if (req.method === 'GET' && url.pathname === '/api/events') {
      const user = tokenOf(url);
      if (!user) return json(res, 401, { error: 'انتهت الجلسة' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 1500\n\n');
      if (user.stream) user.stream.end();
      user.stream = res;
      clearTimeout(user.awayTimer);
      const room = rooms.get(user.room);
      const p = room && room.game && room.game.get(user.pid);
      if (p && p.away) { p.away = false; broadcast(room); }
      sync(user);
      req.on('close', () => {
        if (user.stream !== res) return;
        user.stream = null;
        user.awayTimer = setTimeout(() => goneAway(user), AWAY_AFTER);
      });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/hello') {
      const body = await readBody(req);
      let token = typeof body.token === 'string' && /^[a-f0-9]{48}$/.test(body.token) ? body.token : null;
      const known = token && (users.get(token) || profiles[hash(token)]);
      if (!known) token = crypto.randomBytes(24).toString('hex');
      const saved = profiles[hash(token)] || {};
      let user = users.get(token);
      if (!user) {
        user = { token, pid: saved.pid || 'u' + crypto.randomBytes(6).toString('hex'), room: null, stream: null, lastChat: 0 };
        users.set(token, user);
      }
      user.name = cleanName(body.name) || saved.name || 'لاعب';
      user.avatar = cleanAvatar(body.avatar || saved.avatar);
      user.seen = Date.now();
      profiles[hash(token)] = { pid: user.pid, name: user.name, avatar: user.avatar };
      saveProfiles();
      const room = rooms.get(user.room);
      if (room && !room.game) {
        const m = room.members.find(m => m.pid === user.pid);
        if (m) { m.name = uniqueName(room, user.name, m); m.avatar = user.avatar; broadcast(room); }
      }
      return json(res, 200, { token, pid: user.pid, name: user.name, avatar: user.avatar });
    }
    if (req.method === 'POST' && url.pathname === '/api/cmd') {
      const body = await readBody(req);
      const user = users.get(body.token);
      if (!user) return json(res, 401, { error: 'انتهت الجلسة' });
      if (!Object.prototype.hasOwnProperty.call(COMMANDS, body.cmd)) return json(res, 400, { error: 'أمر غير معروف' });
      user.seen = Date.now();
      const error = COMMANDS[body.cmd](user, body, ip, rooms.get(user.room));
      return json(res, 200, typeof error === 'string' ? { error } : { ok: true });
    }
    res.writeHead(404); res.end('Not found');
  } catch (e) {
    if (!res.headersSent) json(res, 400, { error: 'طلب غير صالح' });
  }
});
const hash = t => crypto.createHash('sha256').update(t).digest('hex');

/* انقطع ولم يرجع: في اللوبي يخرج، وفي اللعبة يلعب الكمبيوتر مكانه إلى أن يرجع */
function goneAway(user) {
  const room = rooms.get(user.room);
  if (!room) return;
  if (!room.game || room.game.phase === 'over') return leave(user);
  const p = room.game.get(user.pid);
  if (!p) return;
  p.away = true;
  p.personality = p.personality || 'calm';
  if (room.members.every(m => !users.get(m.token).stream)) {
    setTimeout(() => {
      if (rooms.get(room.code) === room && room.members.every(m => !users.get(m.token).stream)) {
        room.members.forEach(m => { users.get(m.token).room = null; });
        destroy(room);
      }
    }, 120000);
  }
  kickBots(room);
}

setInterval(() => {
  for (const u of users.values()) if (u.stream) u.stream.write(': ping\n\n');
}, 15000).unref();
setInterval(() => {
  for (const [token, u] of users) if (!u.stream && !u.room && Date.now() - u.seen > 3600000) users.delete(token);
  for (const r of rooms.values()) if (Date.now() - r.touched > 3 * 3600000) destroy(r);
}, 600000).unref();

server.listen(PORT, () => console.log(`لعبة مافيا تعمل على http://localhost:${PORT}`));
