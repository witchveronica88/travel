/* 여행 페이지를 만든다. trip.js · cards.js · photos/ 를 고친 뒤마다 돌린다.
   쓰는 법: node .claude/skills/travel-page/build.js kyoto      (한 여행)
            node .claude/skills/travel-page/build.js --all      (engine/을 고친 뒤 새 틀의 여행 모두)
   만드는 것: index.html · sw.js · manifest.webmanifest · icon-180.png · icon-512.png (모두 직접 고치지 않는다) */
const fs = require('fs'), path = require('path');
const L = require('./lib.js');
const ENGINE = path.join(__dirname, 'engine'), read = f => fs.readFileSync(path.join(ENGINE, f), 'utf8');
const { arr } = L;

/* ---------- 카드 안 덩어리 ---------- */
/* {h:"제목", p·ul·ol·rows·table·order·links: …} · {ticket:"가는 편", date, rows, note} · {photo:"파일 이름", tall} */
function block(b, card, photo) {
  const h = b.h ? { h: b.h } : {};
  if (b.p) return { ...h, t: 'p', i: arr(b.p) };
  if (b.ticket) return { ...h, t: 'ticket', n: b.ticket, d: b.date, i: b.rows || [], x: b.note };
  if (b.photo) { const p = photo(b.photo); return p ? { ...h, t: 'photo', p, tall: b.tall || p.tall } : null; }
  for (const t of ['ul', 'ol', 'rows', 'table', 'links']) if (b[t]) return { ...h, t, i: b[t] };
  if (b.order) return { ...h, t: 'order', i: b.order };
  throw new Error(`${card.id}: 덩어리를 읽을 수 없다 → ${JSON.stringify(b).slice(0, 80)}`);
}
/* 펼친 순서는 어느 카드든 같다: (사진) → 어떤 곳 → 메모 → 정보 → 주의할 점 → (아이콘) */
function blocksOf(c, photo) {
  const eat = c.tab === '맛집', food = c.tab === '음식', spot = eat || c.tab === '장소', out = [];
  const put = (t, h, v) => { const i = arr(v); if (i.length) out.push({ t, ...(h ? { h } : {}), i }); };
  put('p', food ? '어떤 음식' : spot ? '어떤 곳' : '', c.about);
  if (food) {
    if (c.local) out.push({ t: 'order', h: '주문할 때 보여주기', i: c.local });
    put('p', '먹는 곳', c.where);
  }
  if (!spot) arr(c.blocks).forEach(b => out.push(block(b, c, photo)));
  put('ul', '메모', c.memo);
  if (spot) arr(c.blocks).forEach(b => out.push(block(b, c, photo)));
  const info = [
    ...(food ? [] : [['현지 이름', c.local]]),
    ['주소', c.address], [eat ? '영업시간' : '운영', c.hours], [eat ? '가격대' : food ? '가격' : '요금', c.price], ['가는 법', c.how], ['전화', c.phone], ...arr(c.rows && c.rows.length ? c.rows : null)
  ].filter(r => r[1]);
  if (info.length) out.push({ t: 'rows', h: '정보', i: info });
  put('ul', '주의할 점', c.caution);
  /* 여행의 말(lang)과 다른 나라 카드는 현지어 칸에 그 나라 말을 표시한다 */
  if (c.lang) out.forEach(b => { if (b && (b.t === 'rows' || b.t === 'order')) b.l = c.lang; });
  return out.filter(Boolean);
}

