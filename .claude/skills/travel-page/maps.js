/* 장소와 이동 시간을 찾는 곳. place.js · route.js가 함께 쓴다. 열쇠(API 키)가 필요 없다.
   해외 장소·대중교통: 구글 지도 / 국내 장소·운전: 카카오(k-skill 중계) / 도보·예비: 오픈스트리트맵.
   여행을 짤 때 조금씩만 부른다(한 번에 4개까지). 요청에 사용자 이름·메일·집 주소는 넣지 않는다. */
const { execFile } = require('child_process');
const L = require('./lib.js');
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const wait = ms => new Promise(r => setTimeout(r, ms));
const curl = (url, agent) => new Promise(done => execFile('curl', ['-s', '--compressed', '-m', '20', '-A', agent || 'FamilyTravelPage/1.0', url], { maxBuffer: 1 << 26 }, (e, out) => done(e ? '' : out)));
/* 여러 개를 4개씩 나눠 한다. 순서는 그대로 돌려준다 */
async function pool(list, fn, size = 4) {
  const out = []; let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, list.length) }, async () => { while (next < list.length) { const i = next++; out[i] = await fn(list[i], i); } }));
  return out;
}
/* 잠깐 막히거나 끊기면 쉬었다 두 번 더 해 본다 */
async function json(url, agent, strip) {
  for (const ms of [0, 1500, 4000]) {
    if (ms) await wait(ms);
    const t = await curl(url, agent);
    try { return JSON.parse(strip ? t.slice(t.indexOf('\n') + 1) : t); } catch (_) {}
  }
  return null;
}

/* ---------- 장소 ---------- */
/* 구글의 앞으로 이레 시간 → "매일 09:00~17:00" · "화~일 10:00~18:00 · 월 휴무".
   공휴일이라 그날만 다르게 여는 날은 평소 시간이 아니므로 빼고 나머지 요일만 쓴다(그런 날은 oddDays가 따로 알려 준다) */
