/* 여행 페이지 점검. 고친 뒤 커밋하기 전에 돌린다. 경고가 0개여야 올린다.
   쓰는 법: node .claude/skills/travel-page/check.js kyoto            모두 점검(1분 안)
            node .claude/skills/travel-page/check.js kyoto 3.20       그날을 처음부터 끝까지 읽기 좋게 보여 준다(일정을 바꾼 날은 꼭 읽는다)
            node .claude/skills/travel-page/check.js kyoto --fast     화면 시험 없이 글 · 시각 · 영업시간만
            node .claude/skills/travel-page/check.js kyoto --shots    눈으로 볼 화면 사진도 찍는다
   경고 = 꼭 고친다 · 채울 것 = 비어 있다 · 살펴볼 것 = 맞는지 읽어 본다.
   이스탄불 · 해남(옛 방식 페이지)은 old/의 점검을 부른다. */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const L = require('./lib.js'), { compose, table } = require('./build.js');

/* ---------- 글 규칙: [찾을 모양, 알림] ---------- */
const TITLE = [[/[:：]/, '제목에 콜론을 쓰지 않는다'], [/[()]/, '제목에 괄호 설명을 쓰지 않는다'], [/선택|예정|또는/, '제목은 하는 일이나 장소 이름만 쓴다(선택 · 예정 없이)'], [/^호텔 (조식|아침)/, '호텔 조식 카드는 두지 않는다'], [/^(아침|점심|저녁)$/, '끼니는 아침식사 · 점심식사 · 저녁식사로 쓴다']];
const POLITE = [/(요|죠|습니다|세요)[.!]?$/, '~한다 · ~이다로 쓴다'];
const ANY = [
  [/(^|[^\d/.])(1[0-2]|[1-9])\/([12]?\d|3[01])(?![\d/])/, '날짜는 3.20처럼 쓴다(/ 아님)'],
  POLITE,
  [/안 (해|챙겨|가|사|들러)도 (된다|괜찮)|하지 않아도 (된다|괜찮)/, '하지 않아도 되는 것은 쓰지 않는다'],
  [/편한 (신발|운동화)|바람막이|우산을? 챙|가방(은|을)? 앞으로/, '누구나 아는 준비물 · 주의는 쓰지 않는다'],
  [/010[-\s]?\d{4}[-\s]?\d{4}|여권 ?번호|예약 ?번호|예약자|비밀번호|아파트|\d+동 \d+호/, '모두가 볼 수 있는 페이지다. 개인정보(전화 · 여권 · 예약번호 · 예약자 · 집)는 쓰지 않는다']
];
const KEY = [
  [/^(?!\d{1,2}:\d{2}에 .*(나선다|모인다)\. ).*다\. ?\S/, '불렛 하나에 문장 하나만 쓴다'], [/^\d{1,2}:\d{2}에 .*(나선다|모인다)\. .*약/, '나서는 시각과 이동 시간은 첫 카드에 저절로 붙는다. 이 불렛은 지우고 필요하면 go만 쓴다'], [/(하기|함|음|임)\.?$/, '~하기 · ~함 대신 ~한다 · ~이다로 쓴다'], [/^[A-C][.)]\s/, 'A. B. 대신 "~하면 …"으로 쓴다'],
  [/아래 (중|에서) |중(에서)? 한 (곳|가지)(에서|를|을)|선택 일정/, '후보 안에서 꼭 고르게 쓰지 않는다'],
  [/바꿔 예매|취소(돼|되)어|원래(는| 계획)|변경(돼|되)|미뤄(져|졌)|늦어져/, '일정을 바꾼 이력은 쓰지 않는다'],
  [/환승|\d번 (출구|버스)|정류장에서|(왼|오른)쪽으로 (돌|꺾)|\d+ ?(km|m)(?![a-z가-힣])/, '길과 노선은 쓰지 않는다(지도로 찾는다)']
];
const CARD = [[/구글 (지도|리뷰)(에|는|의)|가이드(가|에서) (고른|추천)|블로그(에|에서)|리뷰에 따르면/, '출처나 확인 과정은 쓰지 않는다']];
/* 여는 시간이 따로 없는 곳 */
const OPEN = /해변|해수욕장|거리|골목|(^|\s)길|길$|광장|다리$|대교|마을|호수|강변|바닷가|역$/;
const DEEP = /모스크|성당|교회|궁|박물관|미술관|사원|절|신사|성(채)?$|시장|바자르|유적|동네|거리|골목|마을/;

