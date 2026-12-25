/* 틀(engine/ · lib.js · build.js · screen.js …)을 고쳤을 때만 돌리는 시험. 여행을 만들고 고칠 때는 check.js면 된다.
   쓰는 법: node .claude/skills/travel-page/test.js        (1분 안)
   ① 시각 · 이동 · 영업시간 계산  ② 본보기 여행을 긴 모양 · 짧은 모양으로, 막 만든 빈 여행도 점검  ③ 고친 일정이 휴대폰에 저절로 뜨는지 */
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), { execFile } = require('child_process');
const L = require('./lib.js');
let bad = 0;
const eq = (name, got, want) => { try { assert.deepStrictEqual(got, want); } catch (_) { bad++; console.log(`실패 ${name}\n  나온 값 ${JSON.stringify(got)}\n  맞는 값 ${JSON.stringify(want)}`); } };

/* ---------- ① 계산 ---------- */
function sums() {
  eq('1시간 30분', ['1시간 30분', 45, '2시간', '조금'].map(L.parseMin), [90, 45, 120, null]);
  const go = t => L.fmtGo(L.parseGo(t).list).replace(/\u00a0/g, ' ');
  eq('이동 글', ['대중교통 30~50 · 택시 20', '도보·모노레일 15', '택시 1시간~1시간 30분', '비행기 1~2시간'].map(go), ['대중교통 약 30~50분 · 택시 약 20분', '도보·모노레일 약 15분', '택시 약 1시간~1시간 30분', '비행기 약 1시간~2시간']);
  eq('모르는 수단', L.parseGo('순간이동 3').bad, ['순간이동 3']);
  eq('찾은 시간 → 이동 글', [[{ walk: 9, transit: 9, car: 10 }, '대중교통'], [{ walk: 40, transit: 22, car: 11 }, '대중교통'], [{ walk: 12, car: 4 }, '차로'], [{ walk: 24, transit: 30, car: 8 }, '대중교통'], [{ walk: 40, transit: 22, car: 11 }, '택시']].map(x => L.goText(...x)), ['도보 10', '대중교통 25 · 택시 15', '차로 5', '도보 25 · 택시 10', '택시 15']);

  const week = t => { const w = L.parseHours(t); return w && w.map(x => x && x.map(([a, b]) => L.clock(a) + '-' + L.clock(b)).join('+')); }, all = x => Array(7).fill(x); /* 일 · 월 · … · 토 */
  eq('매일', week('매일 09:00~17:00'), all('09:00-17:00'));
  eq('휴무일', week('화~일 10:00~18:00 · 월 휴무'), ['10:00-18:00', '', ...Array(5).fill('10:00-18:00')]);
  eq('점심에 닫는 곳', week('월~금 11:00~14:00, 17:00~21:00 · 토·일 11:00~21:00'), ['11:00-21:00', ...Array(5).fill('11:00-14:00+17:00-21:00'), '11:00-21:00']);
  eq('주말을 넘는 요일', week('목~화 07:00~16:00 · 수 휴무'), ['07:00-16:00', '07:00-16:00', '07:00-16:00', '', '07:00-16:00', '07:00-16:00', '07:00-16:00']);
  eq('휴무만 아는 곳', week('월요일 휴무'), [null, '', null, null, null, null, null]);
  eq('쉬는 시간', week('11:00~22:00 · 쉬는 시간 15:30~17:00'), all('11:00-15:30+17:00-22:00'));
  eq('둘째 월요일은 매주가 아니다', week('매일 10:00~22:00 · 둘째 월요일 휴무'), all('10:00-22:00'));
  eq('늘 여는 곳', week('야외 상시 개방, 무료'), all('00:00-00:00'));
  eq('모르는 곳', ['방문 전 확인', '확인 못 함'].map(week), [null, null]);
  eq('여는지', [['매일 09:00~17:00', 1, 500, 560], ['매일 09:00~17:00', 1, 530, 590], ['매일 09:00~17:00', 1, 960, 1050], ['화~일 10:00~18:00 · 월 휴무', 1, 700, 760], ['매일 18:00~02:00', 2, 60, 90], ['매일 18:00~02:00', 2, 600, 660]].map(x => L.openProblem(...x)),
    ['09:00에 문을 여는데 08:20에 도착한다', '', '17:00에 닫는데 17:30까지 머문다', '월요일에 쉰다', '', '18:00에 문을 여는데 10:00에 도착한다']);

  /* 지도가 주는 앞으로 이레 시간: 공휴일이라 그날만 다른 요일은 평소 시간으로 적지 않는다 */
  const map = (spans, odd = []) => require('./maps.js').hoursText([5, 6, 7, 1, 2, 3, 4].map(n => ['', n, [2026, 12, n], spans(n) ? [['', spans(n)]] : [['휴무일']], odd.includes(n) ? 1 : 0, 1, null, ['', '크리스마스', 1]]));
  eq('지도 시간', [map(() => [[9], [17]]), map(n => n === 1 ? null : [[9, 30], [18]]), map(n => n === 1 || n === 5 ? null : [[9, 30], [n === 4 ? 17 : 18]], [4, 5]), map(() => [[18], []]), map(() => [[9], [null, 30]])],
    ['매일 09:00~17:00', '화~일 09:30~18:00 · 월 휴무', '화·수·토·일 09:30~18:00 · 월 휴무', '매일 18:00~24:00', '매일 09:00~00:30']);

  /* 길찾기 주소: 장소 번호가 있으면 장소로, 없으면 좌표로. 뒤의 !4m 숫자가 하나라도 틀리면 구글이 시각을 무시한다 */
  const { fidOf, dirUrl } = require('./maps.js'), kix = { name: 'KIX', pos: [34.43, 135.23], fid: fidOf('https://www.google.com/maps/search/?api=1&query=A&query_place_id=ChIJG4dgweu5yhQRoGk4YDz4AJU') }, spot = { pos: [35, 135], name: 'B', fid: fidOf('https://place.map.kakao.com/1') };
  eq('장소 번호', [kix.fid, spot.fid], ['0x14cab9ebc160871b:0x9500f83c603869a0', '']);
  eq('길찾기 주소', [[kix, kix], [kix, spot], [spot, spot]].map(([from, to]) => dirUrl({ from, to, at: 1 }).match(/data=!4m(\d+)!4m(\d+)(.*)\?/)).map(m => [+m[1], +m[2], m[3].split('!').length - 1]), [[18, 17, 17], [13, 12, 12], [8, 7, 7]]);

  /* [시각, 머무는 시간, 그 카드로 나서는 시각, 남거나 모자란 분] */
  const day = stops => L.timeline({ id: 'd', md: '3.12', stops: stops.map(s => ({ title: 'x', ...s })) }).stops.map(o => [o.t, o.stay, o.dep == null ? null : L.clock(o.dep), o.slack]);
  eq('차례로 이어진다', day([{ at: '09:00', stay: 60 }, { go: '도보 12', stay: 30 }, { go: '택시 20' }]), [['09:00', '1시간', null, null], ['10:15', '30분', '10:00', null], ['11:05', '', '10:45', null]]);
  eq('stay를 비우면 채운다', day([{ at: '09:00' }, { go: '도보 10', at: '11:00', stay: 30 }]), [['09:00', '1시간 50분', null, null], ['11:00', '30분', '10:50', null]]);
  eq('모자란 시간', day([{ at: '09:00', stay: 60 }, { go: '도보 30', at: '10:00' }])[1], ['10:00', '', '10:00', -30]);
  eq('자정을 넘는다', day([{ at: '22:45', stay: 20 }, { go: '차로 5시간', stay: 30 }, { at: '05:00', go: '차로 10' }]), [['22:45', '20분', null, null], ['04:05', '30분', '23:05', null], ['05:00', '', '04:50', 15]]);
  eq('비행기', day([{ at: '12:00', leave: '14:50' }, { go: '비행기 12시간', at: '20:10', stay: 60 }]), [['12:00', '2시간 50분', null, null], ['20:10', '1시간', '14:50', null]]);
  eq('시각을 모르는 카드', day([{ at: '투어 중' }, { at: '투어 중', go: '도보 5' }, { at: '18:00', go: '택시 30' }]), [['투어 중', '', null, null], ['투어 중', '', null, null], ['18:00', '', '17:30', null]]);

  eq('시차', [['Europe/Istanbul', '2026-10-25'], ['Asia/Tokyo', '2027-03-12'], ['Europe/Paris', '2027-07-12']].map(x => L.offset(...x)), [3, 9, 2]);
  const sun = L.sun('2026-11-07', [34.298, 126.527], 'Asia/Seoul');
  eq('땅끝 11.7 해 06:59~17:37', [sun.rise, sun.set].map(L.clock), ['06:59', '17:37']);
  eq('장소 화면 주소', ['https://place.map.kakao.com/8258582', 'https://www.google.com/maps/search/?api=1&query=A&query_place_id=ChIJx', 'https://maps.app.goo.gl/N8DJXmVV', 'https://www.google.com/maps/dir/A/B', 'https://www.google.com/maps/search/?api=1&query=A', 'https://www.google.com/maps/place/41.0,28.9', 'https://map.kakao.com/link/search/a'].map(L.isPlaceUrl), [true, true, true, false, false, false, false]);
}

