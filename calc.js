/* Cálculos de ponto e salário — mesmas regras da planilha "Controle de Salário NGK" */
(function (g) {
  const pad = n => String(n).padStart(2, '0');
  const toMin = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };
  const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  /* arredondamento japonês da parte do funcionário: 50 sen ou menos para baixo */
  const jr = x => (x - Math.floor(x) <= 0.5 ? Math.floor(x) : Math.ceil(x));

  const DEF = {
    kind: 'settings',
    iniDia: '08:30', iniNoite: '20:30',
    base: 2000, pExtra: 25, pNoite: 25, pSab: 25, pDom: 35,
    jornada: 480, yukyuH: 8, intCurto: 50, intExtra: 60,
    transp: 135, refeicao: 120,
    rKenko: 4.965, rKodomo: 0.115, rKaigo: 0.81, rNenkin: 9.15, rKoyo: 0.5,
    kaigo: true, dep: 0, arred: 5, payDia: 20, escala: '5x2', autoTeiji: true, arubaito: false, yukyuTipo: 'normal', principal: true, temShakai: true, temKoyo: true,
    admissao: '2026-11-03',
    faixas: [{ desde: '2026-11', v: 320000 }],
    jumin: []
  };

  /* Tabela de faixas (標準報酬月額) — limite superior e base */
  const FAIXAS = [[63000,58000],[73000,68000],[83000,78000],[93000,88000],[101000,98000],[107000,104000],[114000,110000],[122000,118000],[130000,126000],[138000,134000],[146000,142000],[155000,150000],[165000,160000],[175000,170000],[185000,180000],[195000,190000],[210000,200000],[230000,220000],[250000,240000],[270000,260000],[290000,280000],[310000,300000],[330000,320000],[350000,340000],[370000,360000],[395000,380000],[425000,410000],[455000,440000],[485000,470000],[515000,500000],[545000,530000],[575000,560000],[605000,590000],[635000,620000],[665000,650000],[695000,680000],[730000,710000],[770000,750000],[810000,790000],[855000,830000],[905000,880000],[955000,930000],[1005000,980000],[1055000,1030000],[1115000,1090000],[1175000,1150000],[1235000,1210000],[1295000,1270000],[1355000,1330000],[Infinity,1390000]];
  const faixaDe = media => FAIXAS.find(f => media < f[0])[1];

  /* Imposto retido na fonte — método oficial de cálculo eletrônico, tabela mensal coluna 甲, 2026 */
  /* ano = ano do PAGAMENTO do salário. 2027+: 給与所得控除 mínimo 57.500 e 基礎控除 51.667 */
  function gensen(A, dep, ano) {
    if (A <= 0) return 0;
    const y27 = (ano || 2026) >= 2027;
    let k;
    if (A <= (y27 ? 169444 : 158333)) k = y27 ? 57500 : 54167;
    else if (A <= 299999) k = Math.ceil(A * 0.3 + 6667);
    else if (A <= 549999) k = Math.ceil(A * 0.2 + 36667);
    else if (A <= 708330) k = Math.ceil(A * 0.1 + 91667);
    else k = 162500;
    const basic = A <= 2120833 ? (y27 ? 51667 : 48334) : A <= 2162499 ? 40000 : A <= 2204166 ? 26667 : A <= 2245833 ? 13334 : 0;
    const B = A - k - basic - 31667 * (dep || 0);
    if (B <= 0) return 0;
    const t = [[162500, .05105, 0], [275000, .1021, 8296], [579166, .2042, 36374], [750000, .23483, 54113], [1500000, .33693, 130688], [3333333, .4084, 237893], [Infinity, .45945, 408061]].find(r => B <= r[0]);
    return Math.max(0, Math.round((B * t[1] - t[2]) / 10) * 10);
  }
  /* Tabela mensal (月額表) 2026: degraus de ¥1.000 / ¥2.000 / ¥3.000, valor do degrau = cálculo no ponto médio */
  function gensenTabela(A, dep, ano) {
    if (A < 88000) return 0;
    if (A >= 740000) return gensen(A, dep, ano);
    let lo, w;
    if (A < 99000) { w = 1000; lo = 88000 + Math.floor((A - 88000) / w) * w; }
    else if (A < 221000) { w = 2000; lo = 99000 + Math.floor((A - 99000) / w) * w; }
    else { w = 3000; lo = 221000 + Math.floor((A - 221000) / w) * w; }
    return gensen(lo + w / 2, dep, ano);
  }

  /* Feriados nacionais do Japão (祝日), regras atuais */
  const holCache = {};
  function jpHolidays(y) {
    if (holCache[y]) return holCache[y];
    const H = {}, k = (m, d) => `${y}-${pad(m)}-${pad(d)}`;
    const nthMon = (m, n) => { const f = new Date(y, m - 1, 1).getDay(); return 1 + ((8 - f) % 7) + 7 * (n - 1); };
    const vern = Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
    const aut = Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
    [[1, 1, '元日'], [1, nthMon(1, 2), '成人の日'], [2, 11, '建国記念の日'], [2, 23, '天皇誕生日'], [3, vern, '春分の日'], [4, 29, '昭和の日'],
     [5, 3, '憲法記念日'], [5, 4, 'みどりの日'], [5, 5, 'こどもの日'], [7, nthMon(7, 3), '海の日'], [8, 11, '山の日'], [9, nthMon(9, 3), '敬老の日'],
     [9, aut, '秋分の日'], [10, nthMon(10, 2), 'スポーツの日'], [11, 3, '文化の日'], [11, 23, '勤労感謝の日']].forEach(([m, d, n]) => { H[k(m, d)] = n; });
    /* 国民の休日: dia entre dois feriados */
    for (const key of Object.keys(H)) {
      const d = parseKey(key); d.setDate(d.getDate() + 2); const k2 = keyOf(d);
      if (H[k2]) { const mid = parseKey(key); mid.setDate(mid.getDate() + 1); const km = keyOf(mid); if (!H[km] && mid.getDay() !== 0) H[km] = '国民の休日'; }
    }
    /* 振替休日: feriado no domingo -> próximo dia útil */
    for (const key of Object.keys(H).sort()) {
      const d = parseKey(key);
      if (d.getDay() === 0) { do { d.setDate(d.getDate() + 1); } while (H[keyOf(d)]); H[keyOf(d)] = '振替休日'; }
    }
    return (holCache[y] = H);
  }
  const holiday = k => jpHolidays(+k.slice(0, 4))[k] || '';
  const isBiz = d => d.getDay() !== 0 && d.getDay() !== 6 && !holiday(keyOf(d));
  /* Pagamento do salário do mês ym: dia `dia` do mês seguinte; fim de semana/feriado -> dia útil anterior */
  function payDate(ym, dia) {
    const [y, m] = ym.split('-').map(Number);
    const last = new Date(y, m + 1, 0).getDate();
    const d = new Date(y, m, Math.min(dia || 20, last));
    while (!isBiz(d)) d.setDate(d.getDate() - 1);
    return d;
  }

  function make(S, D, M) {
    const autoInt = span => span <= 360 ? 0 : (span - S.intCurto > S.jornada ? S.intExtra : S.intCurto);
    /* faixa manual (lista do usuário) */
    const faixaManual = ym => {
      const l = (S.faixas || []).slice().sort((a, b) => a.desde < b.desde ? -1 : 1);
      let v = l.length ? l[0].v : 0, desde = l.length ? l[0].desde : '';
      for (const f of l) if (f.desde <= ym) { v = f.v; desde = f.desde; }
      return { v, desde };
    };
    /* Teiji Kettei automático: em set/Y passa a valer a faixa calculada de mar–mai/Y,
       a não ser que o usuário tenha registrado uma faixa a partir de set/Y */
    const tjCache = {};
    const autoFaixa = Y => (tjCache[Y] ??= teiji(Y, null, null).faixa);
    const faixaInfo = ym => {
      const man = faixaManual(ym);
      if (S.autoTeiji === false) return { v: man.v, auto: false };
      const y = +ym.slice(0, 4), m = +ym.slice(5, 7), Y = m >= 9 ? y : y - 1, start = `${Y}-09`;
      if (man.desde >= start) return { v: man.v, auto: false };
      for (let yy = Y; yy >= Y - 30; yy--) {
        const st = `${yy}-09`;
        if (man.desde >= st) break;
        const a = autoFaixa(yy);
        if (a) return { v: a, auto: true, Y: yy };
      }
      return { v: man.v, auto: false };
    };
    const faixaFor = ym => faixaInfo(ym).v;

    /* Juminzei: valor anual do ano fiscal Y é descontado de junho/Y a maio/Y+1; sobra de centenas vai para junho */
    function juminFor(ym) {
      const y = +ym.slice(0, 4), m = +ym.slice(5, 7), fy = m >= 6 ? y : y - 1;
      const e = (S.jumin || []).find(x => +x.ano === fy);
      if (!e || !(+e.total > 0)) return 0;
      const p = Math.floor(+e.total / 12 / 100) * 100;
      return m === 6 ? +e.total - p * 11 : p;
    }
    /* Escala por data: '5x2' (adicional só no 6º/7º dia seguido), '4x2' (todo sábado/domingo), 'nenhum' */
    const escalaFor = k => {
      const l = (S.escalas || []).slice().sort((a, b) => a.desde < b.desde ? -1 : 1);
      let v = S.escala || '5x2';
      for (const e of l) if (e.desde <= k) v = e.tipo;
      return v;
    };
    const trabalhou = k => { const d = D[k]; return !!(d && d.ini && (d.turno === 'DIA' || d.turno === 'NOITE' || !d.turno)); };
    const seguidos = k => { let n = 0; const d = parseKey(k); for (let i = 0; i < 14; i++) { if (!trabalhou(keyOf(d))) break; n++; d.setDate(d.getDate() - 1); } return n; };
    function day(k, nowHM) {
      const d = D[k] || {}, t = d.turno || '', b = S.base;
      const r = { k, turno: t, total: 0, normal: 0, extra: 0, noite: 0, fds: 0, pay: 0, int: 0, work: false, yuk: false, cedo: false, open: false, ini: d.ini || '', fim: d.fim || '', obs: d.obs || '' };
      if (t === 'YUKYU') { r.yuk = true; r.pay = b * S.yukyuH; return r; }
      if (t === 'FALTA') { r.falta = true; return r; }
      if (t === 'FOLGA' || t === 'FERIADO' || !d.ini) return r;
      let fim = d.fim;
      if (!fim) { r.open = true; if (!nowHM) return r; fim = nowHM; }
      /* arredondamento da empresa: entrada para cima, saída para baixo */
      const U = Math.max(1, Math.min(60, +S.arred || 5));
      const s = Math.ceil(toMin(d.ini) / U) * U;
      const e = Math.floor(toMin(fim) / U) * U;
      let span = e - s; if (span < 0) span += 1440; if (span >= 1440) span -= 1440;
      r.iniC = pad(Math.floor(s / 60) % 24) + ':' + pad(s % 60); r.fimC = pad(Math.floor(e / 60)) + ':' + pad(e % 60);
      if (!d.fim && span > 960) return r;
      const int = d.int != null && d.int !== '' ? +d.int : autoInt(span);
      const tot = Math.max(0, span - int);
      let no = 0;
      for (let m = s; m < s + span; m++) { const x = m % 1440; if (x >= 1320 || x < 300) no++; }
      if (no > 0 && t === 'NOITE') no = Math.max(0, no - int);
      const wd = parseKey(k).getDay();
      let fds = 0;
      if (!S.arubaito) {
        const esc = escalaFor(k);
        if (esc === '4x2' || esc === 'sempre') fds = wd === 6 ? S.pSab : wd === 0 ? S.pDom : 0;
        else if (esc === '5x2') { const n = seguidos(k); fds = n === 6 ? S.pSab : n >= 7 ? S.pDom : 0; }
      }
      r.int = int; r.total = tot; r.normal = Math.min(tot, S.jornada); r.extra = tot - r.normal; r.noite = no; r.fds = fds;
      r.pay = b * r.normal / 60 + b * (1 + S.pExtra / 100) * r.extra / 60 + b * S.pNoite / 100 * no / 60 + b * fds / 100 * tot / 60;
      r.work = tot > 0;
      /* 遅刻 / 早退: automático em empresa com horário fixo, ou marcado à mão */
      const fixo = !S.arubaito && (t === 'DIA' || t === 'NOITE' || !t);
      const std = toMin(t === 'NOITE' ? (S.iniNoite || '20:30') : (S.iniDia || '08:30'));
      const fimStd = std + S.jornada + S.intCurto;
      r.atraso = !!d.atraso || (fixo && !d.hayade && s > std);
      r.cedo = !!d.cedo || (fixo && tot > 0 && s + span < fimStd);
      return r;
    }

    function month(ym, today, nowHM, semDesc) {
      const [y, m] = ym.split('-').map(Number), n = new Date(y, m, 0).getDate(), b = S.base;
      const o = { ym, days: [], faltas: 0, atrasos: 0, tot: 0, normal: 0, extra: 0, noite: 0, pNorm: 0, pExtra: 0, bruto: 0, work: 0, folga: 0, yuk: 0, cedo: 0, d8: 0, dPay: 0 };
      for (let i = 1; i <= n; i++) {
        const k = `${ym}-${pad(i)}`, r = day(k, k === today ? nowHM : null);
        o.days.push(r);
        o.tot += r.total; o.normal += r.normal; o.extra += r.extra; o.noite += r.noite;
        o.pNorm += b * r.normal / 60; o.pExtra += b * (1 + S.pExtra / 100) * r.extra / 60; o.bruto += r.pay;
        if (r.work) o.work++; if (r.yuk) o.yuk++;
        if (r.turno === 'FOLGA' || r.turno === 'FERIADO') o.folga++;
        if (r.falta) o.faltas++;
        if (r.cedo) o.cedo++; if (r.atraso) o.atrasos++; if (r.work && r.total >= S.jornada) o.d8++; if (r.pay > 0) o.dPay++;
      }
      o.bruto = Math.round(o.bruto); o.pNorm = Math.round(o.pNorm); o.pExtra = Math.round(o.pExtra);
      o.pAdic = o.bruto - o.pNorm - o.pExtra; o.pagos = o.work + o.yuk;
      const mm = M[ym] || {};
      o.ref = S.refeicao * o.d8; o.transp = S.transp * o.dPay; o.bonus = +mm.bonus || 0;
      o.trib = o.bruto + o.ref + o.bonus; o.brutoT = o.trib + o.transp;
      if (semDesc) return o;
      const f = faixaFor(ym), on = o.brutoT > 0, sh = on && S.temShakai !== false && f > 0;
      o.faixa = f; o.faixaAuto = faixaInfo(ym).auto;
      o.kenko = sh ? jr(f * S.rKenko / 100) : 0;
      o.kodomo = sh ? jr(f * S.rKodomo / 100) : 0;
      o.kaigo = sh && S.kaigo ? jr(f * S.rKaigo / 100) : 0;
      o.nenkin = sh ? jr(Math.min(650000, Math.max(88000, f)) * S.rNenkin / 100) : 0;
      o.koyo = on && S.temKoyo !== false ? jr(o.brutoT * S.rKoyo / 100) : 0;
      o.shakai = o.kenko + o.kodomo + o.kaigo + o.nenkin;
      o.baseIR = Math.max(0, o.trib - o.shakai - o.koyo);
      o.irAno = payDate(ym, S.payDia).getFullYear();
      o.irAuto = S.principal === false ? 0 : gensenTabela(o.baseIR, S.dep, o.irAno);
      o.irManual = mm.ir != null && mm.ir !== '';
      o.ir = o.irManual ? +mm.ir : o.irAuto;
      o.juminAuto = on ? juminFor(ym) : 0;
      o.juminManual = mm.jumin != null && mm.jumin !== '';
      o.jumin = o.juminManual ? +mm.jumin : o.juminAuto; o.outros = +mm.outros || 0; o.adiant = +mm.adiant || 0;
      o.desc = o.shakai + o.koyo + o.ir + o.jumin + o.outros + o.adiant;
      o.liq = o.brutoT - o.desc;
      return o;
    }

    function yukyu(todayKey) {
      const adm = parseKey(S.admissao || '2026-11-03'), today = parseKey(todayKey);
      const TAB = { normal: [10, 11, 12, 14, 16, 18, 20], '4': [7, 8, 9, 10, 12, 13, 15], '3': [5, 6, 6, 8, 9, 10, 11], '2': [3, 4, 4, 5, 6, 6, 7], '1': [1, 2, 2, 2, 3, 3, 3] };
      const tipo = S.yukyuTipo || 'normal';
      if (tipo === 'off') return { off: true, lots: [], semSaldo: 0, saldo: 0, conc: 0, usado: 0, atual: null };
      const sched = TAB[tipo] || TAB.normal, lots = [];
      for (let i = 0; i < 15; i++) {
        const gr = new Date(adm.getFullYear(), adm.getMonth() + 6 + 12 * i, adm.getDate());
        lots.push({ n: i + 1, g: gr, e: new Date(gr.getFullYear() + 2, gr.getMonth(), gr.getDate()), y1: new Date(gr.getFullYear() + 1, gr.getMonth(), gr.getDate()), dias: sched[Math.min(i, 6)], used: 0, used1y: 0 });
      }
      let semSaldo = 0, ajuste = 0;
      /* Saldo informado pela pessoa (quem começou a usar o app depois de já trabalhar):
         em `data` ela tinha `saldo` dias. O que falta foi usado antes do app, tirando dos lotes mais antigos. */
      const ini = S.yukyuIni && S.yukyuIni.data ? S.yukyuIni : null;
      if (ini) {
        const di = parseKey(ini.data);
        const vigI = lots.filter(l => l.g <= di && di < l.e);
        let antes = vigI.reduce((a, l) => a + l.dias, 0) - (+ini.saldo || 0);
        if (antes < 0) { lots.push({ n: '+', g: di, e: new Date(di.getFullYear() + 2, di.getMonth(), di.getDate()), y1: new Date(di.getFullYear() + 1, di.getMonth(), di.getDate()), dias: -antes, used: 0, used1y: 0, extra: true }); ajuste = -antes; antes = 0; }
        for (const l of vigI) { const u = Math.min(antes, l.dias); l.used += u; l.antes = u; antes -= u; }
      }
      for (const k of Object.keys(D).filter(k => D[k].turno === 'YUKYU' && (!ini || k >= ini.data)).sort()) {
        const d = parseKey(k);
        const l = lots.filter(l => l.g <= d && d < l.e && l.used < l.dias).sort((a, b) => a.g - b.g)[0];
        if (l) l.used++; else semSaldo++;
        lots.forEach(l => { if (l.g <= d && d < l.y1) l.used1y++; });
      }
      lots.forEach(l => { l.rest = l.dias - l.used; l.st = today < l.g ? 'futuro' : today >= l.e ? 'expirado' : 'vigente'; });
      const vig = lots.filter(l => l.st === 'vigente');
      const atual = lots.filter(l => l.g <= today && today < l.y1 && l.dias >= 10).pop();
      lots.sort((a, b) => a.g - b.g);
      return { lots, semSaldo, ajuste, ini, saldo: vig.reduce((a, l) => a + l.rest, 0), conc: lots.filter(l => l.st !== 'futuro' && !l.extra).reduce((a, l) => a + l.dias, 0), usado: lots.reduce((a, l) => a + l.used, 0) + semSaldo, atual };
    }

    function teiji(Y, today, nowHM) {
      const ms = [`${Y}-03`, `${Y}-04`, `${Y}-05`].map(ym => { const o = month(ym, today, nowHM, true); return { ym, v: o.brutoT, dias: o.pagos, ok: o.pagos >= 17 }; });
      const ok = ms.filter(x => x.ok);
      const media = ok.length ? Math.round(ok.reduce((a, x) => a + x.v, 0) / ok.length) : 0;
      return { ms, media, faixa: media ? faixaDe(media) : 0 };
    }

    return { day, month, yukyu, teiji, escalaFor, seguidos, faixaFor, faixaInfo, faixaManual, autoInt, juminFor };
  }

  g.Calc = { DEF, FAIXAS, faixaDe, gensen, gensenTabela, jpHolidays, holiday, isBiz, payDate, make, toMin, pad, keyOf, parseKey };
  if (typeof module !== 'undefined') module.exports = g.Calc;
})(typeof window !== 'undefined' ? window : globalThis);
