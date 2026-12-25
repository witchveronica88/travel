/* 새 여행 폴더를 만든다: 날짜 칸이 다 채워진 trip.js, 빈 cards.js, 아이콘. 말 · 시간대 · 공휴일 · 지도 종류는 나라에 맞춰 저절로 정한다.
   쓰는 법: node .claude/skills/travel-page/new.js kyoto --title 교토 --from 2027-03-12 --to 2027-03-15 --country JP --icon ⛩️
   더 고를 것: --kind short(날짜가 곧 탭 + 체크리스트. 국내 3일 이하는 저절로 short) · --car(렌터카 여행) · --tz America/New_York(시간대가 여럿인 나라)
              --country FR,CH(나라가 둘 이상이면 가는 순서대로) */
const fs = require('fs'), path = require('path');
const L = require('./lib.js'), M = require('./maps.js');
const args = process.argv.slice(2), opt = (k, v) => { const i = args.indexOf('--' + k); return i < 0 ? v : args[i + 1]; };
const id = args[0], title = opt('title'), from = opt('from'), to = opt('to', from), countries = String(opt('country', 'KR')).toUpperCase().split(','), country = countries[0], day = /^\d{4}-\d{2}-\d{2}$/;

(async () => {
  if (!id || id.startsWith('--') || !title || !day.test(from) || !day.test(to) || to < from) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace('/* ', '')); return; }
  const dir = id.includes('/') ? path.resolve(id) : path.join(L.ROOT, id), slug = path.basename(dir);
  if (!/^[a-z0-9-]+$/.test(slug)) { console.log(`폴더 이름은 영문 소문자 · 숫자 · - 로 짓는다(페이지 주소가 된다) → ${slug}`); return; }
  if (fs.existsSync(path.join(dir, 'trip.js')) || fs.existsSync(path.join(dir, 'index.html'))) { console.log(`이미 있는 여행이다 → ${dir}`); return; }
  let place; try { place = new Intl.Locale('und-' + country).maximize(); } catch (_) { console.log(`나라는 두 글자로 적는다(일본 JP, 대만 TW) → ${country}`); return; }
  const zones = place.getTimeZones ? place.getTimeZones() : place.timeZones || [], tz = opt('tz', zones.length === 1 ? zones[0] : '');
  if (!tz) { console.log(`시간대가 여럿인 나라다. --tz로 하나를 고른다 → ${zones.join(', ')}`); return; }
  const lang = place.language === 'zh' ? 'zh-' + country : place.language, home = country === 'KR', car = args.includes('--car');
  const days = []; for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
  const kind = opt('kind', home && days.length <= 3 ? 'short' : 'long');

  const years = [...new Set(days.map(x => x.slice(0, 4)))], got = await Promise.all(years.flatMap(y => countries.map(c => M.json(`https://date.nager.at/api/v3/PublicHolidays/${y}/${c}`))));
  const known = got.every(Array.isArray), holidays = {};
  got.flat().filter(h => h && days.includes(h.date) && h.global !== false).forEach(h => { holidays[h.date] = [holidays[h.date], (countries.length > 1 ? h.countryCode + ' ' : '') + h.localName + (h.name && h.name !== h.localName ? ' · ' + h.name : '')].filter(Boolean).join(' / '); });
  const q = s => `'${String(s).replace(/'/g, "\\'")}'`, w = x => L.WEEK[new Date(x + 'T00:00:00Z').getUTCDay()];

  const trip = `/* ${title} ${from} ~ ${to} · 일정. 칸의 뜻은 .claude/skills/travel-page/SKILL.md 3장.
   고친 뒤: route.js ${slug} (순서를 바꿨으면) → build.js ${slug} → check.js ${slug} */
module.exports = {
  title: ${q(title)},
  kind: ${q(kind)}, // long: 일정 · 장소 · 맛집 · 정보 탭 / short: 날짜가 곧 탭
  map: ${q(home ? 'kakao' : 'google')}, lang: ${q(lang)}, tz: ${q(tz)},${home ? `\n  phone: true, nav: ${car}, // 전화 · 내비(티맵) 아이콘` : ''}
  by: ${q(car ? '차로' : '대중교통')}, // 다니는 방법: 대중교통 · 차로 · 택시 · 도보 (날이나 카드마다 by로 바꿀 수 있다)
  hotel: 'hotel', // 숙소 카드 id. 여러 곳이면 ['hotel', 'cave']처럼 쓴다. 전날 마지막 카드의 숙소에서 다음 날이 시작된다
  holidays: {${Object.entries(holidays).map(([k, v]) => `\n    ${q(k)}: ${q(v)}`).join(',')}${Object.keys(holidays).length ? '\n  ' : ''}},${kind === 'long' ? `
  groups: { // 서브 탭 순서와 한 줄 설명
    장소: {},
    맛집: {}
  },` : ''}
  check: [${kind === 'short' ? `
    { title: '예약', items: [] },
    { title: '출발 전날', items: [] }
  ` : ''}],
  days: [
${days.map(x => `    { date: ${q(x)}, title: '', stops: [ // ${w(x)}${holidays[x] ? ' · 공휴일' : ''}\n    ] }`).join(',\n')}
  ]
};
`;
  fs.mkdirSync(path.join(dir, 'photos'), { recursive: true });
  const write = (f, s) => fs.writeFileSync(path.join(dir, f), s);
  write('trip.js', trip);
  write('cards.js', `/* ${title} · 장소 · 맛집 · 음식 · 이동 · 정보 카드. 칸의 뜻은 .claude/skills/travel-page/SKILL.md 3장. 장소와 맛집은 place.js --add로 넣고 설명을 쓴다 */
module.exports = [
];
`);
  write('photos/photos.json', '{}\n');
  write('icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192">
<rect width="192" height="192" rx="42" fill="#E0F2F1"/>
<text x="96" y="100" font-size="104" text-anchor="middle" dominant-baseline="central">${opt('icon', '🧳')}</text>
</svg>
`);
  console.log(`${path.relative(process.cwd(), dir) || dir}/ 를 만들었다
  ${days.length}일(${days.map(x => `${+x.slice(5, 7)}.${+x.slice(8)} ${w(x)}`).join(' · ')}) · ${kind} · 지도 ${home ? '카카오맵' : '구글 지도'} · 말 ${lang} · 시간대 ${tz}
${countries.length > 1 ? `  나라가 여럿이다: 시간대가 다른 날에는 days에 tz를 적고, ${countries.slice(1).join(' · ')}의 장소는 place.js에 --lang을 붙여 넣는다\n` : ''}  공휴일: ${known ? Object.entries(holidays).map(([k, v]) => `${+k.slice(5, 7)}.${+k.slice(8)} ${v}`).join(', ') || '이 기간에는 없다' : '자동으로 찾지 못했다. 직접 찾아 trip.js의 holidays에 적는다'}
다음: place.js로 숙소(id: hotel)와 갈 곳을 넣고 → trip.js에 순서와 머무는 시간을 적고 → route.js → build.js → check.js`);
})();
