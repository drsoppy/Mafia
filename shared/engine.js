/* محرك لعبة المافيا: يعمل على السيرفر (أونلاين) وداخل المتصفح (ضد الكمبيوتر). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MafiaEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEFAULTS = {
    size: 7,               // 5..9
    discussion: 90,        // ثانية
    voteTime: 30,
    tieRule: 'revote',     // revote | skip
    doctorRepeat: true,    // يقدر يحمي نفس الشخص ليلتين ورا بعض
    fillBots: false,
    speed: 1               // للاختبارات فقط
  };
  const TIMES = { reveal: 9, mafia: 10, shayeb: 14, doctor: 14, dawn: 7, result: 7 };

  function clampSettings(s) {
    s = s || {};
    const num = (v, min, max, d) => (Number.isFinite(+v) ? Math.min(max, Math.max(min, Math.round(+v))) : d);
    return {
      size: num(s.size, 5, 9, DEFAULTS.size),
      discussion: num(s.discussion, 30, 300, DEFAULTS.discussion),
      voteTime: num(s.voteTime, 15, 90, DEFAULTS.voteTime),
      tieRule: s.tieRule === 'skip' ? 'skip' : 'revote',
      doctorRepeat: s.doctorRepeat !== false,
      fillBots: !!s.fillBots,
      speed: DEFAULTS.speed
    };
  }

  /* ---------- حظر الكلمات المسيئة ---------- */
  const BAD_WORDS = ('كلب كلبه كلاب حمار حماره حمير تيس خنزير حيوان حقير حقيره وسخ وسخه زباله تافه تافهه غبي غبيه اغبياء متخلف معفن ' +
    'انقلع انطم اطلق تبن خرا خره زق طيز زب زبي كس كسك كسمك كسامك كسختك منيوك منيوكه متناك نيك انيك انيكك ينيك شرموط شرموطه قحبه قحاب ' +
    'عاهره عرص ديوث خول قواد لوطي لعن يلعن العن يلعنك لعنك ملعون ملعونه ابوك_يلعن ولد_الحرام ابن_الحرام ولد_الكلب ابن_الكلب ' +
    'fuck fucker fucking motherfucker shit bitch asshole dick pussy whore slut bastard nigger faggot cunt').split(' ');
  const squash = s => s.normalize('NFKC').toLowerCase()
    .replace(/[ً-ٰٟـ​-‏]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/(\p{L})\1+/gu, '$1');
  const BAD = new Set(BAD_WORDS.filter(w => !w.includes('_')).map(squash));
  const BAD_PAIRS = new Set(BAD_WORDS.filter(w => w.includes('_')).map(w => squash(w.replace('_', ' '))));
  /* كلمة كاملة فقط (مع واو/فاء/ال/يا)، عشان ما ننحظر كلمات سليمة مثل «زبون» أو «كسرت» */
  const isBad = word => {
    const w = squash(word);
    return BAD.has(w) || BAD.has(w.replace(/^(يا|[وف]?ال|[وف])/, ''));
  };
  function censor(text) {
    const parts = String(text).split(/([^\p{L}\p{M}ـ​-‏]+)/u);
    const words = parts.map((p, i) => i).filter(i => i % 2 === 0 && parts[i]);
    const hide = new Set(words.filter(i => isBad(parts[i])));
    words.forEach((i, k) => {
      const next = words[k + 1];
      if (next != null && BAD_PAIRS.has(squash(parts[i] + ' ' + parts[next]))) { hide.add(i); hide.add(next); }
    });
    /* حروف مفرّقة: ك ل ب */
    let run = [];
    for (const i of words.concat(-1)) {
      if (i >= 0 && [...squash(parts[i])].length === 1) { run.push(i); continue; }
      if (run.length > 1 && isBad(run.map(j => parts[j]).join(''))) run.forEach(j => hide.add(j));
      run = [];
    }
    return parts.map((p, i) => (hide.has(i) ? '***' : p)).join('');
  }

  function secureRandom() {
    const c = (typeof globalThis !== 'undefined' && globalThis.crypto) || null;
    if (c && c.getRandomValues) return c.getRandomValues(new Uint32Array(1))[0] / 4294967296;
    return Math.random();
  }

  function rolesFor(n) {
    const roles = ['shayeb', 'doctor'];
    const mafia = n >= 9 ? 2 : 1;
    for (let i = 0; i < mafia; i++) roles.push('mafia');
    while (roles.length < n) roles.push('citizen');
    return roles;
  }

  class Game {
    constructor(opts) {
      if (opts.players.length < 5 || opts.players.length > 9) throw new Error('عدد اللاعبين من 5 إلى 9');
      this.rng = opts.rng || secureRandom;
      this.settings = Object.assign({}, DEFAULTS, opts.settings);
      this.onUpdate = opts.onUpdate || function () {};
      const roles = this.shuffle(rolesFor(opts.players.length));
      this.players = opts.players.map((p, i) => ({
        id: p.id, name: p.name, avatar: p.avatar, bot: !!p.bot, personality: p.personality,
        away: false, alive: true, role: roles[i]
      }));
      this.round = 0;
      this.phase = 'idle';
      this.chat = [];
      this.chatSeq = 0;
      this.checks = {};
      this.lastProtected = null;
      this.lastNight = null;
      this.lastVote = null;
      this.winner = null;
      this.ready = new Set();
      this.timer = null;
      this.endsAt = 0;
      this.duration = 0;
      this.phaseSeq = 0;
      this.stopped = false;
    }

    shuffle(a) {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
    pick(a) { return a.length ? a[Math.floor(this.rng() * a.length)] : null; }
    get(id) { return this.players.find(p => p.id === id); }
    alive() { return this.players.filter(p => p.alive); }
    aliveRole(r) { return this.players.filter(p => p.alive && p.role === r); }

    start() { this.setPhase('reveal', TIMES.reveal); }
    stop() { this.stopped = true; clearTimeout(this.timer); }
    emit() { if (!this.stopped) this.onUpdate(this); }

    setPhase(phase, seconds) {
      clearTimeout(this.timer);
      this.phase = phase;
      this.phaseSeq++;
      this.ready = new Set();
      this.duration = seconds * 1000 / this.settings.speed;
      this.endsAt = Date.now() + this.duration;
      if (seconds > 0) this.timer = setTimeout(() => this.advance(), this.duration);
      this.emit();
    }
    /* تقصير المرحلة الحالية (مثلاً بعد ما يتخذ صاحب الدور قراره) */
    shorten(seconds) {
      const ms = seconds * 1000 / this.settings.speed;
      if (this.endsAt - Date.now() <= ms) return;
      clearTimeout(this.timer);
      this.endsAt = Date.now() + ms;
      this.timer = setTimeout(() => this.advance(), ms);
    }

    advance() {
      if (this.stopped) return;
      switch (this.phase) {
        case 'reveal': return this.startNight();
        case 'mafia': return this.endMafia();
        case 'shayeb': return this.startDoctor();
        case 'doctor': return this.endNight();
        case 'dawn': return this.checkWin() || this.startDiscussion();
        case 'discussion': return this.startVote(null);
        case 'vote': return this.endVote();
        case 'result': return this.checkWin() || this.startNight();
      }
    }

    startNight() {
      this.round++;
      this.night = { picks: {}, target: null, protect: null, checked: false };
      this.lastVote = null;
      this.setPhase('mafia', TIMES.mafia);
    }

    endMafia() {
      const picks = Object.entries(this.night.picks).filter(([id]) => this.get(id).alive);
      const mafia = this.aliveRole('mafia');
      const confirmed = picks.filter(([, p]) => p.confirmed).map(([, p]) => p.target);
      /* الآلية البديلة: المؤكَّد، ثم المختار بدون تأكيد، ثم ضحية عشوائية */
      let target = null;
      if (confirmed.length === mafia.length && confirmed.every(t => t === confirmed[0])) target = confirmed[0];
      else if (confirmed.length) target = this.pick(confirmed);
      else if (picks.length) target = this.pick(picks.map(([, p]) => p.target));
      else target = this.pick(this.alive().filter(p => p.role !== 'mafia')).id;
      this.night.target = target;
      this.startSpecial('shayeb');
    }

    /* مرحلة الشايب والدكتور تظهر حتى لو صاحبها ميت، عشان ما ينكشف دوره */
    startSpecial(role) {
      const living = this.aliveRole(role).length > 0;
      this.setPhase(role, living ? TIMES[role] : 5 + this.rng() * 5);
    }
    startDoctor() { this.startSpecial('doctor'); }

    endNight() {
      const t = this.get(this.night.target);
      const saved = this.night.protect === this.night.target;
      this.lastProtected = this.night.protect;
      if (t && !saved) t.alive = false;
      this.lastNight = { victim: t && !saved ? t.id : null, round: this.round };
      this.system(this.lastNight.victim
        ? `الليلة ${this.round}: المافيا أخذت ${t.name}.`
        : `الليلة ${this.round}: مرّت بسلام، ما خرج أحد.`);
      this.setPhase('dawn', TIMES.dawn);
    }

    startDiscussion() { this.setPhase('discussion', this.settings.discussion); }

    startVote(candidates) {
      this.votes = {};
      this.candidates = candidates;
      this.setPhase('vote', this.settings.voteTime);
    }

    endVote() {
      const tally = {};
      for (const [voter, t] of Object.entries(this.votes)) {
        if (this.get(voter).alive && t !== 'skip') tally[t] = (tally[t] || 0) + 1;
      }
      const max = Math.max(0, ...Object.values(tally));
      const top = Object.keys(tally).filter(k => tally[k] === max);
      if (top.length > 1 && this.settings.tieRule === 'revote' && !this.candidates) {
        this.system('تعادلت الأصوات. إعادة تصويت بين المتعادلين فقط.');
        return this.startVote(top);
      }
      const out = top.length === 1 ? top[0] : null;
      if (out) this.get(out).alive = false;
      this.lastVote = { tally, out, tie: top.length > 1, round: this.round };
      this.system(out ? `بنتيجة التصويت: وداعاً ${this.get(out).name}.` : 'ما خرج أحد بالتصويت.');
      this.setPhase('result', TIMES.result);
    }

    checkWin() {
      const m = this.aliveRole('mafia').length;
      const others = this.alive().length - m;
      if (m === 0) this.winner = 'citizens';
      else if (m >= others) this.winner = 'mafia';
      else return false;
      this.setPhase('over', 0);
      return true;
    }

    system(text) {
      this.chat.push({ id: ++this.chatSeq, system: true, text });
      if (this.chat.length > 200) this.chat.shift();
    }

    say(pid, text) {
      const p = this.get(pid);
      text = censor(String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200));
      if (!p || !p.alive || this.phase !== 'discussion' || !text) return false;
      this.chat.push({ id: ++this.chatSeq, pid, text, round: this.round });
      if (this.chat.length > 200) this.chat.shift();
      this.emit();
      return true;
    }

    /* كل فعل من اللاعب يُتحقق منه هنا: المرحلة، الدور، والهدف */
    action(pid, type, target) {
      const p = this.get(pid);
      if (!p || this.stopped) return false;
      const t = target ? this.get(target) : null;

      if (type === 'ready') {
        if (this.phase !== 'discussion' && this.phase !== 'reveal') return false;
        const humans = this.players.filter(x => !x.bot && !x.away);
        const living = humans.filter(x => x.alive);
        const needed = living.length ? living : humans;
        if (!needed.includes(p)) return false;
        this.ready.add(pid);
        if (needed.every(x => this.ready.has(x.id))) { this.advance(); return true; }
        this.emit();
        return true;
      }
      if (!p.alive) return false;

      if (this.phase === 'mafia' && p.role === 'mafia') {
        if (type === 'pick') {
          if (!t || !t.alive || t.role === 'mafia') return false;
          this.night.picks[pid] = { target: t.id, confirmed: false };
          this.emit();
          return true;
        }
        if (type === 'confirm') {
          const mine = this.night.picks[pid];
          if (!mine) return false;
          mine.confirmed = true;
          const all = this.aliveRole('mafia').map(m => this.night.picks[m.id]);
          if (all.every(x => x && x.confirmed && x.target === mine.target)) this.shorten(0.8);
          this.emit();
          return true;
        }
      }
      if (this.phase === 'shayeb' && p.role === 'shayeb' && type === 'check') {
        if (this.night.checked || !t || !t.alive || t.id === pid) return false;
        this.night.checked = true;
        (this.checks[pid] = this.checks[pid] || []).push({ target: t.id, mafia: t.role === 'mafia', round: this.round });
        this.shorten(4);
        this.emit();
        return true;
      }
      if (this.phase === 'doctor' && p.role === 'doctor' && type === 'protect') {
        if (this.night.protect || !t || !t.alive) return false;
        if (!this.settings.doctorRepeat && t.id === this.lastProtected) return false;
        this.night.protect = t.id;
        this.shorten(2);
        this.emit();
        return true;
      }
      if (this.phase === 'vote' && type === 'vote') {
        if (this.votes[pid]) return false;
        if (target !== 'skip') {
          if (!t || !t.alive || t.id === pid) return false;
          if (this.candidates && !this.candidates.includes(t.id)) return false;
        }
        this.votes[pid] = target;
        const waiting = this.alive().filter(x => !this.votes[x.id]);
        if (!waiting.length) this.shorten(1);
        this.emit();
        return true;
      }
      return false;
    }

    /* ما يراه لاعب معين فقط. لا يخرج من السيرفر أي دور غير مسموح له */
    viewFor(pid) {
      const me = this.get(pid);
      const over = this.phase === 'over';
      const mafia = me && me.role === 'mafia';
      const view = {
        phase: this.phase, phaseSeq: this.phaseSeq, round: this.round,
        left: Math.max(0, this.endsAt - Date.now()), duration: this.duration,
        players: this.players.map(p => ({
          id: p.id, name: p.name, avatar: p.avatar, bot: p.bot, away: p.away, alive: p.alive,
          role: over || p.id === pid || (mafia && p.role === 'mafia') ? p.role : null
        })),
        chat: this.chat.slice(-80),
        lastNight: this.lastNight, lastVote: this.lastVote, winner: this.winner,
        readyCount: this.ready.size,
        tieRevote: this.phase === 'vote' ? this.candidates : null,
        votedCount: this.phase === 'vote' ? Object.keys(this.votes).length : 0,
        me: me ? { id: me.id, role: me.role, alive: me.alive, ready: this.ready.has(pid) } : null
      };
      if (me) {
        if (me.role === 'shayeb') view.me.checks = this.checks[pid] || [];
        if (this.night) {
          if (mafia && this.phase === 'mafia') view.me.picks = this.night.picks;
          if (me.role === 'shayeb') view.me.checked = this.night.checked;
          if (me.role === 'doctor') { view.me.protect = this.night.protect; view.me.lastProtected = this.settings.doctorRepeat ? null : this.lastProtected; }
        }
        if (this.phase === 'vote') view.me.vote = this.votes[pid] || null;
      }
      return view;
    }
  }

  return { Game, censor, DEFAULTS, TIMES, clampSettings, rolesFor, secureRandom };
});
