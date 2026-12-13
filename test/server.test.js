// اختبار السيرفر من الخارج: غرف، مطابقة، سرية الأدوار، إعادة اتصال، ولعبة كاملة
const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');
const PORT = 3999, URL_ = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'mafia-'));
const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT, GAME_SPEED: '25', AWAY_AFTER_MS: '150', DATA_DIR: data }, stdio: 'inherit' });

const post = async (p, body) => (await fetch(URL_ + p, { method: 'POST', body: JSON.stringify(body) })).json();
const leaks = [];
async function client(name, token) {
  const c = { ...(await post('/api/hello', { name, avatar: 'a:1', token })), state: null, seenPhases: new Set() };
  c.cmd = (cmd, extra) => post('/api/cmd', { token: c.token, cmd, ...extra });
  c.open = async () => {
    c.abort = new AbortController();
    const res = await fetch(`${URL_}/api/events?token=${c.token}`, { signal: c.abort.signal });
    (async () => {
      let buf = '';
      try {
        for await (const chunk of res.body) {
          buf += Buffer.from(chunk).toString();
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const line = buf.slice(0, i); buf = buf.slice(i + 2);
            if (line.startsWith('data: ')) c.receive(JSON.parse(line.slice(6)), line);
          }
        }
      } catch (e) { /* aborted */ }
    })();
    await sleep(60);
  };
  c.receive = (s, raw) => {
    if (s.type === 'notice') return;
    c.state = s;
    const g = s.game;
    if (raw.includes('"token"')) leaks.push('token');
    if (!g) return;
    c.seenPhases.add(g.phase);
    if (g.phase === 'over') return;
    for (const p of g.players) if (p.role && p.id !== c.pid && !(g.me.role === 'mafia' && p.role === 'mafia')) leaks.push('role');
    if (g.me.role !== 'mafia' && g.me.picks) leaks.push('picks');
    if (g.me.role !== 'shayeb' && g.me.checks) leaks.push('checks');
    if (g.me.role !== 'doctor' && 'protect' in g.me) leaks.push('protect');
    if (g.votes) leaks.push('votes');
  };
  await c.open();
  return c;
}
async function playOut(clients) {
  const done = new Set();
  for (let i = 0; i < 4000; i++) {
    for (const c of clients) {
      const g = c.state.game;
      if (!g || !g.me.alive) continue;
      const key = c.pid + g.phaseSeq;
      if (done.has(key)) continue;
      done.add(key);
      const others = g.players.filter(p => p.alive && p.id !== c.pid);
      const pick = list => list[Math.floor(Math.random() * list.length)].id;
      const act = (kind, target) => c.cmd('action', { kind, target });
      if (g.phase === 'mafia' && g.me.role === 'mafia') { await act('pick', pick(others.filter(p => p.role !== 'mafia'))); await act('confirm'); }
      if (g.phase === 'shayeb' && g.me.role === 'shayeb') await act('check', pick(others));
      if (g.phase === 'doctor' && g.me.role === 'doctor') await act('protect', pick(others));
      if (g.phase === 'discussion') await c.cmd('chat', { text: 'مين تشكون فيه؟' });
      if (g.phase === 'vote') await act('vote', pick(g.tieRevote ? others.filter(p => g.tieRevote.includes(p.id)) || others : others));
    }
    if (clients.every(c => c.state.game && c.state.game.phase === 'over')) return;
    await sleep(15);
  }
  throw new Error('اللعبة ما انتهت');
}

(async () => {
  await sleep(500);
  // غرفة خاصة
  const host = await client('خالد');
  await host.cmd('create', { settings: { size: 6, discussion: 30, voteTime: 15 } });
  await sleep(60);
  const code = host.state.room.code;
  assert(/^[A-Z2-9]{6}$/.test(code));
  const friends = [await client('خالد'), await client('سارة'), await client('<b>x</b>')];
  assert((await friends[0].cmd('join', { code: 'ZZZZZZ' })).error);
  for (const f of friends) assert((await f.cmd('join', { code: code.toLowerCase() })).ok);
  await sleep(60);
  assert.strictEqual(host.state.room.members.length, 4);
  assert.strictEqual(new Set(host.state.room.members.map(m => m.name)).size, 4, 'أسماء مكررة');
  assert(!host.state.room.members.some(m => /[<>]/.test(m.name)));
  assert((await friends[0].cmd('start')).error, 'غير المنشئ ما يبدأ');
  assert((await friends[0].cmd('settings', { settings: { size: 9 } })).error);
  assert((await host.cmd('start')).error, 'العدد ناقص');
  await host.cmd('settings', { settings: { fillBots: true } });
  assert((await host.cmd('start')).ok);
  await sleep(80);
  assert.strictEqual(host.state.game.players.length, 6);
  const late = await client('متأخر');
  assert((await late.cmd('join', { code })).error, 'ما يدخل بعد البداية');

  // انقطاع ثم رجوع
  const f = friends[1], role = f.state.game.me.role;
  f.abort.abort(); await sleep(400);
  assert(host.state.game.players.find(p => p.id === f.pid).away, 'يظهر منقطع');
  const back = await client('سارة', f.token);
  assert.strictEqual(back.pid, f.pid); assert.strictEqual(back.state.game.me.role, role);
  assert(!back.state.game.players.find(p => p.id === f.pid).away);
  friends[1] = back;

  // الفلتر والطرد أثناء اللعب
  const bad = friends[2];
  assert((await bad.cmd('kick', { target: host.pid })).error, 'غير المنشئ ما يطرد');
  assert((await host.cmd('kick', { target: bad.pid })).ok);
  await sleep(80);
  assert.strictEqual(bad.state.room, null, 'المطرود يطلع');
  assert(host.state.game.players.find(p => p.id === bad.pid).bot, 'الكمبيوتر يكمل مكانه');
  assert((await bad.cmd('join', { code })).error, 'ما يرجع');
  friends.pop();
  const rude = await client('يا كلب');
  assert.strictEqual(rude.name, 'لاعب');

  await playOut([host, ...friends]);
  console.log('الغرفة الخاصة: انتهت بفوز', host.state.game.winner);
  assert((await host.cmd('again')).ok); await sleep(60);
  assert(host.state.room && !host.state.game, 'رجوع للوبي');

  // المطابقة: 9 لاعبين حقيقيين
  const nine = [];
  for (let i = 0; i < 9; i++) { nine.push(await client('لاعب' + i)); await nine[i].cmd('quick', { size: 9 }); }
  await sleep(100);
  assert(nine.every(c => c.state.game && c.state.game.players.length === 9), 'تبدأ عند اكتمال العدد');
  assert.strictEqual(nine.filter(c => c.state.game.me.role === 'mafia').length, 2);
  assert.strictEqual(nine[0].state.room.code, null);
  await playOut(nine);
  console.log('المطابقة: انتهت بفوز', nine[0].state.game.winner);

  // المطابقة: إكمال بالكمبيوتر
  const solo = await client('وحيد');
  await solo.cmd('quick', { size: 5 }); await solo.cmd('fill'); await sleep(100);
  assert.strictEqual(solo.state.game.players.filter(p => p.bot).length, 4);
  await solo.cmd('leave');

  assert.deepStrictEqual(leaks, [], 'تسريب: ' + [...new Set(leaks)]);
  console.log('كل فحوصات السيرفر نجحت');
  srv.kill(); process.exit(0);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
