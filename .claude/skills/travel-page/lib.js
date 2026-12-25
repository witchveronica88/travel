/* 여행 데이터 읽기 · 시각 계산 · 영업시간 읽기. build.js · check.js · route.js가 함께 쓴다.
   데이터 칸의 뜻은 SKILL.md 3장에 있다. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '../../..');
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const sha = x => crypto.createHash('sha1').update(x).digest('hex').slice(0, 10);

/* ---------- 폴더 · 파일 ---------- */
const tripDir = arg => {
  if (!arg) throw new Error('여행 폴더 이름을 적는다. 예: kyoto');
  const here = path.join(ROOT, arg);
  return fs.existsSync(here) ? here : path.resolve(arg);
};
const isNew = arg => fs.existsSync(path.join(tripDir(arg), 'trip.js'));
const fresh = file => { delete require.cache[require.resolve(file)]; return require(file); };

/* ---------- 시간 ---------- */
const HM = /^(\d{1,2}):(\d{2})$/;
const toMin = s => { const m = String(s == null ? '' : s).trim().match(HM); return m ? +m[1] * 60 + +m[2] : null; };
const clock = m => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
const up5 = m => Math.ceil(m / 5) * 5, down5 = m => Math.floor(m / 5) * 5;
/* 90 · "90" · "90분" · "1시간 30분" → 분 */
function parseMin(v) {
  if (typeof v === 'number') return v;
  const s = String(v == null ? '' : v).trim();
  if (/^\d+$/.test(s)) return +s;
  const m = s.match(/^(?:(\d+)\s*시간)?\s*(?:(\d+)\s*분)?$/);
  return m && (m[1] || m[2]) ? +(m[1] || 0) * 60 + +(m[2] || 0) : null;
}
const fmtMin = m => { const h = Math.floor(m / 60), r = m % 60; return [h ? h + '시간' : '', r || !h ? r + '분' : ''].filter(Boolean).join(' '); };

/* 이동: "대중교통 30~50 · 택시 20" → [{mode, lo, hi}]. 시각 계산에는 맨 앞 수단의 큰 쪽을 쓴다 */
const MODES = ['도보', '대중교통', '택시', '차로', '버스', '공항버스', '공항리무진', '셔틀', '지하철', '트램', '열차', 'KTX', 'SRT', '배', '페리', '비행기', '케이블카', '모노레일', '자전거'];
function parseGo(text) {
  const list = [], bad = [];
  let held = '';
  String(text || '').split('·').map(x => x.trim()).filter(Boolean).forEach(part => {
    const joined = held + part, m = joined.match(/^([^\d]+?)\s*(?:약\s*)?(\d.*)$/);
    if (!m) { held = joined + '·'; return; } /* "도보·모노레일 15"처럼 수단 둘을 이어 쓴 것 */
    held = '';
    const mode = m[1].trim(), sides = m[2].split('~').map(x => x.trim());
    if (sides.length === 2 && /^\d+$/.test(sides[0]) && /시간$/.test(sides[1])) sides[0] += '시간';
    const lo = parseMin(sides[0]), hi = sides.length > 1 ? parseMin(sides[1]) : lo;
    if (lo == null || hi == null || hi < lo || !mode.split('·').every(x => MODES.includes(x))) { bad.push(joined); return; }
    list.push({ mode, lo, hi });
  });
  if (held) bad.push(held.replace(/·$/, ''));
  return { list, bad };
}
/* [{…}] → "대중교통 약 30~50분 · 택시 약 20분". '약 30분'이 두 줄로 갈라지지 않게 그 사이는 줄이 안 바뀌는 빈칸으로 둔다 */
const fmtGo = list => list.map(g => g.mode + ' ' + `약 ${g.lo === g.hi ? fmtMin(g.lo) : g.lo < 60 && g.hi <= 90 ? g.lo + '~' + g.hi + '분' : fmtMin(g.lo) + '~' + fmtMin(g.hi)}`.replace(/ /g, '\u00a0')).join(' · ');
/* route.js가 찾아 둔 시간(분) {walk, transit, car} → "대중교통 45 · 택시 25". 5분 단위로 올린다.
   걸어서 15분 안이면 도보만. by는 그날 다니는 방법: 대중교통(기본) · 차로(렌터카) · 택시 · 도보 */