const spanText = spans => (spans || []).map(([text, t]) => !t ? '휴무' : /^24/.test(text) ? '24시간' : L.clock(at(t[0])) + '~' + (at(t[1]) ? L.clock(at(t[1])) : '24:00')).join(', ') || '휴무';
/* 시각은 [시, 분]이고 0은 비어 온다: [9] → 09:00, [null,30] → 00:30, [] → 자정 */
const at = x => (x[0] || 0) * 60 + (x[1] || 0), odd = x => x[4] === 1;
const oddDays = list => (list || []).filter(odd).map(x => ({ date: x[2].map(n => String(n).padStart(2, '0')).join('-'), w: L.WEEK[x[1] % 7], text: `${x[2][1]}.${x[2][2]} ${(x[6] || [])[1] || '특별 영업'} ${spanText(x[3])}` }));
function hoursText(list) {
  const byDay = {};
  if ((list || []).length < 7) return '';
  list.filter(x => !odd(x)).forEach(([, no, , spans]) => { byDay[no] = spanText(spans); });
  const days = [1, 2, 3, 4, 5, 6, 7].filter(d => byDay[d]);
  if (!days.length) return '';
  const kinds = [...new Set(days.map(d => byDay[d]))];
  if (kinds.length === 1 && days.length === 7) return kinds[0] === '24시간' ? '24시간' : '매일 ' + kinds[0];
  const name = d => L.WEEK[d % 7];
  /* 이어진 요일은 화~일, 떨어진 요일은 월·수 */
  const label = set => { const runs = []; set.forEach(d => { const r = runs[runs.length - 1]; if (r && d === r[1] + 1) r[1] = d; else runs.push([d, d]); });
    /* 월·화와 목~일처럼 주말을 넘어 이어지면 목~화 */
    if (runs.length > 1 && runs[0][0] === 1 && runs[runs.length - 1][1] === 7) { const [, b] = runs.shift(); runs[runs.length - 1][1] = b; }
    return runs.map(([a, b]) => a === b ? name(a) : b === a % 7 + 1 ? name(a) + '·' + name(b) : name(a) + '~' + name(b)).join('·');
  };
  return kinds.sort((a, b) => (a === '휴무') - (b === '휴무')).map(k => label(days.filter(d => byDay[d] === k)) + ' ' + k).join(' · ');
}
const placeUrl = (name, pid) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${pid}`;

/* 구글 지도에서 찾는다. lang이 있으면 현지어 이름 · 주소도 함께, near([위도, 경도])가 있으면 그 둘레에서 20곳까지 가져온다 */
async function searchGoogle(q, lang, near, radius = 3000) {
  const around = near ? `&authuser=0&pb=!4m8!1m3!1d${radius}!2d${near[1]}!3d${near[0]}!3m2!1i1024!2i768!4f13.1!7i20!10b1` : '';
  const ask = hl => json(`https://www.google.com/search?tbm=map&hl=${hl}${around}&q=${encodeURIComponent(q)}`, UA, true).then(d => ((d && d[0] && d[0][1]) || []).map(x => x && x[14]).filter(r => r && r[11]));
  const [ko, own] = await Promise.all([ask('ko'), lang && lang !== 'ko' ? ask(lang) : []]);
  return ko.map(r => shape(r, own.find(x => x[78] === r[78])));
}
/* 구글 응답 한 칸(한국어 r, 현지어 o) → 쓰기 좋은 모양 */
function shape(r, o) {
  o = o || [];
  const rate = r[4] || [], h = r[203] || [], local = o[11] || r[101] || '';
  return {
    name: r[11], local, kind: (r[13] || [])[0] || '', address: o[39] || r[39] || '', pos: r[9] && r[9][2] != null ? [+r[9][2].toFixed(5), +r[9][3].toFixed(5)] : null, own: !!o[39],
    hours: hoursText(h[0]), special: oddDays(h[0]), rating: rate[7] || null, reviews: rate[8] || 0, price: rate[2] || '',
    phone: r[178] && r[178][0] ? r[178][0][0] : '', site: (r[7] || [])[0] || '', id: r[78], fid: r[10] || '', map: placeUrl(local || r[11], r[78]), closed: /폐업|임시 휴업/.test(JSON.stringify([h[1], r[88]]))
  };
}
/* 휴대폰 구글 지도에서 공유한 링크(maps.app.goo.gl/…)가 가리키는 바로 그 곳 */
async function fromLink(url, lang) {
  const to = await new Promise(done => execFile('curl', ['-s', '-o', '/dev/null', '-L', '-m', '20', '-A', UA, '-w', '%{url_effective}', url], (e, out) => done(out || '')));
  const m = to.match(/\/maps\/place\/([^/]+)/), fid = (to.match(/0x[0-9a-f]+:0x[0-9a-f]+/) || [])[0];
  if (!m) return [];
  const text = decodeURIComponent(m[1].replace(/\+/g, ' ')), list = await searchGoogle(text, lang);
  const hit = list.filter(x => !fid || x.fid === fid);
  return hit.length ? hit : searchGoogle(text.split(',')[0], lang, list[0] && list[0].pos).then(l => l.filter(x => !fid || x.fid === fid));
}
/* 한국어로 찾으면 현지어 주소가 안 올 때가 있다. 그 자리에서 현지 이름으로 한 번 더 찾는다 */
async function localize(x, lang) {
  if (x.own || !lang || lang === 'ko' || !x.pos) return x;
  const hit = (await searchGoogle(x.local || x.name, lang, x.pos, 1500)).find(y => y.id === x.id);
  return hit && hit.own ? { ...x, local: hit.local || x.local, address: hit.address, map: hit.map, own: true } : x;
}
const KAKAO = 'https://k-skill-proxy.nomadamas.org/v1/';
async function searchKakao(q) {
  const d = await json(`${KAKAO}kakao-map/search/keyword?q=${encodeURIComponent(q)}&size=5`);
  return ((d && (d.documents || (d.data && d.data.documents))) || []).map(x => ({ name: x.place_name, local: '', kind: (x.category_name || '').split('>').pop().trim(), address: x.road_address_name || x.address_name, pos: [+(+x.y).toFixed(5), +(+x.x).toFixed(5)], hours: '', special: [], rating: null, reviews: 0, price: '', phone: x.phone || '', site: '', id: x.id, map: 'https://place.map.kakao.com/' + x.id }));
}

