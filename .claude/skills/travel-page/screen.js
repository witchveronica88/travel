/* 화면 시험: 폭 360(밝은 · 어두운 · 큰 글자) · 800 · 1280에서 모든 탭 · 날짜 · ＋ 줄을 열어 보고, 느린 통신 · 인터넷 끊김 · 뒤로 가기 · 오늘 날짜를 시험한다.
   check.js가 부른다. 결과는 { warn: [고칠 것], note: [알림] } */
const fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib');
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
/* GitHub Pages처럼 줄여서(gzip) 보내는 작은 서버 */
const serve = dir => new Promise(ok => {
  const s = http.createServer((req, res) => {
    const f = path.join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/^\/trip\//, '/').replace(/\/$/, '/index.html'));
    if (!f.startsWith(dir) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    const body = fs.readFileSync(f), text = /\.(html|js|svg|webmanifest)$/.test(f);
    res.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', ...(text ? { 'content-encoding': 'gzip' } : {}) });
    res.end(text ? zlib.gzipSync(body) : body);
  }).listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/trip/`, close: () => s.close() }));
});

/* 지금 화면에서 넘친 것 · 작은 버튼 · 너무 큰 글자 · 아이콘 순서를 찾는다 */
const probe = big => {
  const W = document.documentElement.clientWidth, out = [], name = e => `"${(e.innerText || e.getAttribute('aria-label') || e.className || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 24)}"`;
  if (document.documentElement.scrollWidth > W) out.push(`가로로 ${document.documentElement.scrollWidth - W}px 넘친다`);
  const wide = [...document.querySelectorAll('#main *, nav *')].find(e => { if (e.closest('.table-wrap') || e.closest('svg')) return false; const r = e.getBoundingClientRect(); return r.width && (r.right > W + 1 || r.left < -1); });
  if (wide) out.push(`화면 밖으로 나간다 ${name(wide)}`);
  if (big) return out;
  document.querySelectorAll('button, .icon-btn, .text-link, .check-row').forEach(e => { const r = e.getBoundingClientRect(), gap = e.closest('.day-strip') ? 4 : 0; if (r.width && (r.width + gap < 43.5 || r.height < 43.5)) out.push(`누르는 곳이 44px보다 작다 ${name(e)} ${Math.round(r.width)}×${Math.round(r.height)}`); });
  document.querySelectorAll('#main *, nav *').forEach(e => { if ([...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) > 20) out.push(`글자가 20px보다 크다 ${name(e)}`); });
  document.querySelectorAll('.stop-actions, .act-row.end').forEach(a => { const l = [...a.children].map(x => x.getAttribute('aria-label')); if (l.includes('지도') && l[l.length - 1] !== '지도') out.push(`지도 아이콘이 맨 오른쪽이 아니다 ${l.join(' → ')}`); });
  return [...new Set(out)];
};

module.exports = async (d, shots) => {
  const chromium = require('./browser.js')(), warn = [], note = [];
  if (!chromium) return { warn: ['브라우저(Playwright)를 찾지 못해 화면을 시험하지 못했다'], note };
  const s = await serve(d.dir), b = await chromium.launch();
  const open = async (o = {}) => { const c = await b.newContext({ viewport: { width: 360, height: 780 }, timezoneId: d.trip.tz, ...o }), p = await c.newPage(), errs = []; p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(e.message)); p.on('response', r => { if (r.status() >= 400 && r.url().startsWith(s.url)) errs.push(`없는 파일 ${r.url().replace(s.url, '')}`); }); return { c, p, errs }; };

  /* 모든 화면을 돌며 살펴본다. 아직 카드가 없는 날도 있으니 날 머리(.dayhead)가 뜨면 열린 것으로 본다 */
  const tour = async (label, o, big) => {
    const { c, p, errs } = await open(o);
    await p.goto(s.url); await p.waitForSelector('.dayhead');
    if (big) await p.evaluate(() => { const r = document.documentElement.style; [['xl', 26], ['l', 23], ['m', 21], ['s', 18], ['xs', 16]].forEach(([k, v]) => r.setProperty('--fs-' + k, v + 'px')); });
    const look = async where => { (await p.evaluate(probe, big)).forEach(x => warn.push(`${label} ${where}: ${x}`)); };
    const spread = async where => { await look(where); await p.evaluate(() => document.querySelectorAll('.fold:not(.open)>[data-row]').forEach(x => x.click())); await look(where + ' (＋ 펼침)'); };
    const nav = await p.$$eval('nav button', l => l.map(x => x.innerText.trim()));
    for (let i = 0; i < nav.length; i++) {
      await p.evaluate(i => document.querySelectorAll('nav button')[i].click(), i);
      const chips = await p.$$eval('.day-strip button, .chip-tab', l => l.length);
      if (!chips) { await spread(nav[i]); continue; }
      for (let k = 0; k < chips; k++) { const t = await p.evaluate(k => { const x = document.querySelectorAll('.day-strip button, .chip-tab')[k]; x.click(); return x.innerText.trim().replace(/\s+/g, ' '); }, k); await spread(`${nav[i]} ${t}`); }
    }
    if (errs.length) warn.push(`${label}: 오류 ${[...new Set(errs)].slice(0, 5).join(' | ')}`);
    await c.close();
  };

  /* 느린 통신(4Mbps · CPU 4배 느리게)에서 첫 일정이 뜨는 시간, 그다음 인터넷을 끊고 다시 열기 */
  const slow = async () => {
    const { c, p } = await open(), cdp = await c.newCDPSession(p);
    await p.addInitScript(() => { new MutationObserver((_, ob) => { if (document.querySelector('.dayhead')) { window.__first = performance.now(); ob.disconnect(); } }).observe(document, { childList: true, subtree: true }); });
    await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: 5e5, uploadThroughput: 2e5 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await p.goto(s.url, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__first, null, { timeout: 15000 });
    const t = (await p.evaluate(() => window.__first)) / 1000;
    (t > 2 ? warn : note).push(`느린 통신에서 첫 일정이 ${t.toFixed(1)}초에 뜬다${t > 2 ? ' (2초 안이어야 한다)' : ''}`);
    await c.close();
    if (d.trip.offline === false) return;
    const off = await open();
    await off.p.goto(s.url); await off.p.evaluate(() => navigator.serviceWorker.ready); await off.p.waitForFunction(async u => !!await (await caches.open(u)).match(location.href), 'travel-' + d.id, { timeout: 10000 }).catch(() => {});
    await off.c.setOffline(true);
    const ok = await off.p.reload().then(() => off.p.waitForSelector('.dayhead', { timeout: 5000 })).then(() => true, () => false);
    (ok ? note : warn).push(ok ? '인터넷이 끊겨도 다시 열린다' : '인터넷이 끊기면 열리지 않는다');
    await off.c.close();
  };

  /* 여행 가운데 날에 열면 그날이 뜨는지, 뒤로 가기가 앞 화면으로 돌아가는지 */
  const moves = async () => {
    const mid = d.days[Math.floor(d.days.length / 2)], { c, p } = await open();
    await p.clock.setFixedTime(new Date(Date.parse(mid.date + 'T12:00:00Z') - require('./lib.js').offset(d.trip.tz, mid.date) * 36e5));
    await p.goto(s.url); await p.waitForSelector('.dayhead');
    const seen = () => p.evaluate(() => document.querySelector('.day-date') ? document.querySelector('.dayhead').innerText.replace(/\s+/g, ' ') : document.querySelector('.fold-title h2, .check-row').innerText);
    const first = await seen(), day = `${+mid.date.slice(5, 7)}월 ${+mid.date.slice(8)}일`;
    if (!first.startsWith(day) && !first.startsWith(mid.md + ' ')) warn.push(`${mid.md}에 열었는데 다른 날이 뜬다 → ${first}`);
    const last = await p.$$eval('nav button', l => { l[l.length - 1].click(); return l.length; });
    if (last > 1) { const there = await seen(); await p.goBack(); await p.waitForTimeout(150); const back = await seen(); if (back !== first || there === first) warn.push(`뒤로 가기가 앞 화면으로 돌아가지 않는다 → ${back}`); }
    await c.close();
  };

  try {
    await Promise.all([tour('360px', {}), tour('360px 어두운 화면', { colorScheme: 'dark' }), tour('360px 큰 글자', {}, true), tour('800px', { viewport: { width: 800, height: 1280 } }), tour('1280px', { viewport: { width: 1280, height: 800 } }), moves()].map(x => x.catch(e => warn.push('화면 시험이 멈췄다: ' + e.message.split('\n')[0]))));
    /* 시간을 재는 시험은 따로 돌려야 맞게 나온다 */
    await slow().catch(e => warn.push('느린 통신 시험이 멈췄다: ' + e.message.split('\n')[0]));
    if (shots) { /* --shots: 눈으로 볼 화면을 찍어 둔다 */
      fs.mkdirSync(shots, { recursive: true });
      for (const [n, w, scheme] of [['phone', 360, 'light'], ['phone-dark', 360, 'dark'], ['tablet', 800, 'light'], ['wide', 1280, 'light']]) {
        const { c, p } = await open({ viewport: { width: w, height: w < 500 ? 780 : 900 }, colorScheme: scheme });
        await p.goto(s.url); await p.waitForSelector('.dayhead'); await p.evaluate(async () => { const l = [...document.images]; l.forEach(i => { i.loading = 'eager'; }); await Promise.all(l.map(i => i.decode().catch(() => 0))); });
        await p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }); await c.close();
      }
      note.push('화면 사진: ' + shots);
    }
  } finally { await b.close(); s.close(); }
  return { warn, note };
};
module.exports.serve = serve;