function goText({ walk, transit, car }, by) {
  const n = m => Math.max(5, up5(m)), out = [];
  if (walk != null && (walk <= (by === '차로' ? 10 : 15) || by === '도보')) return '도보 ' + n(walk);
  if (by === '차로') return car == null ? '' : '차로 ' + n(car);
  if (by !== '택시') { if (transit != null && (walk == null || transit < walk)) out.push('대중교통 ' + n(transit)); else if (walk != null && walk <= 30) out.push('도보 ' + n(walk)); }
  if (car != null) out.push('택시 ' + n(car));
  return out.join(' · ');
}
/* 받침이 있으면 앞, 없으면 뒤: josa('호텔', '을를') → 을 */
const josa = (w, pair) => { const c = String(w).charCodeAt(String(w).length - 1); return pair[c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? 0 : 1]; };

/* 하루의 시각을 이어 계산한다: 시작 + 머무는 시간 = 출발, 출발 + 이동 = 다음 시작.
   at(고정 시각)이 있는 카드는 그 시각에 맞춰 앞 카드에서 언제 나서야 하는지를 거꾸로 계산한다 */
function timeline(day) {
  const out = [], issues = [];
  const say = (level, i, text) => issues.push({ level, day: day.id, stop: i, text: `${day.md} ${out[i] && out[i].t ? out[i].t + ' ' : ''}"${day.stops[i].title}": ${text}` });
  day.stops.forEach((s, i) => {
    const o = { start: null, end: null, dep: null, t: '', stay: '', go: [], slack: null };
    out.push(o);
    const go = parseGo(s.go), anchor = toMin(s.at), prev = out[i - 1], ps = day.stops[i - 1];
    o.go = go.list;
    if (go.bad.length) say('error', i, `이동(go)을 읽을 수 없다 → "${go.bad.join(', ')}" (예: "대중교통 30~50 · 택시 20")`);
    const need = go.list.length ? go.list[0].hi : 0, flight = go.list.some(g => g.mode === '비행기');
    if (s.at != null && anchor == null) o.t = String(s.at); /* "투어 중"처럼 시각을 모르는 카드 */
    if (i === 0) {
      if (anchor == null && !o.t) say('error', i, '그날 첫 카드에는 시각(at)이 있어야 한다');
      if (anchor != null) { o.start = anchor; if (go.list.length) o.leaveHome = down5(anchor - need); }
    } else if (anchor != null) {
      o.start = anchor;
      const base = prev.end != null ? prev.end : prev.start;
      if (base != null && !flight) while (o.start < base - 240) o.start += 1440; /* 자정을 넘긴 날 */
      if (prev.fixedEnd || flight) { o.dep = prev.end; if (!flight && prev.end != null) o.slack = o.start - need - prev.end; }
      else if (go.list.length || prev.start != null) {
        const latest = down5(o.start - need);
        if (prev.end == null) { o.dep = latest; if (prev.start != null && latest > prev.start) { prev.end = latest; prev.stay = fmtMin(latest - prev.start); } }
        else { o.slack = latest - prev.end; o.dep = Math.max(latest, prev.end); }
      }
      if (o.slack != null && o.slack <= -5) say('warn', i, `${-o.slack}분 모자란다. ${clock(prev.end)}에 나서면 ${clock(prev.end + need)}에 닿는데 ${clock(o.start)} 시작이다`);
      if (o.slack != null && o.slack > 15) say('warn', i, `앞 카드 "${ps.title}"${josa(ps.title, '이가')} 끝나고 ${o.slack}분이 빈다. 앞 카드의 stay를 지우면 그 시간만큼 저절로 늘어난다`);
    } else if (!o.t) {
      if (prev.end == null) say('error', i, `시각을 계산할 수 없다. 앞 카드 "${ps.title}"에 머무는 시간(stay)을 쓰거나 이 카드에 시각(at)을 쓴다`);
      else { o.dep = prev.end; o.start = up5(prev.end + need); }
    } else o.dep = prev.end;
    if (o.start != null) o.t = clock(o.start);
    /* 머무는 시간: stay(분)나 leave(나서는 시각)로 정한다. 둘 다 없으면 다음 카드의 at에 맞춰 채운다 */
    if (s.leave != null) {
      const l = toMin(s.leave);
      if (l == null) say('error', i, `나서는 시각(leave)은 14:50처럼 쓴다 → ${s.leave}`);
      else { o.end = l; o.fixedEnd = true; if (o.start != null) { while (o.end < o.start) o.end += 1440; if (o.end > o.start) o.stay = fmtMin(o.end - o.start); } }
    } else if (s.stay != null) {
      const m = parseMin(s.stay);
      if (m == null) say('error', i, `머무는 시간(stay)은 90이나 "1시간 30분"처럼 쓴다 → ${s.stay}`);
      else { o.stay = fmtMin(m); if (o.start != null) o.end = o.start + m; }
    }
  });
  return { stops: out, issues };
}

