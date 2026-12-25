/* 카드 순서대로 이동 시간을 찾아 routes.json에 적는다. trip.js에 go를 쓰지 않은 곳만 찾고, 이미 찾은 길은 건너뛴다.
   순서를 바꾸면 다시 돌린다. 이동 글과 뒤 시각은 build.js가 저절로 맞춘다.
   쓰는 법: node .claude/skills/travel-page/route.js kyoto             (빈 곳 모두)
            node .claude/skills/travel-page/route.js kyoto 3.13        (그날만)
            node .claude/skills/travel-page/route.js kyoto --again     (있는 것도 다시)
            node .claude/skills/travel-page/route.js kyoto --between hotel kinkakuji gion   (차례로 이어 알아보기만, 적지 않는다) */
const fs = require('fs');
const L = require('./lib.js'), M = require('./maps.js');

/* 길찾기에 넣을 시각: 여행 날짜가 30일 안이면 그날, 아니면 가까운 같은 요일. 그 카드로 나서는 시각을 쓴다(모르면 11시) */
function when(day, i) {
  const o = day ? day.line[i] : null, prev = day && i ? day.line[i - 1] : null, m = o && (o.dep != null ? o.dep : o.leaveHome != null ? o.leaveHome : prev && prev.start != null ? prev.start + 60 : null);
  const today = Math.floor(Date.now() / 864e5) * 864e5, trip = day ? Date.parse(day.date + 'T00:00:00Z') : 0;
  let d = trip;
  if (!day || trip <= today || trip - today > 30 * 864e5) { d = today + 2 * 864e5; if (day) while (new Date(d).getUTCDay() !== day.weekday) d += 864e5; }
  return d / 1000 + (m == null ? 660 : ((m % 1440) + 1440) % 1440) * 60;
}
/* 길 하나의 시간(분): {walk, transit, car}. 국내는 카카오(차) · 오픈스트리트맵(도보) · 구글(대중교통), 해외는 구글. 못 찾은 칸은 오픈스트리트맵으로 채운다.
   국내에서 차로 다니는 날은 대중교통을 찾지 않는다(구글을 안 열어 빠르다) */
async function lookup(hops, domestic) {
  const near = h => L.km(h.pos[0], h.pos[1]) < 0.05;
  const ask = async list => { const r = await M.googleRoutes(list.map(i => ({ from: hops[i].ends[0], to: hops[i].ends[1], at: hops[i].at }))); list.forEach((i, k) => { google[i] = r[k]; }); };
  const google = {}, want = hops.map((h, i) => i).filter(i => !near(hops[i]) && !(domestic && hops[i].by === '차로'));
  await ask(want);
  /* 한 번에 안 뜬 길은 한 번만 다시 본다 */
  await ask(want.filter(i => !google[i]));
  return M.pool(hops, async (h, i) => {
    if (near(h)) return { walk: 1 };
    const g = google[i] || {}, [a, b] = h.pos, r = {};
    const walk = g.walk != null ? g.walk : await M.osm('foot', a, b);
    const car = domestic ? await M.kakaoCar(a, b) : g.car != null ? g.car : await M.osm('car', a, b);
    if (walk != null) r.walk = walk;
    if (g.transit != null) r.transit = g.transit;
    if (car != null) r.car = car;
    if (!google[i]) r.rough = true; /* 구글을 안 보았거나 못 읽어 대중교통을 모르는 것 */
    return walk == null && car == null && g.transit == null ? null : r;
  }, 3);
}
const say = r => r ? [['도보', r.walk], ['대중교통', r.transit], ['차', r.car]].filter(x => x[1] != null).map(([k, v]) => `${k} ${L.fmtMin(v)}`).join(' · ') + (r.rough && r.transit == null ? '  (대중교통은 찾지 않았거나 못 찾았다)' : '') : '못 찾았다';

(async () => {
  const args = process.argv.slice(2), name = args.find(x => !x.startsWith('--'));
  if (!name) { console.log('쓰는 법: node .claude/skills/travel-page/route.js <여행 폴더> [날짜 3.13] [--again] [--between a b c]'); return; }
  const d = L.load(name), domestic = d.trip.map === 'kakao', at = args.indexOf('--between');
  const end = id => { const c = d.by[id]; return { pos: c.pos, name: c.local || c.title, fid: M.fidOf(c.map) }; };
  if (at >= 0) {
    const ids = args.slice(at + 1), bad = ids.filter(x => !(d.by[x] || {}).pos);
    if (ids.length < 2 || bad.length) { console.log(bad.length ? `위치(pos)가 없는 카드: ${bad.join(', ')}` : '카드 id를 둘 이상 적는다'); return; }
    const hops = ids.slice(1).map((to, i) => ({ from: ids[i], to, pos: [d.by[ids[i]].pos, d.by[to].pos], ends: [end(ids[i]), end(to)], at: when(), by: d.trip.by }));
    (await lookup(hops, domestic)).forEach((r, i) => console.log(`${d.by[hops[i].from].title} → ${d.by[hops[i].to].title}: ${say(r)}`));
    return;
  }
  const only = args.find(x => /^\d{1,2}\.\d{1,2}$/.test(x)), mine = d.hops.filter(h => !only || h.day.md === only), seen = new Set();
  const label = h => `${h.day.md} ${(d.by[h.from] || {}).title || '?'} → ${h.day.stops[h.stop].title}`;
  const blind = mine.filter(h => !h.pos[0] || !h.pos[1]);
  const todo = mine.filter(h => h.pos[0] && h.pos[1] && (args.includes('--again') || !h.found)).filter(h => { const k = h.from + '>' + h.to; return seen.has(k) ? false : seen.add(k); });
  todo.forEach(h => { h.at = when(h.day, h.stop); h.ends = [end(h.from), end(h.to)]; });
  /* 조금씩 적어 둔다: 중간에 멈춰도 찾은 것은 남는다 */
  for (let i = 0; i < todo.length; i += 12) {
    const part = todo.slice(i, i + 12), found = await lookup(part, domestic);
    found.forEach((r, k) => { if (r) d.routes[part[k].from + '>' + part[k].to] = r; console.log(`  ${label(part[k])}: ${say(r)}`); });
    const text = '{\n' + Object.keys(d.routes).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(d.routes[k])).join(',\n') + '\n}\n';
    fs.writeFileSync(d.routeFile, text);
  }
  blind.forEach(h => console.log(`  위치를 몰라 못 찾음  ${label(h)}: 그 카드나 앞 카드에 place나 near를 적고 장소 카드에 pos가 있어야 한다`));
  console.log(`\n${d.id}: 찾은 길 ${todo.length} · 이미 있던 길 ${mine.filter(h => h.found).length} · 못 찾은 길 ${blind.length}. 이제 build.js를 돌린다`);
})();
