/* 장소를 찾아 이름 · 현지어 주소 · 영업시간 · 전화 · 지도 주소를 확인하고 cards.js에 넣는다. 해외는 구글 지도, 국내는 카카오맵이다.
   찾기:        node .claude/skills/travel-page/place.js kyoto "금각사 교토" "https://maps.app.goo.gl/…"    (이름이나 구글 지도에서 공유한 링크)
   둘레 찾기:   node .claude/skills/travel-page/place.js kyoto --near gion "라멘" [--km 1]    (평점 · 후기 · 거리와 함께 20곳까지)
   가까운 카드: node .claude/skills/travel-page/place.js kyoto --near gion                   (이미 넣은 카드를 가까운 순서로)
   넣기:        node .claude/skills/travel-page/place.js kyoto --add 장소:절·신사 kinkakuji="금각사 교토" kiyomizu="기요미즈데라"
                (카드가 없으면 만들고, 있으면 빈 칸만 채운다. 설명 글은 넣은 뒤 직접 쓴다. 전화는 맛집 · 숙소 · 쇼핑만 넣는다)
   다른 나라:   trip.js의 lang과 말이 다른 나라의 장소를 찾거나 넣을 때는 --lang it을 붙인다
   다시 확인:   node .claude/skills/travel-page/place.js kyoto --check                       (출발 전과 여행 중에: 영업시간이 바뀌었거나 없어진 곳, 날씨 예보) */