/* ---------- 색 ---------- */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (a, b, k) => hex(rgb(a).map((x, i) => x * k + rgb(b)[i] * (1 - k)));
const lum = h => { const [r, g, b] = rgb(h).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
function accentCSS(accent, errors) {
  if (!accent) return '';
  const [light, dark] = accent, set = (a, card, on, k) => { const soft = mix(a, card, k); [[a, card, '카드 위 강조색 글자'], [a, soft, '옅은 강조 바탕 위 글자'], [on, a, '강조색 위 글자']].forEach(([x, y, what]) => { if (contrast(x, y) < 4.5) errors.push(`강조색 ${a}: ${what} 대비가 ${contrast(x, y).toFixed(1)}이다(4.5 이상이어야 한다)`); }); return `:root{--accent:${a};--accent-soft:${soft};--disclosure-bg:${mix(a, card, .07)};--on-accent:${on}}`; };
  return `\n/* 이 여행의 강조색 */\n${set(light, '#FFFFFF', '#FFFFFF', .09)}\n@media(prefers-color-scheme:dark){${set(dark, '#1C2226', '#0D1012', .12)}}\n`;
}

/* ---------- 앱에 넘길 데이터 ---------- */
const INFO_ORDER = ['여행 정보', '여행 팁', '식사', '길거리 간식', '달콤한 것', '마실 것'];
/* 일정 카드 아래 ＋ 줄 순서: 지역 → 그 카드의 장소 → 함께 볼 곳 → 맛집 → 음식 → 이동 → 정보. 같은 종류 안에서는 가이드가 고른 곳이 먼저, 그다음 적은 순서 */
const rank = (c, own) => (c.region ? 0 : c.id === own ? 1 : 2 + L.TABS.indexOf(c.tab)) * 2 + (c.guide ? 0 : 1);
function compose(d) {
  const { trip, cards, by, days, photos } = d, errors = [...d.errors], used = new Set();
  const photo = name => {
    const file = d.photoFile(name), p = photos[name] || {};
    if (!fs.existsSync(file)) return null;
    used.add(name);
    return { s: `photos/${name}.webp?v=${L.sha(fs.readFileSync(file))}`, a: p.alt || (by[name] || {}).title || '', ...(p.tall ? { tall: 1 } : {}) };
  };
  const nav = (name, pos) => trip.nav && pos ? { nav: [name, pos[0], pos[1]] } : {};
  const ph = {};
  /* 가게 카드가 음식 카드의 사진을 빌려 쓰면(photo: '음식 카드 id') 그 가게 것이 아니라는 말을 붙인다 */
  const sample = c => c.photo && c.tab !== '음식' && (by[c.photo] || {}).tab === '음식';
  cards.forEach(c => { const p = c.photo === false ? null : photo(c.photo || c.id); ph[c.id] = p && sample(c) && !/예시/.test(p.a) ? { ...p, a: p.a + ' (예시 사진)' } : p; });
  const order = (list, key) => list.map((c, i) => [c, i]).sort((a, b) => key(a[0]) - key(b[0]) || a[1] - b[1]).map(x => x[0]);

  const outCards = order(cards, c => (c.region ? 0 : 2) + (c.guide ? 0 : 1)).map(c => {
    let b = [];
    try { b = blocksOf(c, photo); } catch (e) { errors.push(e.message); }
    const group = c.group || (c.tab === '정보' ? '여행 정보' : c.tab === '음식' ? '식사' : c.tab === '이동' ? '' : '기타');
    const sub = c.sub != null ? c.sub : c.tab === '음식' ? c.local || '' : [c.local !== c.title && c.local, c.area, c.level, c.rating && '평점 ' + c.rating].filter(Boolean).join(' · ');
    const tel = trip.phone && c.phone ? { tel: 'tel:' + (String(c.phone).match(/\+?\d[\d\s-]{6,}\d/) || [''])[0].replace(/[\s-]/g, '') } : {};
    return { id: c.id, tab: c.tab, g: group, title: c.title, sub, dates: c.tab === '장소' || c.tab === '맛집' ? c.dates : [], ...(c.map ? { map: c.map } : {}), ...tel, ...nav(c.title, c.pos), ...(ph[c.id] ? { ph: ph[c.id] } : {}), b };
  });

  const outDays = days.map(day => ({
    id: day.id, md: day.md, date: day.date, w: day.w, title: day.title || '',
    stops: day.stops.map((s, i) => {
      const o = day.line[i], rel = s.rel.map(x => by[x]);
      /* 사진: 정해 둔 것 → 그 카드의 장소 → 함께 붙은 음식 → 함께 붙은 장소. 끼니 카드에는 후보 식당 사진을 쓰지 않는다 */
      const auto = [s.card, ...rel.filter(c => c.tab === '음식'), ...(s.meal ? [] : rel.filter(c => c.tab === '장소'))].filter(c => c && ph[c.id])[0];
      const pics = s.photo === false ? [] : s.photo ? arr(s.photo).map(photo).filter(Boolean) : auto ? [ph[auto.id]] : [];
      s.shown = pics.length;
      const more = order([...(s.card ? [s.card] : []), ...rel], c => rank(c, s.place)).map(c => c.id);
      return { t: o.t, title: s.title, key: [...s.key, ...(s.auto ? [s.auto] : [])], stay: o.stay, dep: o.dep != null ? L.clock(o.dep) : '', go: L.fmtGo(o.go), ...(s.map ? { map: s.map } : {}), ...nav((s.card || {}).title || s.title, s.pos), ...(s.place ? { own: s.place } : {}), more, ph: pics, ...(s.links ? { links: s.links } : {}), ...(s.tbd ? { tbd: 1 } : {}) };
    })
  }));

  /* 서브 탭: trip.js의 groups에 적은 순서가 먼저, 나머지는 카드가 나온 순서 */
  const groups = {};
  if (trip.kind === 'long') ['장소', '맛집', '정보'].forEach(name => {
    const note = (trip.groups || {})[name] || {}, mine = [...new Set(outCards.filter(c => name === '정보' ? c.tab === '정보' || c.tab === '음식' : c.tab === name).map(c => c.g))];
    const first = [...Object.keys(note), ...(name === '정보' ? INFO_ORDER : [])].filter(g => mine.includes(g));
    groups[name] = [...new Set([...first, ...cards.map(c => c.group).filter(g => mine.includes(g)), ...mine])].map(k => ({ k, n: note[k] || '' }));
  });
  const check = arr(trip.check).map(g => ({ n: g.title, i: arr(g.items).map(x => arr(x)).map(([text, sub]) => [L.sha(g.title + text), text, sub || '']) }));
  const hotel = trip.hotels.map(x => by[x].title);
  const css = read('app.css') + accentCSS(trip.accent, errors), js = read('app.js'), page = read('page.html');
  const cache = 'travel-' + d.id;
  const data = { trip: { id: d.id, title: trip.title, kind: trip.kind, lang: trip.lang, hotel, offline: trip.offline !== false, cache, version: '' }, days: outDays, cards: outCards, groups, check };
  const version = L.sha(css + js + page + read('sw.js') + JSON.stringify(data));
  data.trip.version = version;
  /* 카드와 날짜를 한 줄에 하나씩 두어 바뀐 곳이 git에서 바로 보이게 한다 */
  const line = x => JSON.stringify(x).replace(/</g, '\\u003c'), list = a => '[\n' + a.map(line).join(',\n') + '\n]';
  const text = `{trip:${line(data.trip)},\ndays:${list(outDays)},\ncards:${list(outCards)},\ngroups:${line(groups)},\ncheck:${line(check)}}`;
  const fill = (tpl, map) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => map[k]);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const pics = [...used].sort().map(n => photo(n).s);
  return {
    errors, version, used, data,
    html: fill(page, { VERSION: version, TITLE: esc(trip.title), CSS: css, DATA: text, JS: js }),
    sw: fill(read(trip.offline === false ? 'sw-off.js' : 'sw.js'), { CACHE: JSON.stringify(cache), PHOTOS: JSON.stringify(pics) })
  };
}