/* ---------- 데이터 점검 ---------- */
function data(d, r, only) {
  const warn = [], todo = [], read = [], { trip, by } = d, hit = (rules, text, tag) => rules.forEach(([re, msg]) => { if (re.test(text)) warn.push(`${tag}: ${msg} → ${String(text).slice(0, 46)}`); });
  const attached = new Set(), spots = new Set();
  d.days.filter(x => !only || x.id === only).forEach(day => {
    if (!day.title) todo.push(`${day.md}: 그날 제목(title)`);
    if (!day.stops.length) todo.push(`${day.md}: 일정 카드가 없다`);
    day.issues.forEach(x => (/모자란다/.test(x.text) ? warn : read).push(x.text));
    const holiday = (trip.holidays || {})[day.date], light = s => { const pos = s.pos || day.pos; return pos ? L.sun(day.date, pos, day.tz) : null; };
    const visit = [...new Set(day.stops.filter(s => s.card && !trip.hotels.includes(s.card.id)).map(s => s.card.title))];
    if (holiday && visit.length) read.push(`${day.md}은 공휴일이다(${holiday}). 이날 가는 곳이 여는지 확인한다: ${visit.join(', ')}`);
    day.stops.forEach((s, i) => {
      const o = day.line[i], tag = `${day.md} ${o.t} "${s.title}"`, prev = day.stops[i - 1];
      [s.place, ...s.rel].forEach(x => attached.add(x)); spots.add(s.near);
      const house = /(^|\s)집(\s|$)/.test(s.title);
      hit(TITLE, s.title, tag);
      if (!s.key.length) todo.push(`${tag}: 설명(key)`);
      if (s.meal && s.tbd && !s.rel.some(x => by[x].tab === '맛집')) todo.push(`${tag}: 고를 수 있는 후보 식당(rel)`);
      if (s.key.length > 5) warn.push(`${tag}: 불렛이 ${s.key.length}개다. 핵심 1~3개만 남기고 나머지는 장소 카드로 옮긴다`);
      s.key.forEach(k => { hit([...KEY, ...ANY, ...CARD], k, tag); if (!/[.다]$/.test(k.trim())) warn.push(`${tag}: ~한다 · ~이다로 끝낸다 → ${k.slice(-24)}`); });
      if (house) { if (s.map) warn.push(`${tag}: 모두가 볼 수 있는 페이지라 집에는 지도를 달지 않는다`); } else if (!s.map) { if (!s.noMap) todo.push(`${tag}: 지도(place나 near)`); } else if (!L.isPlaceUrl(s.map)) warn.push(`${tag}: 지도는 장소 화면 주소여야 한다(길찾기 · 검색 · 좌표 아님) → ${s.map.slice(0, 70)}`);
      if (!s.shown && s.photo !== false && !L.PLAIN.test(s.title)) todo.push(`${tag}: 사진`);
      if (/모스크/.test(s.title)) read.push(`${tag}: 모스크 구경은 일정에 넣지 않는다(예약한 투어는 괜찮다)`);
      /* 문 여는 시간: 그 카드의 장소, 끼니면 후보 식당까지 */
      if (o.start != null) {
        const bad = c => L.openProblem(c.hours, (day.weekday + Math.floor(o.start / 1440)) % 7, o.start, o.end);
        if (s.card && (s.card.tab === '장소' || s.card.tab === '맛집')) { const x = bad(s.card); if (x) warn.push(`${tag}: ${s.card.title} ${x}`); else if (x == null && !OPEN.test(s.card.title)) todo.push(`${s.card.id} ${s.card.title}: ${day.w}요일 ${s.card.tab === '맛집' ? '영업시간' : '여는 시간'}(hours)`); }
        s.rel.map(x => by[x]).filter(c => c.tab === '맛집').forEach(c => { const x = L.openProblem(c.hours, (day.weekday + Math.floor(o.start / 1440)) % 7, o.start, o.start); if (x) read.push(`${tag}: 후보 ${c.title} — ${x}`); });
        /* 해 뜨고 지는 때를 보러 가는 카드 */
        if (/일출|일몰|노을|석양|해돋이/.test(s.title) && light(s)) { const up = /일출|해돋이/.test(s.title), t = light(s)[up ? 'rise' : 'set'], end = o.end == null ? o.start + 30 : o.end; if (o.start > t || end < t) warn.push(`${tag}: 그날 해는 ${L.clock(t)}에 ${up ? '뜬다' : '진다'}`); }
      }
      /* 거리에 비해 이동 시간이 맞지 않는 곳 · 갔다가 되돌아오는 순서 */
      const from = i ? prev.pos : (by[day.start] || {}).pos, g = o.go[0];
      if (from && s.pos && g && g.mode !== '비행기') { const far = L.km(from, s.pos), speed = far / (g.hi / 60); if (speed > (g.mode === '도보' ? 6 : 130)) warn.push(`${tag}: 앞 카드에서 ${far.toFixed(1)}km인데 ${g.mode} ${L.fmtMin(g.hi)}이다`); }
      const a = i > 1 && day.stops[i - 2].pos, b = i > 1 && prev.pos;
      if (a && b && s.pos && ![day.stops[i - 2].spot, s.spot].some(x => trip.hotels.includes(x))) { const ab = L.km(a, b), bc = L.km(b, s.pos), ac = L.km(a, s.pos); if (Math.min(ab, bc) > 2 && ac < Math.min(ab, bc) * .4) read.push(`${day.md} ${day.stops[i - 2].title} → ${prev.title} → ${s.title}: 멀리 갔다가 되돌아온다. 순서를 바꾸면 덜 움직인다`); }
      /* 시각이 바뀌었는데 글 속 시각은 그대로인 곳 */
      s.key.filter(k => !/닫|문을|연다|여는|기한|영업|운영|입장|막차|셔틀|다음 날|\d~\d/.test(k)).forEach(k => (k.match(/\d{1,2}:\d{2}/g) || []).forEach(t => { const m = L.toMin(t); if (o.start != null && (m < o.start - 60 || m > (o.end || o.start) + 60)) read.push(`${tag}: 글에 ${t}이 있다. 지금 시각과 맞는지 본다 → ${k.slice(0, 40)}`); }));
    });
    d.hops.filter(h => h.day === day && h.rough).forEach(h => read.push(`${day.md} ${day.stops[h.stop].title}: 대중교통 시간을 못 찾아 택시나 도보만 적었다(route.js를 다시 돌려 본다)`));
    d.hops.filter(h => h.day === day && !h.found && !h.rough).forEach(h => todo.push(`${day.md} ${(by[h.from] || {}).title || '앞 카드'} → ${day.stops[h.stop].title}: 이동 시간(route.js를 돌리거나 go를 쓴다)`));
  });
  if (only) return { warn, todo, read };
  L.arr(trip.hotel).filter(x => !by[x]).forEach(x => todo.push(`숙소 카드(id ${x}): place.js --add "정보:여행 정보" ${x}="숙소 이름"으로 넣는다. 그래야 아침 이동 시간을 찾는다`));

  const mds = new Set(d.days.map(x => x.md));
  d.cards.forEach(c => {
    const tag = `${c.id} ${c.title}`, spot = c.tab === '장소' || c.tab === '맛집', used = attached.has(c.id);
    /* near로 위치만 빌려 쓰는 카드는 글이 없어도 된다 */
    if (!used && spots.has(c.id) && (trip.kind === 'short' || c.tab === '이동') && ![c.about, c.memo, c.caution, c.blocks].some(x => L.arr(x).length)) return;
    const lines = [...L.arr(c.about), ...L.arr(c.memo), ...L.arr(c.caution), ...L.arr(c.where)], rows = L.arr(c.rows);
    hit(TITLE.slice(0, 2), c.title, tag);
    lines.forEach(x => hit([...ANY, ...CARD], x, tag));
    /* 표에는 현지어 뜻(안녕하세요)처럼 존댓말이 들어갈 수 있다 */
    [...L.arr(c.blocks), { rows }].forEach(b => (JSON.stringify(b).match(/"[^"]*[가-힣][^"]*"/g) || []).forEach(x => hit([...ANY.filter(r => !b.table || r !== POLITE), ...CARD], x.slice(1, -1), tag)));
    if (trip.map === 'google' && /[가-힣]/.test(c.address || '')) warn.push(`${tag}: 주소는 현지어로만 쓴다 → ${c.address}`);
    rows.filter(x => /머무는 시간|영업 상태|영업시간|^운영$|^주소$|^전화$/.test(x[0])).forEach(x => warn.push(`${tag}: ${/머무는|상태/.test(x[0]) ? `'${x[0]}' 줄은 두지 않는다` : `'${x[0]}' 줄은 rows가 아니라 hours · address · phone 칸에 쓴다`}`));
    if (c.map && !L.isPlaceUrl(c.map)) warn.push(`${tag}: 지도는 장소 화면 주소여야 한다 → ${c.map.slice(0, 70)}`);
    if (c.tab === '음식' && c.map) warn.push(`${tag}: 음식 카드에는 지도를 달지 않는다`);
    if (used && spot && c.hours && !L.parseHours(c.hours)) read.push(`${tag}: 시간을 읽을 수 없어 휴무일을 못 맞춰 본다 → "${c.hours}" ("화~일 10:00~18:00 · 월 휴무"처럼 쓴다)`);
    if ((trip.kind === 'short' || c.tab === '이동') && !used) warn.push(`${tag}: 어느 일정 카드에도 붙어 있지 않아 화면에 나오지 않는다(rel에 넣는다)`);
    if (spot) {
      const no = c.map === false ? [] : [['address', '주소'], ['map', '지도'], ['pos', '위치']].filter(x => !c[x[0]]).map(x => x[1]);
      if (no.length) todo.push(`${tag}: ${no.join(' · ')} (place.js --add로 채운다)`);
      if (!L.arr(c.about).length) todo.push(`${tag}: 어떤 곳(about)`);
      else if (c.tab === '장소' && used && DEEP.test(c.title) && L.arr(c.about).length < 2) todo.push(`${tag}: 배경 이야기(누가 · 언제 · 왜 지었나, 지금은 어떤 곳인가)를 문단으로 더 쓴다`);
    }
    if (c.tab === '음식' && trip.lang !== 'ko' && !c.local) todo.push(`${tag}: 주문할 때 보여줄 현지어(local)`);
    if ((spot || c.tab === '음식') && c.photo !== false && !r.data.cards.find(x => x.id === c.id).ph) todo.push(`${tag}: 사진`);
    /* 일정을 옮겼는데 카드 글에 옛 날짜가 남은 곳 */
    if (c.dates.length) lines.forEach(x => (x.match(/(?<![\d.])\d{1,2}\.\d{1,2}(?![\d.%])/g) || []).filter(t => mds.has(t) && !c.dates.some(z => z[0] === t)).forEach(t => read.push(`${tag}: 글에는 ${t}, 일정은 ${c.dates.map(z => z[0]).join(' · ')}이다 → ${x.slice(0, 40)}`)));
  });
  [...d.days.flatMap(x => x.stops.flatMap(z => z.key.map(k => [`${x.md} "${z.title}"`, k]))), ...d.cards.flatMap(c => [...L.arr(c.memo), ...L.arr(c.caution)].map(k => [`${c.id} ${c.title}`, k]))].filter(x => /필요(는|가)? 없다/.test(x[1])).forEach(x => read.push(`${x[0]}: 하지 않아도 되는 것이면 뺀다 → ${x[1].slice(0, 46)}`));
  L.arr(trip.check).forEach(g => L.arr(g.items).forEach(x => hit(ANY, L.arr(x).join(' '), `체크리스트 ${g.title}`)));
  Object.entries(d.photos).forEach(([n, p]) => { if (!fs.existsSync(d.photoFile(n))) warn.push(`photos/${n}.webp가 없다(photos.json에는 있다)`); else if (!p.alt || !p.credit) warn.push(`photos/${n}.webp: ${!p.alt ? '사진 설명(alt)' : '출처(credit)'}이 없다`); });
  fs.readdirSync(path.join(d.dir, 'photos')).filter(f => f.endsWith('.webp')).forEach(f => { const n = f.slice(0, -5); if (!d.photos[n]) warn.push(`photos/${f}: photos.json에 설명과 출처를 적는다`); if (!r.used.has(n)) read.push(`photos/${f}: 어느 카드도 쓰지 않는다`); });
  if (!fs.existsSync(path.join(d.dir, 'index.html')) || fs.readFileSync(path.join(d.dir, 'index.html'), 'utf8') !== r.html) warn.push('index.html이 지금 데이터와 다르다. build.js를 돌린다');
  return { warn, todo, read };
}

