/* 실손 카드뉴스 · 카톡 문구 생성 엔진 (앱과 고객용 페이지가 같이 씀) */
const SS = (() => {
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nl = s => esc(s).replace(/\n/g, '<br>');

/* ---------- 가입 종류 ---------- */
const TYPES = {
  gen: {label:'일반', prod:'실손의료비보험2605', sign:'phone'},
  grp: {label:'개인단체연계형', prod:'실손의료비보험(개인단체연계형)2605', sign:'web'},
  ren: {label:'만기재가입', prod:'실손의료비보험(만기재가입)2605', sign:'phone'},
  cvt: {label:'전환용', prod:'실손의료비보험(계약전환용)2605', sign:'phone'},
  rep: {label:'재매입', prod:'실손의료비보험(재매입용)2611', sign:'phone'},
  ill: {label:'유병력자 신규', prod:'간편실손의료비보험(유병력자용)2711', sign:'phone'},
  ilr: {label:'유병력자 만기재가입', prod:'간편실손의료비보험(유병력자용)2504_만기재가입용', sign:'phone'}
};
const FIXED = {
  five: {pay:'월납', mt:'5년', pt:'5년', rn:'1년', rr:'5년', age:'100세'},
  ill:  {pay:'월납', mt:'3년', pt:'3년', rn:'1년', rr:'3년', age:'100세'}
};
const isIll = t => t === 'ill' || t === 'ilr';
const fixed = t => isIll(t) ? FIXED.ill : FIXED.five;
/* 보장 금액 (만원). 제안서와 다르면 d.am 으로 바꿔 넣음 */
const AM = {gi:5000, go:20, ji:5000, jo:20, bi:1000, bo:20, t1:350, t2:250, t3:300, mri:200, ii:5000, io:20};
const AMK = {five:['gi','go','ji','jo'], ill:[]};
const LIM = {5000:20, 3000:15, 1000:10}; /* 입원 한도 → 통원 (정해진 3가지 조합만 있음) */
const amo = d => Object.assign({}, AM, d.am || {});
const nw = n => Number(n).toLocaleString('ko-KR');
const fm = n => (n >= 1000 && n % 1000 === 0 ? (n / 1000) + '천' : nw(n)) + '만원';
const AG = {nm:'김희정', tt:'PA', ph:'010-7457-3252'};
const ag = d => Object.assign({}, AG, d.ag || {});
const SIGNS = {phone:'스마트폰', web:'홈페이지', paper:'종이서명'};

/* 담보 단위 (인수 결과를 담보별로 고름) */
const UNITS5 = [
  ['Gsh','급여 · 상해'],['Gjb','급여 · 질병'],
  ['Jsh','비급여 중증 · 상해'],['Jjb','비급여 중증 · 질병'],
  ['Bsh','비급여 비중증 · 상해'],['Bjb','비급여 비중증 · 질병'],
  ['T3','3대 비급여 (중증·비중증)']
];
const UNITSI = [['Ish','상해 입원의료비'],['Ijb','질병 입원의료비'],['Osh','상해 외래의료비'],['Ojb','질병 외래의료비']];
const units = t => isIll(t) ? UNITSI : UNITS5;
const ilWhy = d => d.t === 'ill' ? ((d.r || {}).il || '').trim() : '';
/* 특이사항 = 직접 적은 줄 + 담보별 할증·가입불가 사유 (순서: 일반 → 가입불가 → 할증 → 부담보) */
function spRows(d) {
  const rs = d.r || {}, s = d.s || {};
  const auto = [];
  ['na', 'hz'].forEach(kind => {
    const why = (rs[kind] || '').trim(); if (!why) return;
    const us = units(d.t).filter(([k]) => kind === 'na' ? s[k] === 'x' : s[k] && s[k] !== 'x'); if (!us.length) return;
    const groups = {}; us.forEach(([k, l]) => { const tag = kind === 'na' ? '가입불가' : s[k]; (groups[tag] = groups[tag] || []).push(l); });
    auto.push({k: kind, t: Object.entries(groups).map(([tag, ls]) => `${ls.join(', ')} ${tag}`).join(' / ')});
    auto.push({k: 'w' + kind, t: why});
  });
  const rank = r => ({na: 1, wna: 1, hz: 2, whz: 2, bu: 3})[r.k] || 0;
  const base = (d.sp || []).filter(r => (r.t || '').trim() && !(r.t.trim() === ILL_DEFAULT[0].t && !r.k) && !(isIll(d.t) && r.k === 'bu'));
  return [...base, ...auto].map((r, i) => [r, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]);
}

/* 특이사항 표시 */
const LABELS = {
  '':      {t:'',        c:'sp'},
  hz:      {t:'할증',     c:'hz'},
  whz:     {t:'할증 사유', c:'hz'},
  wil:     {t:'',        c:'sp'},
  wna:     {t:'가입불가 사유', c:'na'},
  na:      {t:'가입불가', c:'na'},
  bu:      {t:'부담보',   c:''},
  ok:      {t:'보장',     c:'ok'},
  ex:      {t:'보상제외', c:''},
  ill:     {t:'유병력',   c:'hz'}
};
const PICK = ['hz', 'bu', 'na', ''];
const ILL_DEFAULT = [
  {k:'', t:'가입 상품 : 유병력자 실손의료보험 (일반 실손의료보험 거절로 유병력자 실손 제안)'}
];

function buBox(d) {
  if (isIll(d.t)) return '';
  const rows = (d.sp || []).filter(r => r.k === 'bu' && (r.t || '').trim());
  if (!rows.length) return '';
  return `<div class="bubox"><b>⚠ 부담보</b><p>${rows.map(r => nl(r.t.trim().replace(/\s*부담보\s*$/, '') || r.t.trim())).join(' / ')}</p></div>`;
}
const st = (d, k) => { const v = (d.s || {})[k] || ''; return v === 'x' ? {x:true} : v ? {h:v} : {}; };
const tg = o => o.h ? `<span class="tg">${esc(o.h)}</span>` : '';
const won = p => { const n = String(p || '').replace(/[^\d]/g, ''); return n ? Number(n).toLocaleString('ko-KR') : '0'; };

/* ---------- 표지 ---------- */
function specials(d) {
  const rows = spRows(d);
  if (!rows.length) return '';
  return `<div class="spc"><b>가입 조건 (심사 결과)</b>${rows.map(r => {
    const L = LABELS[r.k] || LABELS[''];
    return `<p class="sl sl-b sl-f${L.t ? '' : ' sl-n'}">${L.t ? `<span class="bd ${L.c}">${L.t}</span>` : ''}<span>${nl(r.t)}</span></p>`;
  }).join('')}</div>`;
}
function coverRow(name, amt, o, em) {
  if (o.x) return `<div class="cb-row na"><span>${name}</span><b>가입불가</b></div>`;
  return `<div class="cb-row"><span>${name}${tg(o)}</span><b>${amt}</b>${em ? `<em>${em}</em>` : ''}</div>`;
}
function coverGroup(d, g, label, amt) {
  const a = st(d, g + 'sh'), b = st(d, g + 'jb');
  if (!a.x && !b.x && (a.h || '') === (b.h || '')) return coverRow(label + ' 입원 / 통원', amt, a);
  return coverRow(label + ' 상해 입원 / 통원', amt, a) + coverRow(label + ' 질병 입원 / 통원', amt, b);
}
function prodHTML(d) {
  const p = esc(d.pn || TYPES[d.t].prod);
  return isIll(d.t) ? p.replace('(유병력자용)', '<em>(유병력자용)</em>') : p;
}
function cover(d) {
  const ill = isIll(d.t), m = Object.assign({}, fixed(d.t), d.m || {}), A = amo(d);
  const meta = [esc(m.pay), `갱신 주기 ${esc(m.rn)}`, `만기 ${esc(m.mt)} / 납기 ${esc(m.pt)}`, `재가입 주기 ${esc(m.rr)}`, `최종보장연령 ${esc(m.age || '100세')}`, `상해급수 ${esc(m.gr || '')}`];
  const rows = ill
    ? coverRow('상해 입원의료비', fm(A.ii), st(d,'Ish')) + coverRow('질병 입원의료비', fm(A.ii), st(d,'Ijb')) +
      coverRow('상해 외래의료비', fm(A.io), st(d,'Osh')) + coverRow('질병 외래의료비', fm(A.io), st(d,'Ojb'))
    : coverGroup(d, 'G', '급여', fm(A.gi) + ' / ' + fm(A.go)) + coverGroup(d, 'J', '중증 비급여', fm(A.ji) + ' / ' + fm(A.jo)) +
      coverGroup(d, 'B', '비중증 비급여', fm(A.bi) + ' / ' + fm(A.bo)) +
      coverRow('3대 비급여', nw(A.t1) + ' · ' + nw(A.t2) + ' · ' + fm(A.t3), st(d,'T3'), '근골격계 이학요법치료·체외충격파치료 · 주사료 · 자기공명영상진단');
  return `<div class="slide"><div class="cb">
<div class="cb-top"><img class="cb-logo" alt="DB손해보험" src="${LOGO}"><span class="cb-tag">함께, 약속</span></div>
<p class="cb-ttl">실손의료비보험 가입 제안서</p>
<h1 class="cb-h1">${esc(d.n)} <small>고객님</small></h1>
<p class="cb-prod${ill ? ' cb-prod-y' : ''}">${prodHTML(d)}</p>
<div class="cb-card">
<div class="cb-head"><div><span class="cb-badge">${ill ? '유병력자 실손' : '5세대 실손'}</span><p class="cb-plabel">보장보험료</p></div><div class="cb-price"><small>월</small><b>${won(d.p)}</b><i>원</i></div></div>
<hr class="cb-hr"><p class="cb-cvh">보장내용</p>${rows}
<div class="cb-meta">${meta.filter(Boolean).map(x => `<span>${x}</span>`).join('')}</div>
${specials(d)}
</div>
${d.t === 'grp' ? '<div class="cb-notice"><span class="cb-bell">🔔</span><p>단체연계형 실손을 가입하기 위해서는 <b>퇴직예정원</b> or <b>경력증명서</b>를 제출해 주셔야 합니다!</p></div>' : ''}
${[ilWhy(d), (d.w || '').trim()].filter(Boolean).length ? `<div class="cb-msg"><b>MEMO</b>${[ilWhy(d), (d.w || '').trim()].filter(Boolean).map(t => `<p>${nl(t)}</p>`).join('')}</div>` : ''}
<p class="cb-hint">옆으로 넘겨서 보세요 →</p>
</div></div>`;
}

/* ---------- 5세대 보장 장 ---------- */
const slide = (step, h2, body) => `<div class="slide"><div class="pad"><section><p class="step">${step}</p><h2>${h2}</h2>${body}</section></div></div>`;
function who(d, g) { const a = st(d, g+'sh'), b = st(d, g+'jb'); return a.x ? '질병' : b.x ? '상해' : '상해·질병'; }
function pair(d, g, mk, cls) {
  const out = [];
  [['sh','상해'],['jb','질병']].forEach(([k, n]) => { const o = st(d, g + k); if (!o.x) out.push(mk(k, n, tg(o))); });
  return `<div class="items${cls ? ' ' + cls : ''}">${out.join('')}</div>` + buBox(d);
}
const dropped = (d, g) => st(d, g+'sh').x && st(d, g+'jb').x;

function sec5(d) {
  const S = [], A = amo(d);
  if (!dropped(d,'G')) S.push(['급여 (' + who(d,'G') + ')', pair(d, 'G', (k, n, t) => `<div class="it ${k}"><div class="nm">${n} 입원${t}</div><div class="amt">${fm(A.gi)}</div><div class="ded">자기부담금: 20%<br>연간 자기부담 총액 200만원</div><hr class="it-hr"><div class="nm">${n} 통원${t}</div><div class="amt">${fm(A.go)}</div><div class="ded">자기부담금: 1만(병·의원) ~ 2만(상급·종합병원) vs 보장대상 20%, vs 건강보험 본인부담률 중 큰 금액</div><div class="cnt">보장횟수: 무제한</div></div>`) +
    `<p class="easy">급여는 건강보험이 적용되는 진료예요. 입원은 본인이 낸 금액의 20%를 빼고 보상하며, 1년 동안 빼는 금액은 합쳐서 200만원을 넘지 않아요. 통원은 병원 규모별 금액, 20%, 건강보험 본인부담률을 비교해 가장 큰 금액을 빼요.</p><div class="fbox"><h3 class="fh">건강보험 본인부담률</h3><div class="formula">급여 일부 본인부담 항목의 본인부담금 합계<hr>급여 일부 본인부담 항목의 본인부담금 합계 + 급여 공단부담금 합계</div><p class="easy">급여 진료비 중 본인이 낸 비율이에요. 급여 통원 자기부담금을 정할 때 비교하는 값이에요.</p></div><ul class="nt"><li>국민건강보험법 또는 의료급여법을 적용받지 못한 경우, 실부담 금액에서 공제금액을 뺀 금액의 40%를 가입금액 한도로 보상</li><li>치료받던 중 보험계약 종료 시, 계속 중인 입원 및 통원에 대하여 보험계약 종료일 다음날부터 180일까지 보상 (단, 통원은 최대 90회 한도 내에서 보상)</li><li>의료비를 감면받은 경우 감면 후 금액으로 보상. 단, 감면받은 의료비가 근로소득에 포함되거나 유공자 예우에 의해 감면된 경우는 감면 전 금액으로 보상</li></ul><h3 style="margin-top:22px">급여 보장 참고사항</h3><ul class="nt"><li>임신·출산 급여의료비 보장 (산모가 분만예정일 280일 이전 가입한 경우)</li><li>발달장애(F80~F89) 관련 급여의료비 보장 (태아 상태로 가입한 경우 18세까지 보장)</li><li>불임: 보험가입일 2년 후부터 급여항목 보장 (불임 치료 전체가 아니라, 습관성 유산·불임·인공수정 관련 합병증 급여 항목이 대상)</li><li>선천성뇌질환: 태아 가입 시 급여항목 보장</li><li>피부질환: 심한 농양 발생 등 급여 인정부분 보장</li><li>치과/한의원: 급여 인정부분 보장</li></ul>`]);
  if (!dropped(d,'J')) S.push(['비급여 · 중증 (' + who(d,'J') + ')', pair(d, 'J', (k, n, t) => `<div class="it ${k}"><div class="nm">${n} 입원${t}</div><div class="amt">${fm(A.ji)}</div><div class="ded">자기부담금: 30%<br>상급병실료차액: 비급여 병실료의 50% (단, 1일 평균금액 10만원 한도)<br>연간 자기부담 총액 <span class="red">500만원</span></div><hr class="it-hr"><div class="nm">${n} 통원${t}</div><div class="amt">${fm(A.jo)}</div><div class="ded">자기부담금: 3만원 vs 30% 중 큰 금액</div><div class="cnt">보장횟수: 100회</div></div>`) +
    `<p class="nt red" style="padding-left:0">▶ 중증비급여: 암, 뇌혈관, 심장질환, 희귀난치성질환 등 건강보험 산정특례 대상 질환 및 그 질환과 의학적 인과관계가 분명한 합병증 치료</p><p class="easy">중증 비급여는 산정특례 대상 질환과 그 합병증 치료에 해당하는 비급여 진료만 이 기준으로 보상해요. 그 밖의 비급여는 다음 장의 비중증 비급여 기준을 따라요.</p>`]);
  if (!dropped(d,'B')) S.push(['비급여 · 비중증 (' + who(d,'B') + ')', pair(d, 'B', (k, n, t) => `<div class="it ${k}"><div class="nm">${n} 입원${t}</div><div class="amt">${fm(A.bi)}</div><div class="ded">자기부담금: 50%</div><div class="lim">병/의원 1회 비급여 입원의료비 보장 한도 : <b>300만원</b><br>종합병원이상 1회 비급여 입원의료비 보장 한도 : <b>1천만원</b></div><hr class="it-hr"><div class="nm">${n} 통원${t}</div><div class="amt">${fm(A.bo)}</div><div class="ded">자기부담금: 5만원 vs 50% 중 큰 금액</div><div class="cnt">보장일수: 100일</div></div>`, 'pp nz') +
    `<h3 style="margin-top:22px">보상받을 때 참고사항</h3><ul class="nt"><li class="red">1일 다수 병원 방문 시: 보상 일수는 1일 차감 / 자기부담금은 병원별 각각 적용</li><li>외국의료기관, 요양원, 산후조리원 등 제외</li></ul>`]);
  const t3 = st(d, 'T3');
  if (!t3.x) {
    const T = tg(t3);
    S.push(['3대 비급여 · 중증 (상해·질병 / 입·통원)', `<div class="items"><div class="it yl"><div class="nm">근골격계 이학요법치료·체외충격파치료${T}</div><div class="amt">${fm(A.t1)}</div><div class="ded">자기부담금: 3만원 vs 30% 중 큰 금액 (행위료, 약제비, 치료재료대 포함)</div><div class="cnt">보장횟수: 50회</div></div><p class="nt" style="padding-left:0;font-size:14px;margin-top:6px">▶ 근골격계 기능 개선 및 통증감소를 위하여 실시하는 치료행위(FIMS, 신장분사치료, 도수치료, 증식치료, 비침습적 무통증 신호요법 등)</p><div class="it yl"><div class="nm">주사료${T}</div><div class="amt">${fm(A.t2)}</div><div class="ded">자기부담금: 3만원 vs 30% 중 큰 금액 (치료행위를 합산)</div><div class="cnt">보장횟수: 50회</div></div><p class="nt" style="padding-left:0;font-size:14px;margin-top:6px">▶ 항암제, 항생제, 희귀의약품 주사료는 3대 비급여 주사료 한도(${fm(A.t2)})를 차감하지 않고, 일반 급여/비급여 의료비 기준으로 본 심사 후 보상</p><div class="it yl"><div class="nm">자기공명영상진단${T}</div><div class="amt">${fm(A.t3)}</div><div class="ded">자기부담금: 3만원 vs 30% 중 큰 금액 (조영제, 판독료 포함)</div><div class="cnt">보장횟수: 무제한</div></div><p class="nt" style="padding-left:0;font-size:14px;margin-top:6px">▶ MRI/MRA. 보건복지부에서 고시하는 [건강보험 행위 급여, 비급여 목록표 및 급여 상대가치점수]상의 MRI/MRA 범주에 따름. 자기공명영상진단 결과를 다른 의료기관에서 판독하는 경우 포함</p></div>` + buBox(d)]);
    S.push(['3대 비급여 · 비중증 (상해·질병 / 입·통원)', `<div class="items pp"><div class="it "><div class="nm">자기공명영상진단 (상해·질병 / 입·통원)${T}</div><div class="amt">${fm(A.mri)}</div><div class="ded">자기부담금: 5만원 vs 50% 중 큰 금액 (조영제, 판독료 포함)</div><div class="cnt">보장횟수: 무제한</div></div></div>${buBox(d)}<div class="xbox">비중증 경우 근골격계 이학요법치료(도수치료·증식치료 등), 체외충격파치료, 비급여 주사제 보장 제외</div><p class="easy">중증이 아닌 비급여 진료에서는 3대 비급여 중 자기공명영상진단(MRI)만 ${fm(A.mri)} 한도로 보장되고, 근골격계 이학요법치료(도수치료·증식치료 등)·체외충격파치료·비급여 주사제는 보장되지 않아요.</p>` + WARN]);
  }
  const out = S.map(([h, b], i) => slide('보장내용 ' + (i + 1), h, b));
  out.push(slide('갱신 · 재가입 · 보험료 변동', '1년마다 갱신, 5년마다 재가입', `<div class="one">100세까지 보장 가능하나, <b>1년마다 보험료가 갱신</b>되고 <b>5년마다 재가입 시점의 약관으로 보장내용이 변경</b>될 수 있음.</div><ul class="nt"><li>실손보험은 1년마다 갱신으로 보험료가 오르거나 내리거나 변동됩니다.</li><li>실손보험을 여러 개 가지고 계실 경우 '비례보상'됩니다.</li><li>이 보험은 중도해지 시 해지환급금은 없거나 납입보험료보다 적을 수 있습니다.</li></ul><p class="easy">비례보상은 실손을 여러 개 갖고 있어도 실제 쓴 의료비 안에서 보험사끼리 나눠 보상한다는 뜻이에요.</p><h3>갱신 시 [비중증 비급여] 보상금액에 따른 할증 안내</h3><div class="steps">${STEPS.map(([l,p,t,c]) => `<div class="st"><span class="lv">${l}</span><div class="bar"><i style="width:100%;background:${c}">${t}</i></div><span class="pc">${p}</span></div>`).join('')}</div><ul class="nt"><li>할인·할증 판정기간: 다음 갱신일이 속한 달의 3개월 전 마지막 날부터 직전 1년간</li><li>예시: 갱신일이 24.07.01인 경우 3개월 전 마지막 날: 24.04.30 → 2023.05.01 ~ 2024.04.30 기간 동안의 지급보험금을 기준으로 보험료 차등제 할인·할증 구간</li><li>보험금 지급 이력은 1년마다 초기화</li><li class="red">비중증 비급여 특약의 보험료만 할증되며, 중증 비급여 특약과 실손보험료 모두 할증되는 것은 아님</li></ul><p class="easy">판정기간 동안 받은 비중증 비급여 보험금에 따라 비중증 비급여 특약 보험료만 할인되거나 할증돼요.</p>`));
  out.push(slide('계약 전환', '계약 전환 제도', `<ul class="nt"><li>1~4세대 실손 가입자는 5세대로 전환 가능</li><li>6개월 이내 기존 상품으로 돌아갈 수 있음. (단, 전환 후 보험금 수령이 없을 경우만 가능하며, 전환 후 3개월 이내 철회는 보험금 지급 사유가 발생하더라도 가능)</li><li>2013년 3월 이전 재가입 조건이 없는 1·2세대 실손 가입자는 2026년 11월 이후 선택형 할인 특약 또는 계약전환 할인 제도 적용 가능</li><li class="red">선택형 할인 특약이란? 기존 1·2세대 실손을 유지하면서 일부 비급여 보장을 제외하고 보험료를 할인받는 제도</li></ul>`));
  if (d.t === 'ren') out.push(slide('4세대 vs 5세대', '지금 실손(4세대)과 무엇이 달라지나요?', CMP));
  return out.join('');
}
const WARN = '<div class="warn"><b>꼭 확인해 주세요</b><br>이 안내는 제안서 내용을 정리한 것으로, 보장 내용의 전부가 아닙니다. 실손의료비보험의 보장 기준은 제도와 약관 개정에 따라 계속 바뀌고 있습니다. 실제 보장 여부와 구체적인 보장 내용은 담당 설계사 또는 DB손해보험에 꼭 문의해 주세요.</div>';
const STEPS = [['1단계','할인','0원 (보험금 지급실적 없음)','#7cd3a0'],['2단계','0%','0원 초과 ~ 100만원 미만','#cfd8d4'],['3단계','100%','100만원 이상 ~ 150만원 미만','#ffd23a'],['4단계','200%','150만원 이상 ~ 300만원 미만','#ff9f5a'],['5단계','300%','300만원 이상','#ff6b6b']];
const CMP = `<table class="cmp"><thead><tr><th>구분</th><th>4세대</th><th class="n5">5세대 (이번 가입)</th></tr></thead><tbody>
<tr><th>급여 입원</th><td>자기부담금 20%, 연간 자기부담 총액 200만원</td><td class="n5">4세대와 동일</td></tr>
<tr><th>급여 통원</th><td>1만(병·의원) ~ 2만(상급·종합병원) vs 20% 중 큰 금액</td><td class="n5">1만(병·의원) ~ 2만(상급·종합병원) vs 20% <span class="red">vs 건강보험 본인부담률</span> 중 큰 금액</td></tr>
<tr><th>비급여 구분</th><td>비급여 한 가지로 보장</td><td class="n5"><span class="red">중증 / 비중증</span>으로 나눠 보장</td></tr>
<tr><th>중증 비급여 입원</th><td>연간 5,000만원, 자기부담금 30%<br>자기부담 한도 없음</td><td class="n5">자기부담금 30%, 연간 자기부담 총액 <span class="red">500만원</span></td></tr>
<tr><th>중증 비급여 통원</th><td>회당 20만원, 3만원 vs 30% 중 큰 금액</td><td class="n5">4세대와 동일</td></tr>
<tr><th>비중증 비급여 입원</th><td>연간 5,000만원, 자기부담금 30%<br>입원 1회 한도 없음</td><td class="n5">연간 <span class="red">1,000만원</span>, 자기부담금 <span class="red">50%</span><br>1회 한도: 병·의원 300만원 / 종합병원 이상 1천만원</td></tr>
<tr><th>비중증 비급여 통원</th><td>회당 20만원, 3만원 vs 30% 중 큰 금액</td><td class="n5"><span class="red">일당</span> 20만원, <span class="red">5만원 vs 50%</span> 중 큰 금액, 100일</td></tr>
<tr><th>3대 비급여 (비중증)</th><td>근골격계 이학요법치료, 체외충격파치료, 비급여 주사제, MRI 보장</td><td class="n5">MRI 200만원만 보장<br><span class="red">근골격계 이학요법치료(도수치료·증식치료 등)·체외충격파치료·비급여 주사제 보장 제외</span></td></tr>
<tr><th>보상하지 않는 사항</th><td>미용·성형 등</td><td class="n5">4세대와 동일<br>+ 비중증: <span class="red">미등재 신의료기술</span></td></tr>
<tr><th>보험료 할인·할증</th><td>이용량에 따라 할인·할증 (단, 중증질환 제외)</td><td class="n5">4세대와 동일</td></tr>
</tbody></table><p class="easy">중증 질환 치료는 4세대와 비슷하게 보장되고, 중증이 아닌 비급여 치료는 내는 돈이 늘고 보장이 줄어요.</p>`;

/* ---------- 유병력자 보장 장 ---------- */
function secI(d) {
  const out = [], A = amo(d), m = Object.assign({}, fixed(d.t), d.m || {});
  const it = (k, nm, amt, ded) => { const o = st(d, k); return o.x ? '' : `<div class="it ${k.slice(1)}"><div class="nm">${nm}${tg(o)}</div><div class="amt">${amt}</div><div class="ded">${ded}</div></div>`; };
  const wh = (a, b) => st(d,a).x ? '질병' : st(d,b).x ? '상해' : '상해·질병';
  let n = 0;
  if (!(st(d,'Ish').x && st(d,'Ijb').x)) out.push(slide('보장내용 ' + (++n), '입원 (' + wh('Ish','Ijb') + ')',
    `<div class="items">${it('Ish','상해 입원의료비',fm(A.ii),'급여, 비급여 합산 1년간 보장총액<br>자기부담금: 10만원 vs 30% 중 큰 금액')}${it('Ijb','질병 입원의료비',fm(A.ii),'급여, 비급여 합산 1년간 보장총액<br>자기부담금: 10만원 vs 30% 중 큰 금액')}</div>${buBox(d)}<p class="nt red" style="padding-left:0">(자기부담금이 상해, 질병 각각 연간 200만원 초과시 그 초과금은 보장)</p><p class="easy">입원하면 급여·비급여를 합쳐 1년에 ${fm(A.ii)}까지 보상해요. 10만원과 30% 중 큰 금액을 빼고 보상하고, 1년 동안 뺀 금액이 상해·질병 각각 200만원을 넘으면 넘은 금액은 보상돼요.</p><h3 style="margin-top:22px">보장내용 설명</h3><ul class="nt"><li>상해 혹은 질병으로 입원하여 치료를 받은경우, 국민건강보험법에서 정한 요양급여 또는 의료급여법에서 정한 의료급여 중 본인부담금과 비급여합계액(상급병실료차액제외)액에서 공제금액을 차감하고 보험가입금액 한도록 보상</li><li>상급병실료차액의 경우 차액중 50%를 공제한후의 금액을 보상</li><li>상급병실로 차액은 1일 평균금액 10만원 한도 (1일 평균금액은 입원기간동안 상급병실료 차액 전체를 총입원일수로 나누어 산출)</li><li>하나의 상해 및 질병당 보험가입금액을 한도로보상</li><li>자동차보험, 산재보험에서 보상받는 의료비 및 해외 소재의료기관에서 발생한 의료비등은 보상제외</li><li>국민건강보험 또는 의료급여법을 적용받지못한 경우 본인이 부담한금액에서 공제금액차감후 40% 해당액 지급</li></ul><div class="xbox">도수치료·체외충격파치료·증식치료로 인하여 발생한 비급여의료비, 비급여주사료, 자기공명영상진단(MRI/MRA)으로 인하여 발생한 비급여의료비 보상 제외</div>`));
  if (!(st(d,'Osh').x && st(d,'Ojb').x)) out.push(slide('보장내용 ' + (++n), '통원 / 외래 (' + wh('Osh','Ojb') + ')',
    `<div class="items">${it('Osh','상해 외래의료비',fm(A.io),'자기부담금: 2만원 vs 30% 중 큰 금액')}${it('Ojb','질병 외래의료비',fm(A.io),'자기부담금: 2만원 vs 30% 중 큰 금액')}</div>${buBox(d)}<p class="nt red" style="padding-left:0">(질병 상해 각각 1년 180회 한도)</p><p class="easy">외래(통원) 진료는 한 번에 ${fm(A.io)}까지, 2만원과 30% 중 큰 금액을 빼고 보상해요.</p><h3 style="margin-top:22px">보장내용 설명</h3><ul class="nt"><li>상해 혹은 질병으로 병원에 통원하여 외래 치료를 받은 경우, 국민건강보험법에서 정한 요양급여 또는 의료급여법에서 정한 의료급여 중 본인부담금과 비급여합계액에서 공제금액을 차감하고 보험가입금액 한도록 보상</li><li>자동차보험, 산재보험에서 보상받는 의료비 및 해외소재의료기관에서 발생한 의료비등은 제외</li><li>국민건강보험 또는 의료급여법을 적용받지 못한 경우 본인이 부담한금액에서 공제금액차감후 40% 해당액 지급</li></ul><div class="xbox">도수치료·체외충격파치료·증식치료로 인하여 발생한 비급여의료비, 비급여주사료, 자기공명영상진단(MRI/MRA)으로 인하여 발생한 비급여의료비, 처방조제의료비 보상 제외</div>`));
  const rn = esc(m.rn || '1년'), rr = esc(m.rr || '3년');
  out.push(slide('갱신 · 재가입 · 보험료 변동', `${rn}마다 갱신, ${rr}마다 재가입`,
    `<div class="one">${rn}마다 갱신하며 <b>보험료 변동</b>되고, <b>${rr}마다 재가입</b> / 재가입시 질병고지 없음</div><ul class="nt"><li>${rn}마다 갱신을 통해 보험료가 변동</li><li>${rr}마다 재계약을 통해 해당년에 판매되고있는 유병력자 실손으로 약관변동</li><li>최장 ${esc(m.age || '100세')}까지 보장</li><li>부담보 부위없이 입,통원 의료비 지급</li><li class="red">약제비 없음 / 비급여 MRI. 비급여 주사제. 비급여 도수치료 보장 없음</li></ul><p class="easy">보험료는 해마다 바뀔 수 있고, ${rr}마다 그때 파는 유병력자 실손 약관으로 바뀌어요. 재가입할 때는 질병을 다시 알리지 않아도 돼요.</p>` + WARN));
  return out.join('');
}

/* ---------- 가입 절차 장 ---------- */
function proc(d) {
  const li = (i, b, s, e) => `<li><b class="n">${i}</b><div><b>${b}</b><span>${s}</span>${e ? `<em>${e}</em>` : ''}</div></li>`;
  const doc = d.t === 'grp' ? '단체연계형 실손 가입을 위한 퇴직예정원 or 경력증명서도 함께 준비해 주세요.' : '';
  const one = li(1, '가입 정보 안내', '주소, 보험료 출금 계좌번호, 출금일을 설계사에게 알려 주세요.', doc);
  const hc = li(5, '해피콜', '모바일 또는 전화로 해피콜을 진행해요. 해피콜까지 마치면 보험 가입 끝!');
  let mid;
  if (d.sg === 'paper') mid = li(2, '종이 청약서 서명', '설계사와 만나 청약서에 직접 서명해 주세요.') +
    li(3, '회사 전산 처리', '설계사가 서명하신 청약서를 회사 전산에 등록해요.') +
    li(4, '보험료 출금 · 계약 확정', '전산 처리가 끝나면 보험료가 출금되고 계약이 확정돼요.');
  else mid = li(2, '전자서명 준비', d.sg === 'web' ? '설계사가 DB손해보험 홈페이지로 전자서명을 준비해 보내 드려요.' : '설계사가 고객님 스마트폰으로 전자서명을 보내 드려요.') +
    li(3, '전자서명', '받으신 안내에 따라 전자서명을 해 주세요.') +
    li(4, '보험료 출금 · 계약 확정', '전자서명이 끝나면 보험료가 출금되고 계약이 확정돼요.');
  return slide('보험 가입 절차', '보험가입 절차 안내', `<ol class="proc">${one}${mid}${hc}</ol><div class="one qa"><b>DB손해보험 ${esc(ag(d).nm)} ${esc(ag(d).tt)}</b><a href="tel:${ag(d).ph.replace(/[^\d+]/g, '')}">${esc(ag(d).ph)}</a></div><p class="savehint" style="margin:12px 0 0">※ 본 문서는 제안서이며, 보험금 지급 가능 여부와 지급액은 약관 및 실제 진료 내용에 따라 달라질 수 있습니다.</p>`);
}

function deck(d) {
  d = norm(d);
  return `<div class="wrap"><div class="deck" id="deck">${cover(d)}${isIll(d.t) ? secI(d) : sec5(d)}${proc(d)}</div><nav class="nav"><button id="prev" aria-label="이전 카드">이전</button><div><div class="dots" id="dots"></div><div class="cnt2" id="cnt"></div></div><button id="next" aria-label="다음 카드">다음</button></nav></div>`;
}
function initDeck(doc) {
  const $ = id => doc.getElementById(id), win = doc.defaultView;
  const d = $('deck'); if (!d) return;
  const sl = [...d.children], n = sl.length;
  $('dots').innerHTML = sl.map(() => '<i></i>').join('');
  let cur = 0;
  const upd = () => { cur = Math.round(d.scrollLeft / d.clientWidth) || 0; [...$('dots').children].forEach((e, i) => e.classList.toggle('on', i === cur)); $('cnt').textContent = (cur + 1) + ' / ' + n; $('prev').disabled = cur === 0; $('next').disabled = cur === n - 1; };
  const go = i => { i = Math.max(0, Math.min(n - 1, i)); d.scrollTo({left: i * d.clientWidth, behavior: win.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); };
  $('prev').onclick = () => go(cur - 1); $('next').onclick = () => go(cur + 1);
  d.addEventListener('scroll', () => win.requestAnimationFrame(upd));
  win.addEventListener('keydown', e => { if (e.target.closest && e.target.closest('input,textarea,select')) return; if (e.key === 'ArrowRight') go(cur + 1); if (e.key === 'ArrowLeft') go(cur - 1); });
  win.addEventListener('resize', upd); upd();
}

/* ---------- 카톡 문구 ---------- */
function kakao(d, link) {
  d = norm(d);
  const m = Object.assign({}, fixed(d.t), d.m || {}), L = [], a = ag(d), A = amo(d);
  const ill = isIll(d.t);
  L.push('[DB손해보험_실손의료비보험 가입 안내]', '', `안녕하세요! ${d.n} 고객님!`, '실손의료비보험 제안사항을 정리해 드립니다.', '');
  { const memo = [ilWhy(d), (d.w || '').trim()].filter(Boolean); if (memo.length) L.push(memo.join('\n'), ''); }
  L.push(`■ 상품명: ${d.pn || TYPES[d.t].prod}`, `■ 보험료: 월 ${won(d.p)}원`);
  L.push(`■ ${m.pay} / 갱신 주기 ${m.rn} / 만기 ${m.mt} / 납기 ${m.pt} / 재가입 주기 ${m.rr} / 최종보장연령 ${m.age || '100세'}`);
  L.push(`■ 담당자: DB손해보험 ${a.nm}  ${a.ph}`);
  if (d.t === 'grp') L.push('※ 단체연계형 실손을 가입하기 위해서는 퇴직예정원 또는 경력증명서를 제출해 주셔야 합니다.');
  const sp = spRows(d);
  if (sp.length) { L.push('', '■ 가입 조건 (심사 결과)'); sp.forEach(r => { const t = (LABELS[r.k] || {}).t; L.push('- ' + (t ? `[${t}] ` : '') + r.t.trim().replace(/\n+/g, ' ')); }); }
  const tag = k => { const o = st(d, k); return o.h ? ` [${o.h}]` : ''; };
  const grp = (g, title, lines) => {
    if (dropped(d, g)) return;
    const a = st(d, g+'sh'), b = st(d, g+'jb');
    L.push('', `【${title}】 ${who(d, g)}`);
    [[a, '상해', 'sh'], [b, '질병', 'jb']].forEach(([o, nm, k]) => { if (o.x) L.push(`- ${nm}: 가입불가`); else if (o.h) L.push(`- ${nm}${tag(g + k)}`); });
    lines.forEach(x => L.push('- ' + x));
  };
  if (!ill) {
    grp('G', '급여', [`입원 ${fm(A.gi)} / 자기부담금 20%, 연간 자기부담 총액 200만원`, `통원 ${fm(A.go)} / 자기부담금 1만(병·의원) ~ 2만(상급·종합병원) vs 보장대상 20%, vs 건강보험 본인부담률 중 큰 금액 / 보장횟수 무제한`]);
    grp('J', '비급여 중증', [`입원 ${fm(A.ji)} / 자기부담금 30% / 상급병실료차액: 비급여 병실료의 50% (단, 1일 평균금액 10만원 한도) / 연간 자기부담 총액 500만원`, `통원 ${fm(A.jo)} / 자기부담금 3만원 vs 30% 중 큰 금액 / 보장횟수 100회`, '중증비급여: 암, 뇌혈관, 심장질환, 희귀난치성질환 등 건강보험 산정특례 대상 질환 및 그 질환과 의학적 인과관계가 분명한 합병증 치료']);
    grp('B', '비급여 비중증', [`입원 ${fm(A.bi)} / 자기부담금 50% / 병/의원 1회 비급여 입원의료비 보장 한도 300만원, 종합병원이상 1회 비급여 입원의료비 보장 한도 1천만원`, `통원 ${fm(A.bo)} / 자기부담금 5만원 vs 50% 중 큰 금액 / 보장일수 100일`, '1일 다수 병원 방문 시: 보상 일수는 1일 차감 / 자기부담금은 병원별 각각 적용']);
    const t3 = st(d, 'T3');
    if (t3.x) L.push('', '【3대 비급여】 가입불가');
    else {
      L.push('', '【3대 비급여 · 중증】 상해·질병 / 입·통원' + tag('T3'),
        `- 근골격계 이학요법치료·체외충격파치료 ${fm(A.t1)} / 자기부담금 3만원 vs 30% 중 큰 금액 / 보장횟수 50회`,
        `- 주사료 ${fm(A.t2)} / 자기부담금 3만원 vs 30% 중 큰 금액 / 보장횟수 50회`,
        `- 자기공명영상진단 ${fm(A.t3)} / 자기부담금 3만원 vs 30% 중 큰 금액 / 보장횟수 무제한`,
        '', '【3대 비급여 · 비중증】 상해·질병 / 입·통원' + tag('T3'),
        `- 자기공명영상진단 ${fm(A.mri)} / 자기부담금 5만원 vs 50% 중 큰 금액 / 보장횟수 무제한`,
        '- 비중증 경우 근골격계 이학요법치료(도수치료·증식치료 등), 체외충격파치료, 비급여 주사제 보장 제외');
    }
  } else {
    const row = (k, nm, amt) => st(d, k).x ? `- ${nm}: 가입불가` : `- ${nm} ${amt}${tag(k)}`;
    L.push('', '【입원】 상해·질병', row('Ish','상해 입원의료비',fm(A.ii)), row('Ijb','질병 입원의료비',fm(A.ii)),
      '- 급여, 비급여 합산 1년간 보장총액 / 자기부담금: 10만원 vs 30% 중 큰 금액',
      '- 자기부담금이 상해, 질병 각각 연간 200만원 초과시 그 초과금은 보장',
      '- 보상제외: 도수치료·체외충격파치료·증식치료로 인하여 발생한 비급여의료비, 비급여주사료, 자기공명영상진단(MRI/MRA)으로 인하여 발생한 비급여의료비',
      '', '【통원 / 외래】 상해·질병', row('Osh','상해 외래의료비',fm(A.io)), row('Ojb','질병 외래의료비',fm(A.io)),
      '- 자기부담금: 2만원 vs 30% 중 큰 금액 / 질병 상해 각각 1년 180회 한도',
      '- 보상제외: 도수치료·체외충격파치료·증식치료로 인하여 발생한 비급여의료비, 비급여주사료, 자기공명영상진단(MRI/MRA)으로 인하여 발생한 비급여의료비, 처방조제의료비');
  }
  L.push('', '※ 본 문서는 제안서이며, 보험금 지급 가능 여부와 지급액은 약관 및 실제 진료 내용에 따라 달라질 수 있습니다.');
  return L.join('\n');
}

/* ---------- 링크 만들기 (정보를 주소 안에 담음) ---------- */
const ALPHA = '0123456789abcdefghijklmnopqrstuv';
function b32(bytes) { let s = '', v = 0, b = 0; for (const x of bytes) { v = (v << 8) | x; b += 8; while (b >= 5) { s += ALPHA[(v >>> (b - 5)) & 31]; b -= 5; } v &= (1 << b) - 1; } if (b) s += ALPHA[(v << (5 - b)) & 31]; return s; }
function unb32(s) { const out = []; let v = 0, b = 0; for (const c of s) { const i = ALPHA.indexOf(c); if (i < 0) throw new Error('bad'); v = (v << 5) | i; b += 5; if (b >= 8) { out.push((v >>> (b - 8)) & 255); b -= 8; } v &= (1 << b) - 1; } return new Uint8Array(out); }
function b64(bytes) { let s = ''; for (const x of bytes) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); const t = atob(s + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(t, c => c.charCodeAt(0)); }
async function pipe(bytes, Stream, fmt) { const r = new Blob([bytes]).stream().pipeThrough(new Stream(fmt)); return new Uint8Array(await new Response(r).arrayBuffer()); }
function compact(d) {
  const o = {v:1, n:d.n, t:d.t, p:String(d.p || '').replace(/[^\d]/g, ''), sg:d.sg};
  if (d.pn && d.pn !== TYPES[d.t].prod) o.pn = d.pn;
  if ((d.m || {}).gr) o.m = {gr: d.m.gr};
  const s = {}; units(d.t).forEach(([k]) => { if ((d.s || {})[k]) s[k] = d.s[k]; }); if (Object.keys(s).length) o.s = s;
  const sp = (d.sp || []).filter(r => (r.t || '').trim()).map(r => r.t.trim() === ILL_DEFAULT[0].t && !r.k ? 0 : [r.k || '', r.t.trim()]); if (sp.length) o.sp = sp;
  const r = {}, sv = Object.values(o.s || {}); if (sv.includes('x') && ((d.r || {}).na || '').trim()) r.na = d.r.na.trim(); if (sv.some(v => v !== 'x') && ((d.r || {}).hz || '').trim()) r.hz = d.r.hz.trim(); if (d.t === 'ill' && ((d.r || {}).il || '').trim()) r.il = d.r.il.trim(); if (Object.keys(r).length) o.r = r;
  if ((d.w || '').trim()) o.w = d.w.trim();
  const am = {}, A0 = amo({}), dk = amo(d); (isIll(d.t) ? AMK.ill : AMK.five).forEach(k => { if (dk[k] !== A0[k]) am[k] = dk[k]; }); if (Object.keys(am).length) o.am = am;
  const g = ag(d), gd = {}; Object.keys(AG).forEach(k => { if (g[k] !== AG[k]) gd[k] = g[k]; }); if (Object.keys(gd).length) o.ag = gd;
  return o;
}
async function encode(d) {
  const c = compact(d), raw = new TextEncoder().encode(JSON.stringify(c)), cu = !!c.am; /* 금액을 바꾼 링크는 w/v 로 시작 → 옛 고객 페이지는 열지 못하고 오류를 보여 줌 (틀린 금액이 조용히 나가는 걸 막음) */
  if (typeof CompressionStream === 'function') { try { return (cu ? 'w' : 'y') + b64(await pipe(raw, CompressionStream, 'deflate-raw')); } catch (e) {} }
  return (cu ? 'v' : 'u') + b32(raw);
}
async function decode(h) {
  h = (h || '').replace(/^#/, '');
  if (!/^([zuv][0-9a-v]+|[yw][A-Za-z0-9_-]+)$/.test(h)) return null;
  let bytes = 'yw'.includes(h[0]) ? unb64(h.slice(1)) : unb32(h.slice(1));
  if (h[0] !== 'u' && h[0] !== 'v') bytes = await pipe(bytes, DecompressionStream, 'deflate-raw');
  return norm(JSON.parse(new TextDecoder().decode(bytes)));
}
function norm(d) {
  d = Object.assign({}, d);
  d.tOk = !!TYPES[d.t];
  if (!TYPES[d.t]) d.t = 'gen';
  d.m = Object.assign({}, fixed(d.t), {gr: ((d.m || {}).gr || '').trim() || '1급'});
  if (Array.isArray(d.sp)) d.sp = d.sp.map(r => r === 0 ? Object.assign({}, ILL_DEFAULT[0]) : Array.isArray(r) ? {k: r[0], t: r[1]} : r);
  { const am = {}, x = d.am || {}; [['gi','go'],['ji','jo']].forEach(([a, b]) => { const i = Math.round(Number(x[a])), o = Math.round(Number(x[b])); if (LIM[i] === o && !isIll(d.t)) { am[a] = i; am[b] = o; } }); d.am = am; }
  d.ag = ag(d);
  d.sg = SIGNS[d.sg] ? d.sg : TYPES[d.t].sign;
  return d;
}

return {TYPES, FIXED, fixed, isIll, AM, AMK, LIM, amo, fm, nw, AG, SIGNS, UNITS5, UNITSI, units, LABELS, PICK, ILL_DEFAULT, deck, initDeck, kakao, encode, decode, esc};
})();