/* ---------- 하루 표: 무엇이 언제인지 한눈에 ---------- */
function table(d, only) {
  const out = [];
  d.days.filter(x => !only || x.md === only || x.id === only).forEach(day => {
    const s = day.pos ? L.sun(day.date, day.pos, day.tz) : null, holiday = (d.trip.holidays || {})[day.date];
    out.push(`\n${day.md} ${day.w} · ${day.title || ''}${s ? `  (해 ${L.clock(s.rise)}~${L.clock(s.set)})` : ''}${holiday ? `  [공휴일: ${holiday}]` : ''}`);
    day.stops.forEach((st, i) => { const o = day.line[i]; if (i && o.go.length) out.push(`         ↓ ${o.dep != null ? L.clock(o.dep) + ' 출발 · ' : ''}${L.fmtGo(o.go)}`); out.push(`  ${o.t.padEnd(5)}  ${st.title}${o.stay ? ` (${o.stay})` : ''}${st.rel.length ? `  ＋${st.rel.length}` : ''}`); });
  });
  return out.join('\n');
}

/* ---------- 홈 화면 아이콘 ---------- */
async function icons(dir) {
  const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8'), mark = 'v=' + L.sha(svg), mf = path.join(dir, 'manifest.webmanifest');
  if (fs.existsSync(mf) && fs.readFileSync(mf, 'utf8').includes(mark) && ['icon-180.png', 'icon-512.png'].every(f => fs.existsSync(path.join(dir, f)))) return mark;
  const chromium = require('./browser.js')();
  if (!chromium) { console.log('  홈 화면 아이콘(PNG)은 못 만들었다: 브라우저가 없다'); return mark; }
  const b = await chromium.launch();
  for (const n of [180, 512]) {
    const p = await b.newPage({ viewport: { width: n, height: n } });
    /* 휴대폰이 모서리를 알아서 둥글게 자르므로 바탕을 네모로 꽉 채운다 */
    await p.setContent(`<style>*{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>` + svg.replace(/\srx="[^"]*"/g, ''));
    await p.screenshot({ path: path.join(dir, `icon-${n}.png`) });
    await p.close();
  }
  await b.close();
  return mark;
}

async function build(arg, quiet) {
  const d = L.load(arg), r = compose(d);
  if (r.errors.length) { r.errors.forEach(x => console.log('고칠 것', x)); console.log(`\n${d.id}: 고칠 것이 ${r.errors.length}개 있어 페이지를 만들지 않았다`); process.exitCode = 1; return; }
  const mark = await icons(d.dir), write = (f, s) => fs.writeFileSync(path.join(d.dir, f), s);
  write('index.html', r.html);
  write('sw.js', r.sw);
  write('manifest.webmanifest', JSON.stringify({ name: d.trip.title, short_name: d.trip.title, lang: 'ko', start_url: './', scope: './', display: 'standalone', background_color: '#EDF1F4', theme_color: '#EDF1F4', icons: [180, 512].map(n => ({ src: `icon-${n}.png?${mark}`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any maskable' })) }, null, 1) + '\n');
  if (!quiet) console.log(table(d));
  d.days.flatMap(x => x.issues).forEach(x => console.log('시각', x.text));
  console.log(`\n${d.id}/index.html ${Math.round(Buffer.byteLength(r.html) / 1024)}KB · 날짜 ${d.days.length} · 카드 ${d.cards.length} · 사진 ${r.used.size}장 · 버전 ${r.version}`);
}

module.exports = { compose, table, build };
if (require.main === module) (async () => {
  const args = process.argv.slice(2), quiet = args.includes('--quiet'), names = args.filter(x => !x.startsWith('--'));
  if (args.includes('--all')) names.push(...fs.readdirSync(L.ROOT).filter(x => !x.startsWith('.') && fs.existsSync(path.join(L.ROOT, x, 'trip.js'))));
  if (!names.length) { console.log('쓰는 법: node .claude/skills/travel-page/build.js <여행 폴더> 또는 --all'); return; }
  for (const n of names) await build(n, quiet || names.length > 1);
})();