/* ---------- 하루 읽기 ---------- */
function readDay(d, day) {
  console.log(table(d, day.id));
  day.stops.forEach((s, i) => {
    const o = day.line[i];
    console.log(`\n■ ${o.t} ${s.title}${o.stay ? ` · ${o.stay}` : ''}`);
    [...s.key, ...(s.auto ? [s.auto] : [])].forEach(k => console.log('  · ' + k));
    [s.card, ...s.rel.map(x => d.by[x])].filter(Boolean).forEach(c => console.log(`  ＋ ${c.title} (${c.tab})${c.hours ? ` · ${c.hours}` : ''}${L.arr(c.memo).map(m => '\n      메모 ' + m).join('')}${L.arr(c.caution).map(m => '\n      주의 ' + m).join('')}`));
  });
}
/* 같은 알림이 여러 화면에서 나오면 하나로 묶는다 */
function fold(list) {
  const m = new Map();
  list.forEach(x => { const i = x.indexOf(': '), k = x.slice(i + 2).replace(/\d+px 넘친다/, 'px 넘친다'); if (!m.has(k)) m.set(k, [x, 0]); m.get(k)[1]++; });
  return [...m.values()].map(([x, n]) => n > 1 ? `${x} (비슷한 곳 ${n - 1}개 더)` : x);
}
const print = (name, list) => { if (!list.length) return; console.log(`\n${name} ${list.length}`); list.forEach(x => console.log('  - ' + x)); };

