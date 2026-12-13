/* شخصيات الكمبيوتر. كل بوت يشوف فقط ما يحق له (viewFor) + النقاش العلني. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MafiaBots = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CAST = [
    { name: 'أبو فهد', avatar: 'a:0', style: 'bold' },
    { name: 'نورة',    avatar: 'a:1', style: 'analyst' },
    { name: 'سلطان',   avatar: 'a:2', style: 'joker' },
    { name: 'ريم',     avatar: 'a:3', style: 'calm' },
    { name: 'ماجد',    avatar: 'a:4', style: 'nervous' },
    { name: 'العنود',  avatar: 'a:5', style: 'bold' },
    { name: 'تركي',    avatar: 'a:6', style: 'analyst' },
    { name: 'هيفاء',   avatar: 'a:7', style: 'joker' },
    { name: 'بندر',    avatar: 'a:8', style: 'calm' },
    { name: 'دانة',    avatar: 'a:9', style: 'nervous' }
  ];
  const STYLE = {
    bold:    { talk: 3, noise: 0.9, delay: 0.6, open: ['اسمعوني', 'بصراحة', 'أنا ما أجامل', 'خلونا من اللف'] },
    analyst: { talk: 2, noise: 0.4, delay: 1.0, open: ['لو نحسبها', 'من اللي لاحظته', 'خلونا نرتبها', 'منطقياً'] },
    joker:   { talk: 2, noise: 1.2, delay: 0.8, open: ['يا جماعة', 'والله يا ربع', 'طيب اسمعوا ذي', 'ههه'] },
    calm:    { talk: 1, noise: 0.5, delay: 1.3, open: ['بهدوء', 'أنا أشوف', 'ما نبي نستعجل', 'رأيي'] },
    nervous: { talk: 2, noise: 1.0, delay: 1.1, open: ['ما أدري بس', 'يمكن أكون غلطان', 'أنا متوتر شوي', 'لا تزعلون'] }
  };

  const LINES = {
    savedNight: ['ما طلع أحد الليلة! الدكتور شغله نظيف.', 'ليلة هادية، واضح إن فيه أحد انحمى.', 'الحمد لله كلنا هنا، بس المافيا أكيد بينّا.', 'مين تتوقعون كانوا يبونه البارح؟', 'الدكتور يستاهل قهوة اليوم.'],
    deathNight: ['خسرنا {v}.. السؤال مين له مصلحة؟', 'خسرنا {v}. ركزوا مين كان ضده.', 'ليه {v} بالذات؟ فيها شي.', 'الله يرحم أيامك يا {v}، بنجيب حقك.', 'اختيار {v} مو عشوائي أبد.'],
    firstDay: ['للحين ما عندنا شي، كل واحد يقول مين شاك فيه.', 'أول يوم دايم صعب، راقبوا اللي ساكت.', 'اللي بيستعجل بالتصويت اليوم أنا بشك فيه.', 'ما أبي أظلم أحد، خلونا نسمع الكل.'],
    accuseQuiet: ['ما سمعنا شي من {t}، وش رأيك؟', '{t} ما سمعنا صوتك، تكلم.', 'غريب سكوت {t}.', 'السكوت يا {t} ما يفيدك.'],
    accuseVictim: ['{v} قبل الاغتيال كان الشك على {t}. صدفة؟', 'تذكرون كلام {v} عن {t}؟', 'لو أنا مافيا وأحد يتهمني بشيله.. واتهام {v} كان على {t}.'],
    accuseFollow: ['أنا مع {a}، {t} مو مريحني.', 'كلام {a} فيه منطق، نبي توضيح من {t}.', 'وأنا بعد صرت أشك في {t} من بعد كلام {a}.'],
    accuse: ['كلام {t} ما يدخل مزاجي.', 'إحساسي يقول {t}.', 'عيني على {t} اليوم.', 'أحس براءة {t} زايدة عن اللزوم.', 'مين غيري شاك في {t}؟', 'طريقة {t} متغيرة عن أول.', 'لو لازم أختار الحين فهو {t}.'],
    defendSelf: ['أنا؟! والله مواطن على باب الله.', '{a} ليه مركز علي؟ أنا اللي بشك فيك الحين.', 'تصوتون علي وتخسرون واحد بريء، فكروا.', 'ما عندي شي أخفيه يا {a}.', 'اتهام بدون دليل يا {a}، هات سبب.', 'طيب لو طلعت ومو مافيا، حاسبوا {a}.'],
    defendOther: ['لا، ما أشوف {t} مافيا.', 'اتركوا {t}، ما شفنا شي يريب.', 'أنا أثق في {t} للحين.'],
    claim: ['أنا الشايب. فحصت {t} والنتيجة مافيا، صوتوا على {t}.', 'ما عاد أقدر أسكت: أنا الشايب و{t} مافيا.', 'اسمعوا زين، أنا الشايب. {t} من المافيا.'],
    clear: ['نتيجتي عن {t}: مو مافيا، لا تضيعون صوتكم.', 'متأكد إن {t} مو مافيا، صدقوني.'],
    counter: ['هذا كذب! أنا الشايب، و{t} من المافيا.', 'الشايب الحقيقي أنا. اللي يلعب عليكم {t}.'],
    believe: ['إذا صدق إن {a} الشايب، صوتي على {t}.', 'ما ظهر شايب ثاني، أنا أصدق {a}.', 'خلاص {t} اليوم، وإذا كان كذب نرجع لـ{a}.'],
    doubtClaim: ['اثنين يقولون شايب؟ واحد منكم مافيا أكيد.', 'وقفوا، فيه أحد يكذب بين المدعين.'],
    answer: ['سألتني؟ أنا شاك في {t} أكثر شي.', 'ردي واضح: أشوف {t}.', 'ما عندي دليل قاطع، بس فيه شي مريب في {t}.'],
    unsure: ['والله للحين ما قررت.', 'محتار، أبي أسمع أكثر.', 'ما أبي أتهم أحد بدون سبب.'],
    react: ['زين إنك قلتها، كنت أفكر في {t}.', '{t}، ردك؟', 'ممكن.. بس أبي أسمع {t} أول.']
  };

  function norm(s) {
    return String(s).replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
  }

  /* قراءة كلام اللاعبين: من المقصود؟ وهل هو اتهام أو دفاع أو إعلان شايب؟ */
  function parse(text, speaker, players) {
    const s = norm(text);
    const mentioned = players.filter(p => p.id !== speaker && s.includes(norm(p.name))).map(p => p.id);
    const claim = /(^|\s)(انا|اني) +(هو )?الشايب/.test(s) || /الشايب (الحقيقي )?انا/.test(s);
    const defend = /(مو|مب|مش|ماهو|ما هو|ليس|ما اشوفه) +(هو +)?(من +)?(ال)?مافيا|بري|اثق|نظيف|مستحيل|لا تصوتون|في حاله|ما سوي شي/.test(s);
    const accuse = !defend && /مافيا|شاك|اشك|مريب|صوتوا|صوتو|كذاب|يكذب|مشبوه|عيني علي|احساسي|اطلعوه|مو مريح/.test(s);
    return { mentioned, claim, defend, accuse, question: /؟|\?|مين|ليش|ليه|وش رايك/.test(text) };
  }

  class BotDriver {
    constructor(game, rng) {
      this.g = game;
      this.rng = rng || Math.random;
      this.timers = new Set();
      this.seenPhase = -1;
      this.seenChat = 0;
      this.accuse = {};   // accuse[من][على]
      this.trust = {};    // دفاعات
      this.claims = [];
      this.spoke = {};
      this.used = new Set();
      this.bias = {};
      this.lastTalk = 0;
    }
    stop() { this.timers.forEach(clearTimeout); this.timers.clear(); }
    later(seconds, fn) {
      const seq = this.g.phaseSeq;
      const t = setTimeout(() => {
        this.timers.delete(t);
        if (!this.g.stopped && this.g.phaseSeq === seq) fn();
      }, seconds * 1000 / this.g.settings.speed);
      this.timers.add(t);
    }
    rand(a, b) { return a + this.rng() * (b - a); }
    one(a) { return a[Math.floor(this.rng() * a.length)]; }
    isBot(p) { return p.bot || p.away; }
    style(p) { return STYLE[p.personality] || STYLE.calm; }
    name(id) { const p = this.g.get(id); return p ? p.name : ''; }

    onUpdate() {
      const g = this.g;
      for (const m of g.chat) {
        if (m.id <= this.seenChat) continue;
        this.seenChat = m.id;
        if (!m.system) this.hear(m);
      }
      if (g.phaseSeq === this.seenPhase) return;
      this.seenPhase = g.phaseSeq;
      this.stop();
      const phase = g.phase;
      if (phase === 'mafia') this.planMafia();
      if (phase === 'shayeb') this.planShayeb();
      if (phase === 'doctor') this.planDoctor();
      if (phase === 'dawn') this.digestNight();
      if (phase === 'discussion') this.planTalk();
      if (phase === 'vote') this.planVote();
    }

    add(table, a, b, w) { (table[a] = table[a] || {})[b] = ((table[a] || {})[b] || 0) + w; }

    hear(m) {
      const info = parse(m.text, m.pid, this.g.players);
      this.spoke[m.pid] = (this.spoke[m.pid] || 0) + 1;
      const t = info.mentioned[0];
      if (info.claim) {
        const mafia = !info.defend;
        if (t) this.claims.push({ by: m.pid, target: t, mafia });
        else this.claims.push({ by: m.pid, target: null, mafia: false });
      } else if (t) {
        if (info.defend) this.add(this.trust, m.pid, t, 1);
        else if (info.accuse) this.add(this.accuse, m.pid, t, 1);
      }
      const speaker = this.g.get(m.pid);
      if (speaker && !this.isBot(speaker) && this.g.phase === 'discussion') this.reply(m, info);
    }

    /* مقدار شك بوت معين في لاعب معين */
    suspicion(me, x) {
      const g = this.g, st = this.style(me);
      const key = me.id + '>' + x.id;
      if (!(key in this.bias)) this.bias[key] = this.rng() * st.noise;
      let s = this.bias[key];
      const view = g.viewFor(me.id);
      if (me.role === 'shayeb') {
        const c = view.me.checks.find(c => c.target === x.id);
        if (c) return c.mafia ? 100 : -100;
      }
      for (const [a, row] of Object.entries(this.accuse)) {
        if (a === me.id) s += (row[x.id] || 0) * 0.5;
        else if (row[x.id]) s += Math.min(row[x.id], 2) * 0.55;
      }
      for (const [a, row] of Object.entries(this.trust)) if (a !== x.id && row[x.id]) s -= Math.min(row[x.id], 2) * 0.4;
      if ((this.accuse[x.id] || {})[me.id]) s += 0.8;
      const claimers = new Set(this.claims.map(c => c.by));
      for (const c of this.claims) {
        if (c.target !== x.id || !g.get(c.by).alive && !c.mafia) continue;
        /* اللي يعرف إنه هو الشايب يعرف إن أي مدّعي ثاني كذاب */
        if (me.role === 'shayeb' && c.by !== me.id) continue;
        const weight = claimers.size > 1 ? 1.6 : 4;
        s += c.mafia ? weight : -weight * 0.7;
      }
      if (claimers.has(x.id)) {
        if (me.role === 'shayeb') s += 6;
        else s += claimers.size > 1 ? 1.2 : -1.5;
      }
      if (!this.spoke[x.id] && g.round > 1) s += 0.35;
      return s;
    }

    ranked(me, pool) {
      return pool.filter(x => x.id !== me.id)
        .map(x => ({ x, s: this.suspicion(me, x) }))
        .sort((a, b) => b.s - a.s);
    }

    threat(x) {
      const g = this.g;
      let s = this.rng() * 1.5;
      if (this.claims.some(c => c.by === x.id)) s += 6;
      for (const m of g.players.filter(p => p.role === 'mafia')) {
        s += ((this.accuse[x.id] || {})[m.id] || 0) * 1.5;
        if (this.claims.some(c => c.target === m.id && c.by === x.id)) s += 3;
      }
      for (const row of Object.values(this.trust)) s += (row[x.id] || 0) * 0.4;
      s += Math.min(this.spoke[x.id] || 0, 6) * 0.12;
      return s;
    }

    planMafia() {
      const g = this.g;
      g.aliveRole('mafia').filter(p => this.isBot(p)).forEach((m, i) => {
        this.later(this.rand(2, 4) + i * 1.5, () => {
          const picks = g.night.picks;
          /* يتبع اختيار زميله إذا سبقه، خصوصاً لو كان إنسان */
          const mate = g.aliveRole('mafia').find(o => o.id !== m.id && picks[o.id]);
          let target = mate && picks[mate.id].target;
          if (!target) {
            const pool = g.alive().filter(p => p.role !== 'mafia');
            target = pool.map(p => ({ p, s: this.threat(p) })).sort((a, b) => b.s - a.s)[0].p.id;
          }
          g.action(m.id, 'pick', target);
          this.later(this.rand(0.8, 2), () => g.action(m.id, 'confirm'));
        });
      });
      /* لو غيّر الزميل البشري رأيه، البوت يلحقه قبل نهاية الوقت */
      this.later(7.5, () => {
        const mafia = g.aliveRole('mafia');
        const human = mafia.find(p => !this.isBot(p) && g.night.picks[p.id]);
        if (!human) return;
        const target = g.night.picks[human.id].target;
        mafia.filter(p => this.isBot(p)).forEach(m => { g.action(m.id, 'pick', target); g.action(m.id, 'confirm'); });
      });
    }

    planShayeb() {
      const g = this.g;
      for (const me of g.aliveRole('shayeb').filter(p => this.isBot(p))) {
        this.later(this.rand(3, 7), () => {
          const done = new Set(g.viewFor(me.id).me.checks.map(c => c.target));
          const pool = g.alive().filter(p => p.id !== me.id && !done.has(p.id));
          const r = this.ranked(me, pool);
          if (r.length) g.action(me.id, 'check', r[0].x.id);
        });
      }
    }

    planDoctor() {
      const g = this.g;
      for (const me of g.aliveRole('doctor').filter(p => this.isBot(p))) {
        this.later(this.rand(3, 7), () => {
          const last = g.viewFor(me.id).me.lastProtected;
          const scores = g.alive().filter(p => p.id !== last).map(p => {
            let s = this.rng() * 3;
            if (this.claims.some(c => c.by === p.id)) s += 4;
            if (p.id === me.id) s += 1.2;
            s += Math.min(this.spoke[p.id] || 0, 6) * 0.15;
            for (const row of Object.values(this.accuse)) if (row[p.id]) s -= 0.2;
            return { p, s };
          }).sort((a, b) => b.s - a.s);
          g.action(me.id, 'protect', scores[0].p.id);
        });
      }
    }

    digestNight() {
      const v = this.g.lastNight && this.g.lastNight.victim;
      if (!v) return;
      for (const t of Object.keys(this.accuse[v] || {})) this.add(this.accuse, v, t, 0.8);
    }

    line(me, key, vars) {
      let pool = LINES[key].filter(l => !this.used.has(l));
      if (!pool.length) pool = LINES[key];
      const raw = this.one(pool);
      this.used.add(raw);
      let text = raw.replace(/\{(\w)\}/g, (_, k) => (vars || {})[k] || '');
      if (key !== 'claim' && key !== 'counter' && this.rng() < 0.3) text = this.one(this.style(me).open) + '، ' + text;
      return text;
    }

    say(me, key, vars) { this.g.say(me.id, this.line(me, key, vars)); }

    planTalk() {
      const g = this.g;
      const bots = g.alive().filter(p => this.isBot(p));
      const span = Math.min(g.settings.discussion * 0.8, 55);
      g.shuffle(bots.slice()).forEach((me, i) => {
        const st = this.style(me);
        for (let n = 0; n < st.talk; n++) {
          const at = 2 + i * (span / 2 / Math.max(1, bots.length)) * st.delay + n * this.rand(10, 18) + this.rand(0, 4);
          if (at < span) this.later(at, () => this.speak(me, n));
        }
      });
    }

    speak(me, n) {
      const g = this.g;
      if (!me.alive) return;
      const others = g.alive().filter(p => p.id !== me.id);
      const view = g.viewFor(me.id);
      const claimed = this.claims.some(c => c.by === me.id);

      if (me.role === 'shayeb') {
        const found = view.me.checks.find(c => c.mafia && g.get(c.target).alive);
        if (found && !claimed) return this.say(me, 'claim', { t: this.name(found.target) });
        const clean = view.me.checks.find(c => !c.mafia && g.get(c.target).alive &&
          Object.values(this.accuse).some(r => r[c.target]));
        if (clean && n > 0 && this.rng() < 0.5) return this.say(me, 'clear', { t: this.name(clean.target) });
      }
      const claim = [...this.claims].reverse().find(c => c.mafia && c.target && g.get(c.target).alive && g.get(c.by).alive && c.by !== me.id);
      if (claim) {
        if (me.role === 'mafia' && !claimed && (claim.target === me.id || g.get(claim.target).role === 'mafia') && this.rng() < 0.55)
          return this.say(me, 'counter', { t: this.name(claim.by) });
        if (claim.target === me.id) return this.say(me, 'defendSelf', { a: this.name(claim.by) });
        if (new Set(this.claims.map(c => c.by)).size > 1) return this.say(me, 'doubtClaim');
        if (me.role === 'citizen' || me.role === 'doctor') return this.say(me, 'believe', { a: this.name(claim.by), t: this.name(claim.target) });
      }
      const accuser = others.find(o => (this.accuse[o.id] || {})[me.id]);
      if (accuser && this.rng() < 0.65) return this.say(me, 'defendSelf', { a: this.name(accuser.id) });

      const victim = g.lastNight && g.lastNight.victim;
      if (n === 0 && this.rng() < 0.45) {
        if (g.round === 1 && this.rng() < 0.5) return this.say(me, 'firstDay');
        return victim ? this.say(me, 'deathNight', { v: this.name(victim) }) : this.say(me, 'savedNight');
      }
      /* المافيا ما تهاجم زميلها، وتدفع الشك على الأبرياء */
      const pool = me.role === 'mafia' ? others.filter(o => o.role !== 'mafia') : others;
      const r = this.ranked(me, pool);
      if (!r.length) return;
      const t = r[0].x;
      if (r[0].s <= -1) return this.say(me, 'unsure');
      const follower = others.find(o => o.id !== t.id && (this.accuse[o.id] || {})[t.id]);
      if (victim && (this.accuse[victim] || {})[t.id] && this.rng() < 0.6) {
        this.add(this.accuse, me.id, t.id, 0);
        return this.say(me, 'accuseVictim', { v: this.name(victim), t: t.name });
      }
      if (follower && this.rng() < 0.5) return this.say(me, 'accuseFollow', { a: follower.name, t: t.name });
      const quiet = pool.filter(p => !this.spoke[p.id]);
      if (quiet.length && this.rng() < 0.25) return this.say(me, 'accuseQuiet', { t: this.one(quiet).name });
      const safe = r[r.length - 1];
      if (n > 0 && safe.s < 0 && (this.accuse[safe.x.id] || r.length > 2) && this.rng() < 0.2) return this.say(me, 'defendOther', { t: safe.x.name });
      this.say(me, 'accuse', { t: t.name });
    }

    reply(m, info) {
      const g = this.g;
      if (Date.now() - this.lastTalk < 2500 / g.settings.speed) return;
      let me = info.mentioned.map(id => g.get(id)).find(p => p && p.alive && this.isBot(p));
      let kind = me && (info.accuse || info.claim) && !info.defend ? 'defend' : me && info.question ? 'answer' : null;
      if (!me && (info.question || info.accuse) && this.rng() < 0.7) {
        const pool = g.alive().filter(p => this.isBot(p) && p.id !== info.mentioned[0]);
        me = pool.length ? this.one(pool) : null;
        kind = info.mentioned[0] ? 'react' : 'answer';
      }
      if (!me || !kind) return;
      this.lastTalk = Date.now();
      this.later(this.rand(1.5, 3.5), () => {
        if (!me.alive) return;
        if (kind === 'defend') {
          if (me.role === 'mafia' && info.claim && !this.claims.some(c => c.by === me.id) && this.rng() < 0.6)
            return this.say(me, 'counter', { t: this.name(m.pid) });
          return this.say(me, 'defendSelf', { a: this.name(m.pid) });
        }
        if (kind === 'react') return this.say(me, 'react', { t: this.name(info.mentioned[0]) });
        const pool = g.alive().filter(p => me.role !== 'mafia' || p.role !== 'mafia');
        const r = this.ranked(me, pool);
        this.say(me, r.length && r[0].s > 0.5 ? 'answer' : 'unsure', { t: r.length ? r[0].x.name : '' });
      });
    }

    planVote() {
      const g = this.g;
      for (const me of g.alive().filter(p => this.isBot(p))) {
        this.later(this.rand(2, Math.min(14, g.settings.voteTime * 0.6)), () => {
          let pool = g.alive().filter(p => p.id !== me.id);
          if (g.candidates) pool = pool.filter(p => g.candidates.includes(p.id));
          if (me.role === 'mafia') {
            /* يضحي بزميله أحياناً لو صار مكشوف */
            const exposed = this.claims.some(c => c.mafia && g.get(c.target || '')?.role === 'mafia');
            const inno = pool.filter(p => p.role !== 'mafia');
            if (inno.length && !(exposed && this.rng() < 0.3)) pool = inno;
          }
          const r = this.ranked(me, pool);
          g.action(me.id, 'vote', r.length ? r[0].x.id : 'skip');
        });
      }
    }
  }

  return { BotDriver, CAST, parse };
});