/* ---------- 영업시간 ----------
   "매일 09:00~17:00" · "화~일 10:00~18:00 · 월 휴무" · "월~금 11:00~14:00, 17:00~21:00 · 토·일 11:00~21:00" · "24시간"
   → 요일(일=0 … 토=6)마다 [[여는 분, 닫는 분], …]. 쉬는 날은 [], 모르는 날은 null, 통째로 못 읽으면 null */
function daysOf(text) {
  if (text === '매일') return [0, 1, 2, 3, 4, 5, 6];
  const days = [];
  text.split(/[·,]/).forEach(part => {
    const [a, b] = part.split('~').map(x => WEEK.indexOf(x.trim()));
    if (b == null) days.push(a); else for (let d = a; ; d = (d + 1) % 7) { days.push(d); if (d === b) break; }
  });
  return days;
}
function parseHours(text) {
  /* 공휴일 칸과 '둘째 월요일'처럼 매주가 아닌 휴무는 요일로 읽지 않는다 */
  const s = String(text || '').replace(/\([^)]*\)/g, '').replace(/[–—]/g, '~').replace(/\s*~\s*/g, '~').replace(/약\s+(?=\d)/g, '').replace(/요일/g, '').replace(/평일/g, '월~금').replace(/주말/g, '토·일').replace(/·?(공휴일|국경일|명절)·?/g, '').trim();
  const week = Array(7).fill(null), full = [[0, 1440]], spansOf = x => [...x.matchAll(/(\d{1,2}):(\d{2})~(\d{1,2}):(\d{2})/g)].map(m => { const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4]; return [a, b <= a ? b + 1440 : b]; });
  if (/^(야외 )?(24시간|상시|언제든|항상)/.test(s)) return week.fill(full);
  let last = null, any = false, rest = [];
  s.split(/\s+·\s+/).forEach(seg => {
    if (/째|격주|매월/.test(seg)) return;
    if (/쉬는 시간|브레이크|휴게/.test(seg)) { rest = spansOf(seg); return; }
    if (/마지막|마감|예배/.test(seg)) return;
    const m = seg.match(/^(매일|[월화수목금토일](?:[~·,]\s*[월화수목금토일])*)(?![가-힣])\s*(.*)$/), body = m ? m[2] : seg, on = m ? daysOf(m[1].replace(/\s/g, '')) : /^\d{1,2}:\d{2}~/.test(seg) ? last || daysOf('매일') : null;
    if (!on) return;
    const spans = /^(휴무|휴관|쉼|쉰다|쉬는 날)/.test(body) ? [] : /^24시간/.test(body) ? full : spansOf(body);
    if (!spans.length && !/^(휴|쉼|쉰|쉬)/.test(body)) return;
    any = true;
    on.forEach(d => { week[d] = !m && last && week[d] ? [...week[d], ...spans] : spans; });
    last = on;
  });
  /* 쉬는 시간은 뺀다 */
  rest.forEach(([a, b]) => week.forEach((w, d) => { if (w) week[d] = w.flatMap(([x, y]) => a > x && b < y ? [[x, a], [b, y]] : [[x, y]]); }));
  return any ? week : null;
}
/* 그 요일 그 시각에 문을 여는지. 문제가 있으면 이유를, 괜찮으면 ''를, 모르면 null을 준다 */
function openProblem(hours, weekday, start, end) {
  const week = parseHours(hours);
  if (!week || week[weekday] == null) return null;
  const s = ((start % 1440) + 1440) % 1440, len = Math.max(0, (end == null ? start : end) - start);
  const spans = [...week[weekday], ...(week[(weekday + 6) % 7] || []).filter(x => x[1] > 1440).map(x => [0, x[1] - 1440])];
  const hit = spans.find(x => s >= x[0] && s < x[1]);
  if (hit) return s + len > hit[1] ? `${clock(hit[1])}에 닫는데 ${clock(s + len)}까지 머문다` : '';
  if (!week[weekday].length) return `${WEEK[weekday]}요일에 쉰다`;
  const next = spans.filter(x => x[0] > s).sort((a, b) => a[0] - b[0])[0];
  if (next && next[0] - s <= 15) return ''; /* 문 열기 조금 전에 가서 줄 서는 것 */
  return next ? `${clock(next[0])}에 문을 여는데 ${clock(s)}에 도착한다` : `${clock(Math.max(...spans.map(x => x[1])))}에 닫는데 ${clock(s)}에 도착한다`;
}