module.exports = { data };
if (require.main === module) (async () => {
  const args = process.argv.slice(2), name = args.find(x => !x.startsWith('--')), md = args.find(x => /^\d{1,2}\.\d{1,2}$/.test(x));
  if (!name) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace('/* ', '')); return; }
  if (!L.isNew(name)) {
    const files = ['check.js', ...(name === 'istanbul' ? ['audit.js'] : [])];
    files.forEach(f => { console.log(`(옛 방식) old/${f} ${name}`); process.exitCode = spawnSync('node', [path.join(__dirname, 'old', f), name, ...args.filter(x => /^d\d{4}$/.test(x))], { stdio: 'inherit' }).status || process.exitCode; });
    return;
  }
  const d = L.load(name), r = compose(d), day = md && d.days.find(x => x.md === md);
  if (r.errors.length) { print('경고', r.errors); process.exitCode = 1; return; }
  if (md && !day) { console.log(`${md}은 이 여행 날짜가 아니다`); return; }
  if (day) readDay(d, day);
  const out = data(d, r, day && day.id), screen = day || args.includes('--fast') ? { warn: [], note: [] } : await require('./screen.js')(d, args.includes('--shots') ? path.join(require('os').tmpdir(), 'travel-shots', d.id) : '');
  const warn = [...new Set(out.warn), ...fold(screen.warn)];
  print('경고', warn); print('채울 것', [...new Set(out.todo)]); print('살펴볼 것', [...new Set(out.read)]);
  if (screen.note.length) console.log('\n' + screen.note.join(' · '));
  console.log(warn.length ? `\n${d.id}: 경고 ${warn.length}개를 고친다` : `\n${d.id}: 경고 0개${out.todo.length ? ` · 채울 것 ${new Set(out.todo).size}개` : ''}`);
  if (warn.length) process.exitCode = 1;
})();