/* ---------- 이동 시간(분) ---------- */
const mins = t => { const h = String(t).match(/(\d+)\s*h/), m = String(t).match(/(\d+)\s*m/), d = String(t).match(/(\d+)\s*day/); return h || m ? (d ? +d[1] * 1440 : 0) + (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0) : null; };
const ll = p => p.join(',');
/* 카드의 지도 주소에 든 장소 번호(ChIJ…) → 길찾기 주소에 쓰는 번호(0x…:0x…). 없으면 '' */
function fidOf(map) {
  const m = String(map || '').match(/query_place_id=(ChIJ[\w-]+)/), b = m && Buffer.from(m[1], 'base64url');
  return b && b.length === 20 && b[11] === 0x11 ? `0x${b.readBigUInt64LE(3).toString(16)}:0x${b.readBigUInt64LE(12).toString(16)}` : '';
}
/* 길찾기 주소. 장소 번호가 있으면 그 장소로 찾는다: 공항처럼 넓은 곳은 좌표가 활주로 한가운데라 역까지 걷는 시간이 한 시간씩 더 나온다 */
function dirUrl({ from, to, at }) {
  const [a, b] = [from, to].map(x => x.fid ? [encodeURIComponent(x.name), `!1m5!1m1!1s${x.fid}!2m2!1d${x.pos[1]}!2d${x.pos[0]}`, 6] : [ll(x.pos), '!1m0', 1]), n = a[2] + b[2] + 5;
  return `https://www.google.com/maps/dir/${a[0]}/${b[0]}/data=!4m${n + 1}!4m${n}${a[1]}${b[1]}!2m3!6e0!7e2!8j${at}!3e3?hl=en`;
}
/* 구글 길찾기 화면을 열어 차 · 대중교통 · 도보 시간을 함께 읽는다. from · to는 {pos, name, fid}, at은 현지 시각(초) */
async function googleRoutes(pairs) {
  const chromium = require('./browser.js')();
  if (!chromium || !pairs.length) return pairs.map(() => null);
  const b = await chromium.launch();
  try {
    return await pool(pairs, async pair => {
      const p = await b.newPage({ viewport: { width: 1200, height: 900 }, locale: 'en-US' });
      try {
        await p.goto(dirUrl(pair), { waitUntil: 'domcontentloaded', timeout: 25000 });
        const read = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-travel_mode]')].map(x => [x.dataset.travel_mode, x.innerText.trim()])));
        /* 세 수단의 시간이 다 뜨면 바로, 아니면 8초까지 기다려 뜬 것만 읽는다 */
        await p.waitForFunction(() => ['0', '2', '3'].every(k => [...document.querySelectorAll(`[data-travel_mode="${k}"]`)].some(x => /\d/.test(x.innerText))), null, { timeout: 8000 }).catch(() => {});
        const r = await read(), out = { car: mins(r[0]), transit: mins(r[3]), walk: mins(r[2]) };
        return out.car == null && out.transit == null && out.walk == null ? null : out;
      } catch (_) { return null; } finally { await p.close(); }
    });
  } finally { await b.close(); }
}
async function kakaoCar(from, to) {
  const d = await json(`${KAKAO}kakao-mobility/directions?origin=${from[1]},${from[0]}&destination=${to[1]},${to[0]}`), r = d && (d.routes || (d.data && d.data.routes) || [])[0];
  return r && r.summary ? Math.round(r.summary.duration / 60) : null;
}
async function osm(kind, from, to) {
  const d = await json(`https://routing.openstreetmap.de/routed-${kind}/route/v1/${kind === 'foot' ? 'foot' : 'driving'}/${from[1]},${from[0]};${to[1]},${to[0]}?overview=false`), r = d && (d.routes || [])[0];
  return r ? Math.round(r.duration / 60) : null;
}

/* ---------- 날씨 ---------- */
/* 앞으로 보름 안에 든 날의 예보(Open-Meteo, 열쇠 없음). [{date, pos}] → {날짜: {sky, hi, lo, rain}}, 못 받은 날은 null */
async function weather(days) {
  const left = d => (Date.parse(d + 'T00:00:00Z') - Date.now()) / 864e5, out = {}, soon = days.filter(x => left(x.date) > -1 && left(x.date) < 15);
  await pool([...new Set(soon.map(x => ll(x.pos)))], async spot => {
    const mine = soon.filter(x => ll(x.pos) === spot).map(x => x.date), [lat, lng] = spot.split(',');
    /* 붐비면 {error}가 온다. 잠깐 쉬었다 다시 받는다 */
    let x = null;
    for (let k = 0; k < 4 && !x; k++) { if (k) await wait(2500 * k); x = ((await json(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&start_date=${mine[0]}&end_date=${mine[mine.length - 1]}`)) || {}).daily; }
    mine.forEach(date => { const i = x ? x.time.indexOf(date) : -1; out[date] = i < 0 || x.weather_code[i] == null ? null : { sky: SKY(x.weather_code[i]), hi: Math.round(x.temperature_2m_max[i]), lo: Math.round(x.temperature_2m_min[i]), rain: x.precipitation_probability_max[i] }; });
  });
  return out;
}
const SKY = c => c <= 1 ? '맑음' : c === 2 ? '구름 조금' : c === 3 ? '흐림' : c < 50 ? '안개' : c < 60 ? '이슬비' : c < 70 ? '비' : c < 80 ? '눈' : c < 83 ? '소나기' : c < 90 ? '눈' : '천둥번개';

module.exports = { weather, pool, json, curl, UA, hoursText, placeUrl, searchGoogle, localize, fromLink, searchKakao, fidOf, dirUrl, googleRoutes, kakaoCar, osm };