/* ---------- 해 · 거리 ---------- */
/* 표준 시간대 이름(Asia/Tokyo) → 그 날짜의 시차(시간). 서머타임도 맞는다 */
function offset(tz, date) {
  const at = new Date(date + 'T12:00:00Z'), part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(at).find(x => x.type === 'timeZoneName').value;
  const m = part.match(/GMT(?:([+-])(\d{2}):(\d{2}))?/);
  return m && m[1] ? (m[1] === '-' ? -1 : 1) * (+m[2] + +m[3] / 60) : 0;
}
/* 해 뜨고 지는 시각(분). 위치와 날짜로 계산한 값이라 1~2분 다를 수 있다 */
function sun(date, [lat, lng], tz) {
  const d = new Date(date + 'T00:00:00Z'), n = Math.round((d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5), r = Math.PI / 180, g = 2 * Math.PI / 365 * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const c = Math.cos(90.833 * r) / (Math.cos(lat * r) * Math.cos(dec)) - Math.tan(lat * r) * Math.tan(dec);
  if (Math.abs(c) > 1) return null;
  const ha = Math.acos(c) / r, noon = 720 - 4 * lng - eq + offset(tz, date) * 60;
  return { rise: Math.round(noon - 4 * ha), set: Math.round(noon + 4 * ha) };
}
const km = (a, b) => { const r = Math.PI / 180, x = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };

/* ---------- 읽기 ---------- */
const TABS = ['장소', '맛집', '음식', '이동', '정보'];
const MEAL = /^(아침식사|점심식사|저녁식사|간식)$/;
/* 사진이 없어도 되는 일정 카드: 공항 · 역 · 정류장 · 휴게소 · 렌터카 · 집 */
const PLAIN = /공항|정류장|터미널|선착장|휴게소|주유|렌터카|버스|열차|기차|KTX|SRT|비행기|(^|\s)(집|[가-힣]+역)(\s|$)/;
const arr = v => v == null || v === '' ? [] : [].concat(v);

/* 여행 폴더를 읽어 카드 · 날짜 · 시각까지 이어 준다. errors가 있으면 페이지를 만들 수 없다 */
function load(arg) {
  const dir = tripDir(arg), id = path.basename(dir), errors = [];
  const trip = { kind: 'long', map: 'google', lang: 'ko', tz: 'Asia/Seoul', by: '대중교통', base: '숙소', home: '집', phone: false, nav: false, offline: true, holidays: {}, groups: {}, check: [], days: [], ...fresh(path.join(dir, 'trip.js')), id };
  const cards = fresh(path.join(dir, 'cards.js')).map(c => ({ ...c }));
  const pfile = path.join(dir, 'photos', 'photos.json'), photos = fs.existsSync(pfile) ? JSON.parse(fs.readFileSync(pfile, 'utf8')) : {};
  const file = name => path.join(dir, 'photos', name + '.webp');
  const rfile = path.join(dir, 'routes.json'), routes = fs.existsSync(rfile) ? JSON.parse(fs.readFileSync(rfile, 'utf8')) : {}, hops = [];
  if (!trip.title) errors.push('trip.js에 여행지 이름(title)이 없다');
  if (!['long', 'short'].includes(trip.kind)) errors.push(`trip.js의 kind는 long이나 short다 → ${trip.kind}`);
  try { offset(trip.tz, '2027-01-01'); } catch (_) { errors.push(`trip.js의 tz는 "Asia/Tokyo"처럼 쓴다 → ${trip.tz}`); trip.tz = 'Asia/Seoul'; }

  const by = {};
  cards.forEach(c => {
    if (!c.id || !/^[a-z0-9][a-z0-9-]*$/.test(c.id)) errors.push(`카드 id는 영문 소문자·숫자·- 로 쓴다 → ${c.id || c.title}`);
    if (by[c.id]) errors.push(`카드 id가 겹친다 → ${c.id}`);
    if (!TABS.includes(c.tab)) errors.push(`${c.id}: tab은 ${TABS.join(' · ')} 중 하나다 → ${c.tab}`);
    if (!c.title) errors.push(`${c.id}: 이름(title)이 없다`);
    by[c.id] = c;
    c.dates = [];
  });

  /* 숙소는 여럿일 수 있다: hotel: ['hotel', 'cave'] */
  trip.hotels = arr(trip.hotel).filter(x => by[x]);
  let before = null;
  const days = trip.days.map((d, di) => {
    const m = String(d.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) { errors.push(`날짜는 2027-03-12처럼 쓴다 → ${d.date}`); return null; }
    const day = { ...d, id: 'd' + m[2] + m[3], md: `${+m[2]}.${+m[3]}`, weekday: new Date(d.date + 'T00:00:00Z').getUTCDay(), stops: (d.stops || []).map(s => ({ ...s })) };
    day.w = WEEK[day.weekday];
    /* 나라를 넘나드는 여행은 그날에 tz를 적는다 */
    day.tz = d.tz || trip.tz;
    try { offset(day.tz, d.date); } catch (_) { errors.push(`${day.md}의 tz는 "Asia/Tokyo"처럼 쓴다 → ${day.tz}`); day.tz = 'Asia/Seoul'; }
    if (di && trip.days[di - 1].date >= d.date) errors.push(`날짜 순서가 거꾸로거나 겹친다 → ${d.date}`);
    day.stops.forEach((s, si) => {
      if (!s.title && by[s.place]) s.title = by[s.place].title;
      if (!s.title) { errors.push(`${day.md} ${si + 1}번째 카드에 제목(title)이 없다`); s.title = '?'; }
      s.key = arr(s.key);
      s.rel = [...new Set(arr(s.rel))].filter(x => x !== s.place);
      [s.place, s.near, ...s.rel].filter(Boolean).forEach(x => { if (!by[x]) errors.push(`${day.md} "${s.title}": 없는 카드 id를 가리킨다 → ${x}`); });
      s.rel = s.rel.filter(x => by[x]);
      s.card = by[s.place] || null;
      s.spot = [s.place, s.near].find(x => by[x]) || '';
      const spot = by[s.spot] || {};
      /* 숙소에서 태워 가는 투어처럼 정해진 자리가 없는 곳은 map: false로 적는다 */
      s.noMap = s.map === false || (!s.map && spot.map === false);
      s.map = s.map || spot.map || '';
      s.pos = s.pos || spot.pos || null;
      s.meal = MEAL.test(s.title);
      /* 아직 정하지 않은 끼니는 빨간 제목 */
      s.tbd = s.tbd == null ? s.meal && !s.card : !!s.tbd;
      [s.place, ...s.rel].filter(x => by[x]).forEach(x => { if (!by[x].dates.some(z => z[1] === day.id)) by[x].dates.push([day.md, day.id, si]); });
    });
    /* 그날 아침에 나서는 곳: 그날 from(카드 id나 '집' 같은 말) → 전날 마지막 카드가 숙소면 그 숙소 → 첫 숙소. 첫날은 집이라 이동 시간을 찾지 않는다 */
    const slept = before && before.stops.length ? before.stops[before.stops.length - 1].spot : '';
    const start = day.from || (di ? trip.hotels.find(x => x === slept) || trip.hotels[0] || '' : ''), startName = by[start] ? trip.base : start || (di ? trip.base : trip.home);
    day.start = by[start] ? start : '';
    before = day;
    /* 해 뜨고 지는 시각과 날씨를 볼 자리: 그날 나선 숙소, 없으면 마지막 카드 */
    day.pos = (by[day.start] || {}).pos || (day.stops.filter(s => s.pos).pop() || {}).pos || null;
    /* go를 쓰지 않은 카드는 앞 카드에서 오는 시간을 routes.json에서 가져온다(route.js가 찾아 적는다) */
    day.stops.forEach((s, si) => {
      if (s.go === false) s.go = '';
      if (s.go != null) return;
      const from = si ? day.stops[si - 1].spot : day.start, to = s.spot;
      s.go = '';
      if (from === to || (!si && !from)) return;
      const hop = { day, stop: si, from, to, by: s.by || day.by || trip.by }, r = from && to && routes[from + '>' + to];
      hop.pos = [from, to].map(x => (by[x] || {}).pos || null);
      /* 구글을 못 읽어 도보 · 차만 어림한 길(rough)은 대중교통을 타는 날이면 다음에 다시 찾는다 */
      hop.found = !!r && !(r.rough && hop.by !== '차로');
      hop.rough = !!r && !hop.found;
      hops.push(hop);
      if (r) s.go = goText(r, hop.by);
    });
    const line = timeline(day);
    line.issues.filter(x => x.level === 'error').forEach(x => errors.push(x.text));
    day.line = line.stops;
    day.issues = line.issues.filter(x => x.level !== 'error');
    /* 첫 카드 위에는 이동 글을 두지 않는다. 언제 나서는지는 첫 카드 마지막 불렛으로 붙는다 */
    const first = day.stops[0], fl = day.line[0];
    if (first && fl.leaveHome != null) first.auto = `${clock(fl.leaveHome)}에 ${startName}${josa(startName, '을를')} 나선다. ${fmtGo(fl.go)}.`;
    return day;
  }).filter(Boolean);
  if (!days.length) errors.push('trip.js에 날짜(days)가 하나도 없다');
  return { dir, id, trip, cards, by, days, photos, photoFile: file, routes, routeFile: rfile, hops, errors };
}

/* 구글 지도 · 카카오맵에서 그 장소 화면을 바로 여는 주소인지(길찾기 · 검색 목록 · 좌표는 아니다). 휴대폰에서 공유한 짧은 링크도 된다 */
const isPlaceUrl = u => /^https:\/\/maps\.app\.goo\.gl\/\w+/.test(u) || /^https:\/\/place\.map\.kakao\.com\/\d+$/.test(u) || (/^https:\/\/(www\.)?google\.[a-z.]+\/maps\/search\/\?/.test(u) && /[?&]query_place_id=\w/.test(u)) || (/^https:\/\/(www\.)?google\.[a-z.]+\/maps\/place\/[^/@]+/.test(u) && !/\/maps\/place\/-?\d+(\.\d+)?,/.test(u));

module.exports = { ROOT, WEEK, TABS, MEAL, PLAIN, MODES, sha, tripDir, isNew, load, toMin, clock, parseMin, fmtMin, parseGo, fmtGo, goText, josa, timeline, parseHours, openProblem, offset, sun, km, arr, isPlaceUrl };
