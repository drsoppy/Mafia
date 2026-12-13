// يبني نسخة ملف واحد (ضد الكمبيوتر فقط) تفتح بالمتصفح مباشرة بدون سيرفر
const fs = require('fs');
const read = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const html = read('public/index.html');
const fonts = html.match(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis[^>]+>/)[0];
const body = html.match(/<body[^>]*>([\s\S]*?)<script src=/)[1];
const scripts = ['shared/engine.js', 'shared/bots.js', 'public/app.js'].map(f => `<script>\n${read(f)}</script>`).join('\n');
const inner = `<title>مافيا</title>
<meta name="claude:search" content="لعبة مافيا عربية ضد الكمبيوتر: أدوار سرية، ليل ونهار، نقاش وتصويت. Arabic Mafia / Werewolf party game against computer players.">
${fonts}
<style>\n${read('public/style.css')}</style>
<script>window.MAFIA_STANDALONE = true; document.documentElement.lang = 'ar'; document.documentElement.dir = 'rtl'; document.body && (document.body.dataset.mood = 'home');</script>
${body}
${scripts}`;
fs.mkdirSync(__dirname + '/dist', { recursive: true });
fs.writeFileSync(__dirname + '/dist/page.html', inner);
fs.writeFileSync(__dirname + '/dist/mafia-solo.html', `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head>
<body data-mood="home">\n${inner}\n</body></html>`);
console.log('dist/mafia-solo.html');