/* ---------- ② 본보기 여행 ---------- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'travel-test-'));
/* 본보기를 임시 폴더에 옮기고 trip.js를 조금 바꿔 페이지를 만든다 */
async function copy(name, edits = []) {
  const dir = path.join(tmp, name), file = path.join(dir, 'trip.js');
  fs.cpSync(path.join(__dirname, 'example'), dir, { recursive: true });
  let text = fs.readFileSync(file, 'utf8');
  edits.forEach(([a, b]) => { if (!text.includes(a)) throw new Error(`본보기에 없는 글이다 → ${a}`); text = text.replace(a, b); });
  fs.writeFileSync(file, text);
  await run('build.js', dir, '--quiet');
  return dir;
}
const run = (file, ...args) => new Promise(done => execFile('node', [path.join(__dirname, file), ...args], (e, out, err) => done({ ok: !e, out: out + err })));
async function sample(name, edits) {
  const dir = await copy(name, edits), r = await run('check.js', dir);
  if (!r.ok || !/경고 0개/.test(r.out)) { bad++; console.log(`실패 본보기(${name}) 점검\n${r.out}`); }
}
/* new.js로 막 만들어 카드가 하나도 없는 여행도 페이지가 만들어지고 점검이 끝까지 돌아야 한다 */
async function empty() {
  const dir = path.join(tmp, 'empty');
  await run('new.js', dir, '--title', '빈 여행', '--from', '2027-03-12', '--to', '2027-03-15', '--country', 'JP');
  const made = await run('build.js', dir, '--quiet'), r = await run('check.js', dir);
  if (!made.ok || !r.ok || !/경고 0개/.test(r.out)) { bad++; console.log(`실패 막 만든 여행\n${made.out}\n${r.out}`); }
}

