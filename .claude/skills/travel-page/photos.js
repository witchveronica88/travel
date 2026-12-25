/* 사진이 없는 카드를 찾는다. 사진 넣는 방법은 같은 폴더의 PHOTOS.md.
   쓰는 법: node .claude/skills/travel-page/photos.js kyoto [--used]     (--used: 이미 있는 사진 목록도) */
const path = require('path'), { spawnSync } = require('child_process');
const L = require('./lib.js'), { compose } = require('./build.js');
const [name, ...rest] = process.argv.slice(2);
if (!name) console.log('쓰는 법: node .claude/skills/travel-page/photos.js <여행 폴더> [--used]');
else if (!L.isNew(name)) process.exitCode = spawnSync('node', [path.join(__dirname, 'old/photos.js'), name, ...rest], { stdio: 'inherit' }).status;
else {
  const d = L.load(name), r = compose(d), used = new Set(d.days.flatMap(x => x.stops.flatMap(s => [s.place, ...s.rel])));
  const show = (title, list) => { console.log(`\n${title} ${list.length}개`); list.forEach(x => console.log('  - ' + x)); };
  const none = c => ['장소', '맛집', '음식'].includes(c.tab) && c.photo !== false && !r.data.cards.find(x => x.id === c.id).ph, label = c => `${c.id}  "${c.title}"${c.local ? ` (${c.local})` : ''} · ${c.tab}`;
  /* 일정 카드는 자기 장소나 함께 붙은 음식 · 장소의 사진을 저절로 쓴다. 끼니 카드는 음식 카드 사진만 쓴다 */
  show('사진이 안 뜨는 일정 카드', d.days.flatMap(x => x.stops.map((s, i) => [x, s, i])).filter(([, s]) => !s.shown && s.photo !== false && !L.PLAIN.test(s.title)).map(([x, s, i]) => `${x.md} ${x.line[i].t} "${s.title}"${s.card ? ` → 카드 ${s.card.id}에 넣으면 뜬다` : s.meal ? ' → 함께 붙은 음식 카드에 넣거나 photo로 대표 음식 사진' : ' → photo로 직접'}`));
  show('일정에 붙은 카드 가운데 사진 없는 것', d.cards.filter(c => used.has(c.id) && none(c)).map(label));
  show('그 밖의 카드 가운데 사진 없는 것', d.cards.filter(c => !used.has(c.id) && none(c)).map(label));
  if (rest.includes('--used')) show('이미 있는 사진', Object.entries(d.photos).map(([n, p]) => `${n}  ${p.alt} · ${p.credit} · ${p.license}`));
}