const fs = require('fs'), path = require('path');
const L = require('./lib.js'), M = require('./maps.js');
const str = v => typeof v === 'string' ? `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : JSON.stringify(v);
/* 카드 칸을 적는 순서 */
const ORDER = ['id', 'tab', 'group', 'title', 'local', 'lang', 'about', 'memo', 'address', 'hours', 'phone', 'rating', 'caution', 'map', 'pos'];

(async () => {
  const args = process.argv.slice(2), name = args.shift();
  if (!name || !args.length) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace('/* ', '')); return; }
  const opt = k => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]; };
  const d = L.load(name), t = d.trip, home = (d.by[t.hotels[0]] || {}).pos, file = path.join(d.dir, 'cards.js'), domestic = t.map === 'kakao';
  const km = opt('--km'), nearId = opt('--near'), other = opt('--lang');
  if (other) t.lang = other;
  const far = (p, base = home) => p && base ? `${L.km(p, base) < 1 ? Math.round(L.km(p, base) * 1000) + 'm' : L.km(p, base).toFixed(1) + 'km'}` : '';
  /* 국내는 카카오에서 찾고, 영업시간과 평점은 같은 자리의 구글 것을 덧붙인다. 해외는 이름만으로 못 찾으면 여행지 이름을 붙여, 그래도 없으면 숙소 둘레에서 찾는다 */
  async function find(q) {
    if (/^https?:/.test(q)) return /google|goo\.gl/.test(q) ? Promise.all((await M.fromLink(q, t.lang)).map(x => M.localize(x, t.lang))) : [];
    if (domestic) {
      const [k, g] = await Promise.all([M.searchKakao(q), M.searchGoogle(q, 'ko')]);
      return k.map(x => { const y = g.find(z => z.pos && x.pos && L.km(z.pos, x.pos) < 0.2); return y ? { ...x, hours: y.hours, rating: y.rating, reviews: y.reviews, closed: y.closed } : x; });
    }
    let list = await M.searchGoogle(q, t.lang);
    if (!list.length && !q.includes(t.title)) list = await M.searchGoogle(`${q} ${t.title}`, t.lang);
    if (!list.length && home) list = (await M.searchGoogle(q, t.lang, home, 40000)).slice(0, 5);
    return Promise.all(list.slice(0, 5).map(x => M.localize(x, t.lang)));
  }
  const show = (x, base) => `${x.name}${x.local && x.local !== x.name ? ` (${x.local})` : ''} · ${x.kind}${x.rating ? ` · 평점 ${x.rating}(${x.reviews})` : ''}${x.price ? ' · ' + x.price : ''}${far(x.pos, base) ? ` · ${base ? '거기서' : '숙소에서'} ${far(x.pos, base)}` : ''}${x.closed ? '  ★폐업·휴업 표시' : ''}\n      ${x.address}\n      ${x.hours || '영업시간 없음'}${x.phone ? ' · ' + x.phone : ''}${x.special.length ? `\n      ★ 곧 특별 영업: ${x.special.map(y => y.text).join(', ')}. ${x.special.map(y => y.w).join('·')}요일의 평소 시간은 지도에 안 나온다. 가는 요일이면 따로 확인해 hours에 적는다` : ''}${x.site ? '\n      ' + x.site : ''}`;

  if (nearId) {
    const base = (d.by[nearId] || {}).pos;
    if (!base) { console.log(`위치(pos)가 있는 카드 id를 적는다 → ${nearId}`); return; }
    if (!args.length) { d.cards.filter(c => c.pos && c.id !== nearId).sort((a, b) => L.km(a.pos, base) - L.km(b.pos, base)).slice(0, 25).forEach(c => console.log(`${far(c.pos, base).padStart(7)}  ${c.id}  ${c.title} (${c.tab})`)); return; }
    const lim = +(km || 1);
    for (const q of args) {
      const list = (domestic ? await M.searchGoogle(q, 'ko', base, lim * 2000) : await M.searchGoogle(q, t.lang, base, lim * 2000)).filter(x => x.pos && L.km(x.pos, base) <= lim);
      /* 후기가 적은 만점보다 많은 사람이 좋다고 한 곳을 앞에 둔다 */
      const score = x => (x.rating || 0) * Math.log10((x.reviews || 0) + 10);
      console.log(`\n## ${d.by[nearId].title} ${lim}km 안 "${q}" ${list.length}곳`);
      list.sort((a, b) => score(b) - score(a)).forEach((x, i) => console.log(`  ${i + 1}. ${show(x, base)}`));
    }
    return;
  }

  if (args.includes('--check')) {
    const todo = d.cards.filter(c => c.pos && c.map && (c.tab === '장소' || c.tab === '맛집')), idOf = u => (String(u).match(/query_place_id=([\w-]+)|kakao\.com\/(\d+)/) || []).slice(1).find(Boolean);
    let bad = 0;
    await M.pool(todo, async c => {
      const q = decodeURIComponent((c.map.match(/[?&]query=([^&]+)/) || [])[1] || c.title), pid = idOf(c.map);
      let list = await find(q), hit = list.find(x => x.id === pid);
      if (!hit && !domestic) { list = await M.searchGoogle(q, c.lang || t.lang, c.pos, 1500); hit = list.find(x => x.id === pid); }
      /* 요일마다 견준다. 지도가 모르는 요일(특별 영업 주간)은 건너뛴다 */
      const now = hit && L.parseHours(hit.hours), was = L.parseHours(c.hours), differ = now && was && now.some((w, i) => w && was[i] && JSON.stringify(w) !== JSON.stringify(was[i]));
      const out = [!hit ? '지도에서 다시 찾지 못했다. 없어졌거나 이름이 바뀌었는지 확인한다' : hit.closed ? '폐업이나 휴업 표시가 있다' : differ ? `영업시간이 다르다. 카드 "${c.hours}" / 지도 "${hit.hours}"` : '',
        /* 가는 날이 그곳의 특별 영업일이면 알린다(공휴일 휴무를 여기서 잡는다) */
        ...(hit ? hit.special : []).filter(y => d.days.some(x => x.date === y.date && c.dates.some(z => z[1] === x.id))).map(y => `가는 날이 특별 영업일이다 → ${y.text}`)].filter(Boolean);
      if (out.length) { bad++; out.forEach(x => console.log(`${c.id} ${c.title}: ${x}`)); }
    });
    console.log(`\n다시 확인한 곳 ${todo.length} · 살펴볼 곳 ${bad}`);
    const near = d.days.filter(x => x.pos), sky = await M.weather(near), seen = near.filter(x => x.date in sky);
    if (seen.length) console.log('\n날씨 예보');
    seen.forEach(x => { const w = sky[x.date], out = x.stops.filter(s => s.card && s.card.tab === '장소').map(s => s.title).join(', ') || '없음'; console.log(`  ${x.md} ${x.w} ${!w ? '예보를 못 받았다. 잠시 뒤 다시 돌린다' : `${w.sky} · ${w.lo}~${w.hi}°C · 비 올 확률 ${w.rain}%${w.rain >= 60 ? `  → 비 오는 날이다. 바깥 일정을 실내로 바꿀지 본다: ${out}` : ''}`}`); });
    return;
  }

  const spec = opt('--add');
  if (!spec) { for (const q of args) { const list = await find(q); console.log(`\n## ${q}${list.length ? '' : ' — 못 찾았다. 정식 이름에 동네를 붙여 다시 찾는다'}`); list.slice(0, 4).forEach((x, i) => console.log(`  ${i + 1}. ${show(x)}`)); } return; }

  /* 넣기 */
  const [tab, group] = spec.split(':');
  if (!L.TABS.includes(tab)) { console.log(`--add 뒤에는 장소:묶음 · 맛집:동네처럼 적는다 → ${spec}`); return; }
  const pairs = args.map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]), wrong = pairs.filter(([id]) => !/^[a-z0-9][a-z0-9-]*$/.test(id));
  if (wrong.length) { console.log(`카드는 영문id="찾을 이름"으로 적는다 → ${wrong.map(x => x.join('=')).join(', ')}`); return; }
  const found = await M.pool(pairs, async ([, q]) => (await find(q))[0]);
  let src = fs.readFileSync(file, 'utf8');
  pairs.forEach(([id, q], i) => {
    const x = found[i], card = d.by[id];
    if (!x) { console.log(`${id}: "${q}"를 못 찾았다. 정식 이름에 동네를 붙여 다시 찾는다`); return; }
    const v = { local: x.local && x.local !== x.name ? x.local : '', lang: other || '', address: x.address, hours: x.hours, phone: tab === '장소' && group !== '쇼핑' ? '' : x.phone, rating: tab === '맛집' ? x.rating : null, map: x.map, pos: x.pos };
    const line = (k, y) => `    ${k}: ${Array.isArray(y) ? '[' + y.join(', ') + ']' : str(y)}`, put = ORDER.filter(k => v[k] && !(card && card[k])).map(k => line(k, v[k]));
    if (card) {
      /* 있는 카드: 그 카드의 닫는 괄호 앞에 빈 칸만 채운다 */
      const at = src.search(new RegExp(`^    id: '${id}'`, 'm')), end = at < 0 ? -1 : src.slice(at).search(/\n  \}(,|\n)/);
      if (end < 0) { console.log(`${id}: cards.js에서 카드를 찾지 못했다. 아래 칸을 직접 넣는다\n${put.join(',\n')}`); return; }
      const cut = at + end, before = src.slice(0, cut).replace(/,?\s*$/, '');
      if (put.length) src = before + ',\n' + put.join(',\n') + src.slice(cut);
    } else {
      const spot = tab === '장소' || tab === '맛집', all = { id, tab, group, title: x.name, ...v, ...(spot ? { about: [], memo: [], caution: [] } : {}) };
      src = src.replace(/,?\s*\];\s*$/, m => (/\[\s*$/.test(src.slice(0, src.length - m.length)) ? '\n' : ',\n') + `  {\n${ORDER.filter(k => all[k]).map(k => line(k, all[k])).join(',\n')}\n  }\n];\n`);
    }
    console.log(`${card ? '채움' : '넣음'} ${id} → ${show(x)}${home && x.pos && L.km(x.pos, home) > 100 ? '\n      ★ 숙소에서 멀다. 다른 도시의 같은 이름인지 확인한다' : ''}${/[가-힣]/.test(x.name) || card ? '' : '\n      제목(title)을 한국어로 고친다'}`);
  });
  fs.writeFileSync(file, src);
  L.load(name);
})();