/* ---------- ③ 새 일정 받기 ---------- */
async function fresh() {
  const dir = await copy('fresh'), file = path.join(dir, 'trip.js'), first = fs.readFileSync(file, 'utf8'), was = "title: '갈라타 다리와 피에르 로티 언덕'";
  const s = await require('./screen.js').serve(dir), b = await require('./browser.js')().launch();
  const publish = async n => { fs.writeFileSync(file, first.replace(was, `title: '바뀐 제목 ${n}'`)); await run('build.js', dir, '--quiet'); };
  try {
    const c = await b.newContext({ viewport: { width: 360, height: 780 }, timezoneId: 'Europe/Istanbul' }), p = await c.newPage();
    const state = () => p.evaluate(() => [document.querySelector('.day-title').innerText, Math.round(scrollY), document.querySelectorAll('.fold.open').length]);
    /* 뒤로 보냈다가 ms 뒤에 돌아온 것처럼 만든다. 페이지가 저절로 다시 열렸는지 알려 준다 */
    const away = async ms => {
      const again = p.waitForNavigation({ timeout: ms < 30000 ? 1500 : 8000 }).then(() => true, () => false);
      await p.evaluate(ms => { const set = h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }; set(true); const t = Date.now() + ms; Date.now = () => t; set(false); }, ms);
      const yes = await again; await p.waitForSelector('.stop'); await p.waitForTimeout(300); return yes;
    };
    await p.goto(s.url); await p.waitForSelector('.stop'); await p.evaluate(() => navigator.serviceWorker.ready);
    await p.waitForFunction(async () => !!await (await caches.open('travel-fresh')).match(location.href));
    await p.click('.day-strip button:nth-child(2)'); await p.click('.stop:nth-of-type(2) .row-head'); await p.evaluate(() => scrollTo(0, 400)); await p.waitForTimeout(200);
    await publish(1);
    eq('1분 뒤 돌아오면 새 일정으로 바뀌고 보던 자리 그대로다', [await away(60000), ...await state()], [true, '바뀐 제목 1', 400, 1]);
    await publish(2);
    eq('지도만 잠깐 보고 오면 그대로 둔다', [await away(10000), ...await state()], [false, '바뀐 제목 1', 400, 1]);
    /* 통신이 느려 기기에 둔 옛 화면이 먼저 뜨고, 읽는 도중 새것을 알게 된다 */
    await c.route(u => u.pathname === '/trip/', async r => { await new Promise(x => setTimeout(x, 1800)); await r.continue().catch(() => {}); });
    await p.goto(s.url); await p.waitForSelector('.stop'); await p.mouse.wheel(0, 200);
    const btn = await p.waitForSelector('.fresh', { timeout: 12000 }).then(x => x.innerText(), () => '');
    eq('읽는 도중이면 단추를 띄운다', btn, '새 일정 보기');
    if (btn) { const again = p.waitForNavigation({ timeout: 9000 }).then(() => true, () => false); await p.click('.fresh'); eq('단추를 누르면 새 일정이 뜬다', [await again, await p.waitForSelector('.stop').then(() => p.click('.day-strip button:nth-child(2)')).then(state).then(x => x[0])], [true, '바뀐 제목 2']); }
  } finally { await b.close(); s.close(); }
}

(async () => {
  sums();
  await Promise.all([
    sample('long'),
    sample('short', [["kind: 'long'", "kind: 'short', phone: true, nav: true, offline: false, accent: ['#8A4B08', '#E0A458']"]]),
    empty(),
    fresh()
  ].map(x => x.catch(e => { bad++; console.log('시험이 멈췄다: ' + e.message); })));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(bad ? `\n실패 ${bad}개` : '모두 통과');
  if (bad) process.exitCode = 1;
})();
