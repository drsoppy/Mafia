// يلعب مئات المباريات كاملة بالبوتات ويتحقق من القواعد
const assert = require('assert');
const { Game, rolesFor } = require('../shared/engine');
const { BotDriver, CAST, parse } = require('../shared/bots');

function run(n) {
  return new Promise((resolve, reject) => {
    let driver;
    const players = CAST.slice(0, n).map((c, i) => ({ id: 'p' + i, name: c.name, avatar: c.avatar, bot: true, personality: c.style }));
    const g = new Game({ players, settings: { speed: 2000, discussion: 90, voteTime: 30 }, onUpdate: () => {
      try {
        driver.onUpdate();
        for (const p of g.players) {
          const v = g.viewFor(p.id);
          if (g.phase !== 'over') for (const q of v.players)
            if (q.role && q.id !== p.id) assert(p.role === 'mafia' && q.role === 'mafia', 'تسرّب دور');
        }
        if (g.phase === 'over') { driver.stop(); g.stop(); resolve(g); }
        assert(g.round < 30, 'لعبة لا تنتهي');
      } catch (e) { reject(e); }
    } });
    driver = new BotDriver(g);
    g.start();
  });
}

(async () => {
  for (let n = 5; n <= 9; n++) {
    const roles = rolesFor(n);
    assert.strictEqual(roles.filter(r => r === 'mafia').length, n === 9 ? 2 : 1);
    assert.strictEqual(roles.filter(r => r === 'citizen').length, n === 9 ? 5 : n - 3);
    const wins = { mafia: 0, citizens: 0 };
    let lines = 0;
    const total = 60;
    for (let b = 0; b < total / 20; b++)
      for (const g of await Promise.all(Array.from({ length: 20 }, () => run(n)))) { wins[g.winner]++; lines += g.chat.filter(m => !m.system).length; }
    console.log(n, 'لاعبين', wins, 'رسائل لكل لعبة:', Math.round(lines / total));
  }
  const pl = [{ id: 'a', name: 'ريم' }, { id: 'b', name: 'ماجد' }];
  assert(parse('ماجد مو مافيا', 'a', pl).defend);
  assert(parse('أنا الشايب وماجد مافيا', 'a', pl).claim);
  assert(parse('صوتوا على ماجد', 'a', pl).accuse);

  const { censor } = require('../shared/engine');
  for (const bad of ['يا كلب', 'انت حمااار', 'ك ل ب', 'الكَلْب', 'ولد الكلب', 'fuck you'])
    assert(censor(bad).includes('***'), 'لازم ينحظر: ' + bad);
  for (const ok of ['الزبون كسرت خاطره', 'أنا شاك في ماجد', 'أنا مو مافيا', 'مين تشكون فيه؟', 'كل ليلة نفس الشي', 'الشايب فحص'])
    assert.strictEqual(censor(ok), ok);
  const botsSrc = require('fs').readFileSync(require('path').join(__dirname, '../shared/bots.js'), 'utf8');
  const spoken = botsSrc.slice(botsSrc.indexOf('const LINES'), botsSrc.indexOf('function norm'));
  assert.strictEqual(censor(spoken), spoken, 'كلام البوتات ما ينحظر');

  // قواعد محددة
  const mk = () => new Game({ players: CAST.slice(0, 6).map((c, i) => ({ id: 'p' + i, name: c.name })), rng: Math.random });
  let g = mk(); g.startNight();
  const by = r => g.players.find(p => p.role === r);
  const cit = by('citizen');
  assert(!g.action(cit.id, 'pick', by('doctor').id), 'المواطن لا يغتال');
  assert(g.action(by('mafia').id, 'pick', cit.id)); g.action(by('mafia').id, 'confirm'); g.advance();
  assert(g.action(by('shayeb').id, 'check', by('mafia').id));
  assert(g.viewFor(by('shayeb').id).me.checks[0].mafia);
  g.advance(); assert(g.action(by('doctor').id, 'protect', cit.id)); g.advance();
  assert(cit.alive && g.lastNight.victim === null, 'الحماية تنقذ');
  g.advance(); assert(g.say(cit.id, 'سلام')); g.advance();
  const a = g.alive();
  g.action(a[0].id, 'vote', a[1].id); g.action(a[1].id, 'vote', a[0].id); g.advance();
  assert(g.phase === 'vote' && g.candidates.length === 2, 'إعادة عند التعادل'); g.advance();
  assert(g.phase === 'result' && g.lastVote.out === null);
  g.stop();
  console.log('كل الفحوصات نجحت');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
