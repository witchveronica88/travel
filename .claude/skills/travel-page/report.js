/* 다녀온 뒤 학교 보고서에 쓸 PDF(A4)를 만든다: 날짜마다 한 일 → 먹은 음식 → 간 곳과 설명. 사진 · 지도 · 영업시간은 넣지 않는다.
   쓰는 법: node .claude/skills/travel-page/report.js kyoto [저장할 파일.pdf]
   그날 한 일은 trip.js 날짜에 did: '배를 타고 아시아 쪽에 갔다. …'처럼 두세 문장으로 적어 두면 그대로 나온다(없으면 간 순서만 나온다. 여행 화면에는 안 나온다).
   간 곳만 남기고 만든다: 안 간 곳이 일정에 남아 있으면 trip.js에서 먼저 지운다. 10장이 넘으면 줄인다. 저장소는 모두가 볼 수 있으니 PDF는 저장소 밖에 둔다 */
const fs = require('fs'), path = require('path'), os = require('os');
const L = require('./lib.js');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const CSS = `@page{size:A4;margin:16mm 16mm 18mm}*{box-sizing:border-box}body{margin:0;font:10pt/1.55 Pretendard,"Noto Sans KR","Noto Sans CJK KR",sans-serif;color:#1C2226;word-break:keep-all}
h1{font-size:20pt;margin:0 0 1mm;line-height:1.3}.when{color:#5B6770;margin:0 0 7mm}p{margin:0 0 1.2mm}
.day{margin:0 0 6mm}.top,.place{break-inside:avoid}h2{display:flex;gap:3mm;font-size:12pt;margin:0 0 1.8mm;padding-bottom:1.2mm;border-bottom:1.5px solid #0A7975}h2 span{color:#0A7975;white-space:nowrap}
.food{color:#5B6770;font-size:9.5pt;margin-bottom:2.5mm}.place{margin:0 0 2.8mm;padding-left:3mm;border-left:2px solid #E0E6EA}.place b{font-size:10.5pt}.place i{font-style:normal;color:#5B6770;font-size:9.5pt;margin-left:2mm}`;

(async () => {
  const [name, to] = process.argv.slice(2);
  if (!name) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace('/* ', '')); return; }
  const d = L.load(name), seen = new Set(), long = x => `${x.date.slice(0, 4)}.${x.md}`;
  const place = (title, local, about) => `<div class="place"><b>${esc(title)}</b>${local ? `<i>${esc(local)}</i>` : ''}${about.map(t => `<p>${esc(t)}</p>`).join('')}</div>`;
  const days = d.days.map(day => {
    /* 같은 곳을 두 번 가면 설명은 처음에만 */
    const spots = day.stops.map(s => s.card).filter(c => c && c.tab === '장소' && !seen.has(c.id) && seen.add(c.id));
    const eat = [...new Set(day.stops.flatMap(s => s.rel.map(x => d.by[x]).filter(c => c.tab === '음식').map(c => `${c.title}${L.arr(c.about)[0] ? `(${L.arr(c.about)[0].replace(/[이]?다\.$|\.$/, '')})` : ''}`)))];
    const route = day.stops.map(s => s.title).filter((t, i, a) => t !== a[i - 1]).join(' → ');
    const top = `<h2><span>${day.md} ${day.w}</span>${esc(day.title || '')}</h2><p>${esc(day.did || route)}</p>${eat.length ? `<p class="food">먹은 음식 · ${esc(eat.join(', '))}</p>` : ''}`;
    const list = spots.map(c => place(c.title, c.local, L.arr(c.about).slice(0, 4)));
    return `<section class="day"><div class="top">${top}${list[0] || ''}</div>${list.slice(1).join('')}</section>`;
  });
  const html = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"><style>${CSS}</style><h1>${esc(d.trip.title)} 여행</h1><p class="when">${long(d.days[0])} ~ ${d.days[d.days.length - 1].md}</p>${days.join('')}`;
  const file = path.resolve(to || path.join(os.tmpdir(), `${d.id}-report.pdf`)), chromium = require('./browser.js')();
  if (!chromium) { console.log('브라우저(Playwright)가 없어 PDF를 만들지 못했다'); process.exitCode = 1; return; }
  const b = await chromium.launch(), p = await b.newPage();
  await p.setContent(html, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
  const pdf = await p.pdf({ path: file, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<div></div>', footerTemplate: '<div style="width:100%;text-align:center;font-size:8px;color:#888"><span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
  await b.close();
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  console.log(`${file} · ${pages}장${pages > 10 ? ' (10장이 넘는다)' : ''}${d.days.some(x => !x.did) ? `\n그날 한 일(did)이 없는 날: ${d.days.filter(x => !x.did).map(x => x.md).join(', ')}` : ''}`);
})();
