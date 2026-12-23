// 운반박사 공통 스크립트. 재고 표시와 문의 폼을 맡는다.

// 품목별 재고. 재고 일정표의 오늘 수량을 받아 표와 합계를 다시 그린다. 받지 못하면 페이지에 적어 둔 값이 그대로 보인다.
(function () {
  if (!window.fetch) return;
  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function num(n) { return n.toLocaleString('ko-KR'); }
  function qty(label, n, unit) {
    var p = el('p', n > 0 ? num(n) : '없음', n > 0 ? '' : 'no');
    p.setAttribute('data-l', label);
    if (n > 0) p.appendChild(el('em', unit));
    return p;
  }
  function draw(key, g, date) {
    var total = document.getElementById(key + 'Total'), list = document.getElementById(key + 'List');
    if (!g || !g.items) return;
    if (total) total.textContent = g.total > 0 ? num(g.total) + (g.unit || '대') : '문의';
    var spec = document.getElementById(key + 'Spec');
    if (spec) {
      // 메인 표의 종류 칸. 재고가 많은 종류 두세 개만 적고 나머지는 '외'로 줄인다.
      var top = g.items.filter(function (x) { return x.show + x.used > 0 && (x.unit || '대') === (g.unit || '대'); })
        .sort(function (a, b) { return (b.show + b.used) - (a.show + a.used); });
      var names = [], len = 0;
      for (var i = 0; i < top.length && names.length < 3; i++) {
        var t = top[i].title;
        if (names.length >= 2 && len + t.length + 2 > 30) break;
        len += t.length + (names.length ? 2 : 0);
        names.push(t);
      }
      if (names.length) spec.textContent = names.join(', ') + (top.length > names.length ? ' 외' : '');
    }
    if (!list) return;
    var has = g.items.filter(function (x) { return x.show + x.used > 0; });
    var none = g.items.filter(function (x) { return x.show + x.used === 0; }).map(function (x) { return x.title; });
    list.textContent = '';
    has.forEach(function (x) {
      var li = el('li'), box = el('div'), unit = x.unit || '대';
      box.appendChild(el('b', x.title));
      box.appendChild(el('span', x.spec));
      li.appendChild(box);
      li.appendChild(qty('전시품', x.show, unit));
      li.appendChild(qty('중고', x.used, unit));
      list.appendChild(li);
    });
    list.hidden = !has.length;
    document.getElementById(key + 'Date').textContent = date.replace(/-/g, '.') + ' 재고 기준';
    var note = has.length ? '오늘 바로 나갈 수 있는 수량입니다.' : '오늘 바로 나갈 수 있는 재고가 없습니다. 입고 일정을 문의해 주세요.';
    if (has.length && none.length) {
      var last = none[none.length - 1], code = last.charCodeAt(last.length - 1);
      var josa = code >= 0xAC00 && code <= 0xD7A3 && (code - 0xAC00) % 28 === 0 ? '는' : '은';
      note += ' ' + none.join(', ') + josa + ' 지금 재고가 없어 입고 일정을 문의해 주세요.';
    }
    document.getElementById(key + 'Note').textContent = note;
  }
  fetch('/api/stock').then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(function (d) {
    if (!d || !d.groups || !d.date) return;
    ['roll', 'dock', 'mesh', 'stack', 'jack', 'pallet'].forEach(function (key) { draw(key, d.groups[key], d.date); });
  }).catch(function () {});
})();

// 문의 폼. 품목 페이지나 품목 줄에서 넘어오면 그 품목을 미리 골라 둔다.
(function () {
  var form = document.getElementById('askForm');
  if (!form) return;
  var ITEMS = { roll: '롤테이너', dock: '이동식 도크', mesh: '메쉬파레트', stack: '스태커', jack: '핸드자키', pallet: '파렛트' };
  function pick(code) { if (ITEMS[code]) form.item.value = ITEMS[code]; }
  var from = /[?&]item=([a-z]+)/.exec(location.search);
  if (from) pick(from[1]);
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-item]') : null;
    if (a) pick(a.getAttribute('data-item'));
  });

  // 전송 (Web3Forms). 아래 키로 접수 메일이 옵니다. 이 키는 공개돼도 되는 값입니다.
  var FORM_KEY = '97c27848-d67a-4b46-a39c-d87abb3d46cc';
  var CALL_US = ' 010-5087-2829로 전화 주세요.';
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form, msg = document.getElementById('formMsg'), btn = f.querySelector('button[type=submit]');
    if (!f.name.value.trim() || !f.tel.value.trim()) { msg.textContent = '이름과 연락처를 적어주세요.'; return; }
    if (!f.agree.checked) { msg.textContent = '개인정보 수집에 동의해 주세요.'; return; }
    if (!FORM_KEY) { msg.textContent = '문의 폼이 아직 연결되지 않았습니다.' + CALL_US; return; }
    var kind = f.kind.value, who = f.name.value.trim();
    var data = {
      access_key: FORM_KEY,
      subject: '[운반박사 ' + kind + ' 문의] ' + who + ' / ' + f.item.value,
      from_name: '운반박사 홈페이지',
      botcheck: f.botcheck.checked,
      '문의 종류': kind,
      '이름 또는 상호': who,
      '연락처': f.tel.value.trim(),
      '품목': f.item.value,
      '수량': f.qty.value.trim(),
      '내용': f.msg.value.trim()
    };
    btn.disabled = true; btn.textContent = '보내는 중';
    msg.textContent = '';
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(data)
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.success) { f.reset(); msg.textContent = '접수됐습니다. 확인하고 연락드리겠습니다.'; }
      else { msg.textContent = '전송하지 못했습니다.' + CALL_US; }
    }).catch(function () {
      msg.textContent = '전송하지 못했습니다.' + CALL_US;
    }).then(function () { btn.disabled = false; btn.textContent = '견적 문의 보내기'; });
  });
})();
