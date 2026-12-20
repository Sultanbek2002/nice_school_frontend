// Starts a game of the Games section as a page of the site.
// The game (engine) is unchanged; this file gives it:
//   __NICE.content  — sections, topics, tasks from the site
//   __NICE.store    — saved values: the student's account, or this browser for a guest
//   __NICE.open(i)  — tasks the teacher opened for the student
//   the student button in the game's header, and sign-in in the game's style.
(function () {
  'use strict';
  var B = window.__NICE_BOOT; // {id, title, lang, content}
  var API = '/go-backend/api';
  var SKEY = 'nice_player';

  var TEXT = {
    ru: {
      signIn: 'Войти', signUp: 'Регистрация', signOut: 'Выйти', guest: 'Без входа: прогресс только на этом компьютере',
      lastName: 'Фамилия', firstName: 'Имя', className: 'Класс (необязательно)', login: 'Логин', password: 'Пароль', password2: 'Повторите пароль',
      loginHint: 'латинские буквы и цифры, 3–32 символа', passHint: 'не короче 6 символов', differ: 'Пароли не совпадают',
      go: 'Войти →', create: 'Создать аккаунт →', cancel: 'Отмена', wait: 'Подождите…', forgot: 'Забыли пароль? Попросите учителя — он задаст новый.',
      title: 'Аккаунт ученика', sub: 'Войдите — и пройденные задания сохранятся. Продолжайте с любого компьютера.',
      saving: 'Сохраняем…', saved: 'Сохранено', notSaved: 'Не сохранено — нет связи', allGames: '← Все игры',
      changePass: 'Сменить пароль', oldPass: 'Текущий пароль', newPass: 'Новый пароль', passChanged: 'Пароль изменён',
      showPass: 'Показать пароль', hidePass: 'Скрыть пароль', save: 'Сохранить', err: 'Ошибка', class_: 'класс', errs: {}
    },
    ky: {
      signIn: 'Кирүү', signUp: 'Катталуу', signOut: 'Чыгуу', guest: 'Кирбей ойноп жатасың: прогресс ушул компьютерде гана',
      lastName: 'Фамилия', firstName: 'Аты', className: 'Класс (милдеттүү эмес)', login: 'Логин', password: 'Сырсөз', password2: 'Сырсөздү кайтала',
      loginHint: 'латын тамгалары жана сандар, 3–32 белги', passHint: 'кеминде 6 белги', differ: 'Сырсөздөр дал келбейт',
      go: 'Кирүү →', create: 'Аккаунт түзүү →', cancel: 'Жокко чыгаруу', wait: 'Күтө тур…', forgot: 'Сырсөздү унуттуңбу? Мугалимден сура — ал жаңысын берет.',
      title: 'Окуучунун аккаунту', sub: 'Кир — аткарылган тапшырмалар сакталат. Каалаган компьютерден уланта бересиң.',
      saving: 'Сакталууда…', saved: 'Сакталды', notSaved: 'Сакталган жок — байланыш жок', allGames: '← Бардык оюндар',
      changePass: 'Сырсөздү алмаштыруу', oldPass: 'Азыркы сырсөз', newPass: 'Жаңы сырсөз', passChanged: 'Сырсөз алмашты',
      showPass: 'Сырсөздү көрсөтүү', hidePass: 'Сырсөздү жашыруу', save: 'Сактоо', err: 'Ката', class_: 'класс',
      errs: {
        'Неверный логин или пароль': 'Логин же сырсөз туура эмес',
        'Такой логин уже занят — придумайте другой': 'Бул логин бош эмес — башкасын ойлоп тап',
        'Укажите фамилию': 'Фамилияңды жаз', 'Укажите имя': 'Атыңды жаз',
        'Пароль должен быть не короче 6 символов': 'Сырсөз кеминде 6 белгиден турушу керек',
        'Логин: 3–32 символа — латинские буквы, цифры, точка, _ или -': 'Логин: 3–32 белги — латын тамгалары, сандар, чекит, _ же -',
        'Старый пароль неверный': 'Азыркы сырсөз туура эмес',
        'Аккаунт отключён. Обратитесь к учителю': 'Аккаунт өчүрүлгөн. Мугалимге кайрыл',
        'Слишком много неверных попыток. Подождите': 'Өтө көп туура эмес аракет. Бир аз күт',
        'Слишком много попыток. Попробуйте чуть позже': 'Өтө көп аракет. Бир аздан кийин кайра аракет кыл'
      }
    }
  };
  var T = TEXT[B.lang] || TEXT.ru;
  var C = B.content;
  var taskIds = C.tasks.map(function (t) { return t.id; });
  var topicIds = C.topics.map(function (t) { return t.id; });

  // ---------- session ----------
  function session() { try { var s = JSON.parse(localStorage.getItem(SKEY) || 'null'); return s && s.token && s.player ? s : null; } catch (e) { return null; } }
  function setSession(s) { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); }
  function api(method, path, body, keepalive) {
    var s = session(), h = { 'Content-Type': 'application/json' };
    if (s) h.Authorization = 'Bearer ' + s.token;
    return fetch(API + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined, keepalive: !!keepalive })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { var m = d.error || (T.err + ' ' + r.status); var e = new Error((T.errs && T.errs[m]) || m); e.status = r.status; e.retry = d.retry_after; throw e; } return d; }); });
  }

  // ---------- saved values: index <-> id, so editing the game keeps progress ----------
  function enc(k, v) {
    if (k === 'solved' || k === 'help') return v.map(function (i) { return taskIds[i]; }).filter(Boolean);
    if (k === 'seen') return v.map(function (i) { return topicIds[i]; }).filter(Boolean);
    return v;
  }
  function dec(k, v) {
    var ids = k === 'seen' ? topicIds : taskIds;
    if ((k === 'solved' || k === 'help' || k === 'seen') && Array.isArray(v)) return v.map(function (id) { return ids.indexOf(id); }).filter(function (i) { return i >= 0; });
    return v;
  }
  // per-task values: the code (c12 / code_12) and the answers for input() (ins_12)
  function keyOf(k) {
    var m = /^(?:c|code_)(\d+)$/.exec(k);
    if (m) { var id = taskIds[+m[1]]; return id ? 'c:' + id : null; }
    m = /^ins_(\d+)$/.exec(k);
    if (m) { var id2 = taskIds[+m[1]]; return id2 ? 'i:' + id2 : null; }
    return k;
  }

  var GUEST = 'nice_play:' + B.id + ':';
  function guestKeys() { var out = []; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(GUEST) === 0) out.push(k); } return out; }
  function guestData() { var d = {}; guestKeys().forEach(function (k) { d[k.slice(GUEST.length)] = localStorage.getItem(k); }); return d; }

  var mem = null; // signed-in student: the account's values (key -> JSON text)
  var unlocked = {};
  var timer = 0, dirty = false;

  var backend = {
    get: function (k) { if (mem) return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; return localStorage.getItem(GUEST + k); },
    set: function (k, v) { if (mem) { mem[k] = v; schedule(); } else { try { localStorage.setItem(GUEST + k, v); } catch (e) {} } },
    clear: function () { if (mem) { mem = {}; schedule(); } else guestKeys().forEach(function (k) { localStorage.removeItem(k); }); }
  };
  var store = {
    get: function (k, d) { var key = keyOf(k); if (!key) return d; var v = backend.get(key); if (v === null || v === undefined) return d; try { return dec(k, JSON.parse(v)); } catch (e) { return d; } },
    set: function (k, v) { var key = keyOf(k); if (!key) return; try { backend.set(key, JSON.stringify(enc(k, v))); } catch (e) {} },
    clear: function () { backend.clear(); }
  };

  function schedule() { dirty = true; status('wait'); clearTimeout(timer); timer = setTimeout(flush, 1200); }
  function flush(keepalive) {
    clearTimeout(timer);
    if (!mem || !dirty) return;
    dirty = false;
    var body = { data: mem };
    var big = JSON.stringify(body).length > 60000;
    api('PUT', '/play/courses/' + B.id + '/save', body, keepalive && !big)
      .then(function () { status('ok'); })
      .catch(function (e) { dirty = true; status('err'); if (e.status === 401) signedOut(); });
  }
  addEventListener('pagehide', function () { if (dirty) flush(true); });
  addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && dirty) flush(true); });

  window.__NICE = {
    content: C,
    store: store,
    open: function (i) { return !!unlocked[taskIds[i]]; },
    check: function (src, consts) {
      try { var names = Object.keys(consts); var make = Function.apply(null, names.concat(['return (' + src + ')'])); return make.apply(null, names.map(function (n) { return consts[n]; })); }
      catch (e) { return function () { return false; }; }
    }
  };

  // ---------- the student button and windows, in the game's style ----------
  var css = document.createElement('style');
  css.textContent =
    '#niceUser{min-height:38px;padding:6px 12px;font-size:14px;max-width:240px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;position:relative}' +
    '#niceUser .nd{width:8px;height:8px;border-radius:50%;background:var(--ok);flex:none}#niceUser .nd.wait{background:var(--yel,#f5ad3c)}#niceUser .nd.err{background:var(--bad)}' +
    '#niceMenu{position:fixed;top:64px;right:12px;z-index:70;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px;min-width:250px;box-shadow:0 12px 40px #000a;display:grid;gap:8px}' +
    '#niceMenu b{font-size:16px}#niceMenu small{color:var(--mute);font-weight:700}#niceMenu button,#niceMenu a{justify-content:flex-start;min-height:38px;font-size:14px;text-decoration:none;color:var(--ink);display:flex;align-items:center;gap:6px;padding:7px 12px;border-radius:12px;background:var(--bg);border:1px solid var(--line);font-weight:800}' +
    '#niceAuth{position:fixed;inset:0;z-index:80;background:#1b1f2ecc;display:grid;place-items:center;padding:16px;animation:fade .25s}' +
    '#niceAuth .nbox{background:var(--card);border:1px solid var(--line);border-radius:24px;width:100%;max-width:440px;max-height:calc(100dvh - 32px);overflow:auto;padding:22px 24px;display:grid;gap:12px;box-shadow:0 20px 60px #0007}' +
    '#niceAuth h2{margin:0;font-size:24px;font-weight:900}#niceAuth .k{font-size:13px;font-weight:900;color:var(--cy,var(--blue));text-transform:uppercase;letter-spacing:.05em}' +
    '#niceAuth p{margin:0;color:var(--mute);font-weight:700;font-size:14.5px}' +
    '#niceAuth .tabs{display:flex;gap:6px}#niceAuth .tabs button{flex:1;justify-content:center;min-height:40px}#niceAuth .tabs button.on{background:var(--red,var(--blue));color:#fff;border-color:transparent}' +
    '#niceAuth label{display:grid;gap:4px;font-weight:800;font-size:14px}#niceAuth label small{color:var(--mute);font-weight:600}' +
    '#niceAuth input{min-height:44px;border:2px solid var(--line);border-radius:12px;padding:6px 12px;background:var(--bg);color:var(--ink)}#niceAuth input:focus{border-color:var(--cy,var(--blue));outline:none}' +
    '#niceAuth .row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}#niceAuth .msg{color:var(--bad);font-weight:800}#niceAuth .msg.ok{color:var(--ok)}' +
    '#niceAuth .acts{display:flex;gap:8px;flex-wrap:wrap}#niceAuth .acts .red{flex:1;justify-content:center;font-size:16px}' +
    // the same on every game: an active / main button in the game's accent colour, the rest quiet
    '#niceAuth button{display:inline-flex;align-items:center;gap:6px;border-radius:12px;font-weight:800;cursor:pointer}' +
    '#niceAuth button.red,#niceAuth .tabs button.on{background:var(--red,var(--blue));color:#fff;border:1px solid transparent}' +
    '#niceAuth button:not(.red):not(.on){background:var(--bg);color:var(--ink);border:1px solid var(--line)}' +
    '#niceAuth .nicePw{position:relative;display:block}#niceAuth .nicePw input{width:100%;box-sizing:border-box;padding-right:46px}' +
    '#niceAuth .nicePw button.niceEye:not(.red):not(.on){position:absolute;inset:0 0 0 auto;width:44px;min-height:0;padding:0;justify-content:center;background:none;border:0;box-shadow:none;color:var(--mute)}#niceAuth .niceEye:not(.niceShown) .niceOff{display:none}' +
    '@media(max-width:620px){#niceUser .nt{display:none}#niceUser{padding:6px 10px}}';
  document.head.appendChild(css);

  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var btn = document.getElementById('niceUser');
  var state = 'ok';
  function status(s) { state = s; paintButton(); }
  function paintButton() {
    var s = session();
    btn.hidden = false;
    if (!s) { btn.innerHTML = '👤 <span class="nt">' + esc(T.signIn) + '</span>'; btn.title = T.guest; return; }
    var p = s.player, name = p.last_name + ' ' + (p.first_name || '').charAt(0) + '.';
    btn.innerHTML = '<span class="nd ' + (state === 'ok' ? '' : state) + '"></span>👤 <span class="nt">' + esc(name) + '</span>';
    btn.title = state === 'wait' ? T.saving : state === 'err' ? T.notSaved : T.saved;
  }
  btn.onclick = function (e) {
    e.stopPropagation();
    if (!session()) return openAuth('login');
    toggleMenu();
  };

  function closeMenu() { var m = document.getElementById('niceMenu'); if (m) m.remove(); }
  function toggleMenu() {
    if (document.getElementById('niceMenu')) return closeMenu();
    var p = session().player;
    var m = el('div', { id: 'niceMenu', role: 'menu' },
      '<b>' + esc(p.last_name + ' ' + p.first_name) + '</b><small>' + esc(p.login) + (p.class_name ? ' · ' + esc(p.class_name) + ' ' + T.class_ : '') + '</small>' +
      '<small>' + esc(state === 'wait' ? T.saving : state === 'err' ? T.notSaved : '✓ ' + T.saved) + '</small>' +
      '<button id="nmPass">🔑 ' + esc(T.changePass) + '</button>' +
      '<a href="/' + (B.lang === 'ky' ? 'ru' : B.lang) + '/games">' + esc(T.allGames) + '</a>' +
      '<button id="nmOut">🚪 ' + esc(T.signOut) + '</button>');
    document.body.appendChild(m);
    m.onclick = function (e) { e.stopPropagation(); };
    document.getElementById('nmOut').onclick = function () { if (dirty) flush(true); setSession(null); location.reload(); };
    document.getElementById('nmPass').onclick = function () { closeMenu(); openPassword(); };
  }
  document.addEventListener('click', closeMenu);

  function modal(inner) {
    closeModal();
    var o = el('div', { id: 'niceAuth', role: 'dialog', 'aria-modal': 'true' }, '<form class="nbox" novalidate>' + inner + '</form>');
    document.body.appendChild(o);
    o.onclick = function (e) { if (e.target === o) closeModal(); };
    document.addEventListener('keydown', escClose);
    var first = o.querySelector('input'); if (first) first.focus();
    eyes(o);
    return o.querySelector('form');
  }
  function escClose(e) { if (e.key === 'Escape') closeModal(); }
  function closeModal() { var o = document.getElementById('niceAuth'); if (o) o.remove(); document.removeEventListener('keydown', escClose); }

  // the eye in a password field: shows what was typed
  var EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="niceOff" d="M4 20 20 4"/></svg>';
  function eyes(f) {
    f.querySelectorAll('.niceEye').forEach(function (b) {
      b.onclick = function () {
        var i = b.parentNode.querySelector('input'), show = i.type === 'password';
        i.type = show ? 'text' : 'password';
        b.classList.toggle('niceShown', show);
        b.title = show ? T.hidePass : T.showPass;
        b.setAttribute('aria-label', b.title);
      };
    });
  }
  function field(name, label, type, hint, auto) {
    var input = '<input name="' + name + '" type="' + (type || 'text') + '" autocomplete="' + (auto || 'off') + '" spellcheck="false">';
    if (type === 'password') input = '<span class="nicePw">' + input + '<button type="button" class="niceEye" title="' + esc(T.showPass) + '" aria-label="' + esc(T.showPass) + '">' + EYE + '</button></span>';
    return '<label>' + esc(label) + (hint ? ' <small>' + esc(hint) + '</small>' : '') + input + '</label>';
  }

  function openAuth(mode) {
    var reg = mode === 'register';
    var f = modal(
      '<span class="k">nice.kg</span><h2>' + esc(T.title) + '</h2><p>' + esc(T.sub) + '</p>' +
      '<div class="tabs"><button type="button" data-m="login" class="' + (reg ? '' : 'on') + '">' + esc(T.signIn) + '</button><button type="button" data-m="register" class="' + (reg ? 'on' : '') + '">' + esc(T.signUp) + '</button></div>' +
      (reg ? '<div class="row2">' + field('last_name', T.lastName) + field('first_name', T.firstName) + '</div>' + field('class_name', T.className) : '') +
      field('login', T.login, 'text', reg ? T.loginHint : '', 'username') +
      field('password', T.password, 'password', reg ? T.passHint : '', reg ? 'new-password' : 'current-password') +
      (reg ? field('password2', T.password2, 'password', '', 'new-password') : '') +
      '<span class="msg" role="alert"></span>' +
      '<div class="acts"><button type="submit" class="red">' + esc(reg ? T.create : T.go) + '</button><button type="button" data-x>' + esc(T.cancel) + '</button></div>' +
      (reg ? '' : '<p>' + esc(T.forgot) + '</p>'));
    f.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { openAuth(b.dataset.m); }; });
    f.querySelector('[data-x]').onclick = closeModal;
    f.onsubmit = function (e) {
      e.preventDefault();
      var v = {}; f.querySelectorAll('input').forEach(function (i) { v[i.name] = i.value.trim(); });
      v.password = f.querySelector('[name=password]').value;
      var msg = f.querySelector('.msg'), go = f.querySelector('[type=submit]');
      if (reg && v.password !== f.querySelector('[name=password2]').value) { msg.textContent = T.differ; return; }
      delete v.password2;
      go.disabled = true; go.textContent = T.wait; msg.textContent = '';
      api('POST', reg ? '/play/register' : '/play/login', v)
        .then(function (r) { setSession({ token: r.token, player: r.player }); return adoptGuest(); })
        .then(function () { location.reload(); })
        .catch(function (err) { go.disabled = false; go.textContent = reg ? T.create : T.go; msg.textContent = err.message; });
    };
  }

  function openPassword() {
    var f = modal('<h2>' + esc(T.changePass) + '</h2>' + field('old', T.oldPass, 'password', '', 'current-password') + field('next', T.newPass, 'password', T.passHint, 'new-password') +
      '<span class="msg" role="alert"></span><div class="acts"><button type="submit" class="red">' + esc(T.save) + '</button><button type="button" data-x>' + esc(T.cancel) + '</button></div>');
    f.querySelector('[data-x]').onclick = closeModal;
    f.onsubmit = function (e) {
      e.preventDefault();
      var msg = f.querySelector('.msg');
      api('PUT', '/play/me/password', { old_password: f.old.value, new_password: f.next.value })
        .then(function (r) { setSession({ token: r.token, player: r.player }); msg.className = 'msg ok'; msg.textContent = '✓ ' + T.passChanged; setTimeout(closeModal, 1200); })
        .catch(function (err) { msg.className = 'msg'; msg.textContent = err.message; });
    };
  }

  // A guest who signs in for the first time keeps what they played here.
  function adoptGuest() {
    var d = guestData();
    if (!Object.keys(d).length) return Promise.resolve();
    return api('GET', '/play/courses/' + B.id + '/save').then(function (s) {
      var p = s.exists ? Promise.resolve() : api('PUT', '/play/courses/' + B.id + '/save', { data: d });
      return p.then(function () { guestKeys().forEach(function (k) { localStorage.removeItem(k); }); });
    }).catch(function () {});
  }

  function signedOut() { setSession(null); mem = null; paintButton(); }

  // ---------- start ----------
  function startEngine() {
    paintButton();
    var s = document.createElement('script');
    s.textContent = document.getElementById('nice-engine').textContent;
    document.body.appendChild(s);
  }
  if (session()) {
    api('GET', '/play/courses/' + B.id + '/save')
      .then(function (r) { mem = r.data || {}; (r.unlocked || []).forEach(function (id) { unlocked[id] = true; }); })
      .catch(function (e) { if (e.status === 401 || e.status === 403) setSession(null); })
      .then(startEngine);
  } else startEngine();
})();
