/* Build Trạm — tab "Nguồn jinsb": đóng gói tweak (package.json + tweak.js) thành một "source" cho tab Sources
   của app jinsb (repo.json + packages/<id>-<version>.json, có sha256), đăng lên GitHub Pages, ra link dán thẳng
   vào jinsb. Không tự viết hay sửa tweak.js — chỉ đóng gói đúng những gì bạn đưa vào. */
(function () {
  var KEY = 'buildtram:settings:v1', JKEY = 'buildtram:jsrc:v1';
  var enc = new TextEncoder(), dec = new TextDecoder('utf-8');

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function wait(ms) { return new Promise(function (z) { setTimeout(z, ms); }); }
  function settings() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  function mine() { try { return JSON.parse(localStorage.getItem(JKEY) || '{}'); } catch (e) { return {}; } }
  function saveMine(o) { try { localStorage.setItem(JKEY, JSON.stringify(o)); } catch (e) {} }
  function hex(buf) { var u = new Uint8Array(buf), s = ''; for (var i = 0; i < u.length; i++) s += (u[i] < 16 ? '0' : '') + u[i].toString(16); return s; }
  async function sha256(str) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(str))); }
  function apiOf() { var s = settings(); if (!s.token) throw Error('Chưa có token — kết nối GitHub ở tab Kết nối trước'); return window.__zapi(s.token); }
  function commit() { return window.__zrepo.commit.apply(null, arguments); }
  function row(inner) { return '<div style="padding:12px;margin-top:10px;border:1px solid rgba(255,255,255,.12);border-radius:14px;background:rgba(0,0,0,.25)">' + inner + '</div>'; }
  var IN = 'class="field mono w-full" style="font-size:16px" autocapitalize="off" autocorrect="off" spellcheck="false"';

  // Tìm mọi cặp package.json + tweak.js nằm CÙNG thư mục, ở bất kỳ độ sâu nào trong zip (khớp cấu trúc
  // source/tweaks/<Tên>/ của jinsb, dù zip có thư mục gốc lồng thêm hay nhiều tweak cùng lúc).
  function findTweaks(list) {
    var byDir = {};
    list.forEach(function (f) {
      var m = /^(.*\/)?package\.json$/i.exec(f.path);
      if (m) { var d = m[1] || ''; (byDir[d] = byDir[d] || {}).pkg = f; }
    });
    list.forEach(function (f) {
      var m = /^(.*\/)?tweak\.js$/i.exec(f.path);
      if (m) { var d = m[1] || ''; (byDir[d] = byDir[d] || {}).js = f; }
    });
    var out = [];
    Object.keys(byDir).sort().forEach(function (d) {
      var g = byDir[d];
      if (g.pkg && g.js) out.push({ dir: d || '(gốc)', pkgText: dec.decode(g.pkg.data), jsText: dec.decode(g.js.data) });
    });
    return out;
  }

  // package.json + code tweak.js -> { entry (cho repo.json), fileName, content (JSON của file gói, đã kèm script) }
  async function buildPackage(pkgText, jsText) {
    var meta;
    try { meta = JSON.parse(pkgText); } catch (e) { throw Error('package.json không phải JSON hợp lệ: ' + e.message); }
    if (!meta.id || !/^[A-Za-z0-9.-]+$/.test(meta.id)) throw Error('"id" thiếu hoặc sai định dạng (chỉ chữ/số/chấm/gạch ngang)');
    if (!meta.version) throw Error('Thiếu "version"');
    if (meta.app && !/^[A-Za-z0-9.-]+$/.test(meta.app)) throw Error('"app" (bundle id) sai định dạng — jinsb sẽ từ chối build nếu để nguyên placeholder kiểu <...>');
    var fileName = meta.id + '-' + meta.version + '.json';
    var full = { id: meta.id, name: meta.name || meta.id, version: meta.version, author: meta.author, description: meta.description,
      section: meta.section || 'Apps', app: meta.app, only: meta.only, prefs: meta.prefs, script: jsText };
    Object.keys(full).forEach(function (k) { if (full[k] === undefined) delete full[k]; });
    var content = JSON.stringify(full, null, 1);
    var sha = await sha256(content);
    var entry = { id: meta.id, name: full.name, version: meta.version, author: meta.author, description: meta.description,
      section: full.section, app: meta.app, only: meta.only, file: 'packages/' + fileName, sha256: sha };
    Object.keys(entry).forEach(function (k) { if (entry[k] === undefined) delete entry[k]; });
    return { entry: entry, fileName: fileName, content: content };
  }

  var S = { name: mine().name || '', recent: mine().recent || [], repo: '', branch: 'main', base: '',
    repoObj: { name: '', description: '', packages: [] }, busy: false, msg: '', checks: [], loaded: false,
    pkgJson: '', pkgScript: '' };
  var root = null;
  function say(m) { S.msg = m; var p = root && root.querySelector('[data-msg]'); if (p) p.textContent = m; }
  function q(sel) { return root.querySelector(sel); }

  function draw() {
    if (!root) return;
    var h = '<h2 class="fs-subheading font-title text-text-white">Nguồn jinsb</h2>' +
      '<p class="fs-small text-text-dark" style="margin:4px 0 12px">Đóng gói tweak (package.json + tweak.js) thành một "source" để dán vào tab Sources của jinsb — giống repo.json bạn đã thấy.</p>';
    if (!S.loaded) {
      h += '<label class="label">Tên source (thành địa chỉ)</label><input data-name ' + IN + ' placeholder="vd: my-tweaks" value="' + esc(S.name) + '">' +
        '<button type="button" data-open class="btn btn-primary w-full" style="margin-top:12px;justify-content:center"' + (S.busy ? ' disabled' : '') + '>Tạo / mở nguồn</button>';
      if (S.recent.length) {
        h += '<div class="fs-small text-text-dark" style="margin-top:14px">Nguồn đã tạo (' + S.recent.length + ')</div>' +
          S.recent.map(function (n) {
            return row('<div style="display:flex;align-items:center;gap:8px"><div class="fs-small mono" style="flex:1;word-break:break-all">' + esc(n) + '</div>' +
              '<button type="button" data-rec="' + esc(n) + '" class="btn btn-primary"' + (S.busy ? ' disabled' : '') + '>Mở</button></div>');
          }).join('');
      }
    } else {
      h += row('<div class="fs-small text-text-dark">Link — dán vào tab Sources của jinsb</div>' +
        '<div class="mono" style="word-break:break-all;color:#c6ff3d;margin:4px 0 10px">' + esc(S.base) + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" data-copy class="btn btn-ghost">Sao chép</button>' +
        '<a class="btn btn-primary" href="' + esc(S.base + 'repo.json') + '" target="_blank" rel="noopener">Xem repo.json</a>' +
        '<button type="button" data-check class="btn btn-ghost">Kiểm tra link</button>' +
        '<button type="button" data-switch class="btn btn-ghost">Đổi nguồn khác</button></div>' +
        '<div data-checks style="margin-top:10px">' + checksHtml() + '</div>');

      h += row('<label class="label">Tên nguồn</label><input data-rname ' + IN + ' value="' + esc(S.repoObj.name || '') + '">' +
        '<label class="label" style="margin-top:8px">Mô tả</label><input data-rdesc ' + IN + ' value="' + esc(S.repoObj.description || '') + '">' +
        '<button type="button" data-savemeta class="btn btn-ghost" style="margin-top:10px"' + (S.busy ? ' disabled' : '') + '>Lưu tên/mô tả</button>');

      h += row('<div class="fs-small text-text-dark" style="margin-bottom:8px">Thêm tweak từ file .zip — zip chứa 1 hoặc nhiều thư mục, mỗi thư mục có package.json + tweak.js (giống source/tweaks/&lt;Tên&gt;/ trong jinsb). Không giới hạn số tweak trong 1 zip.</div>' +
        '<input data-zip type="file" accept=".zip,application/zip" style="display:none">' +
        '<button type="button" data-pickzip class="btn btn-ghost"' + (S.busy ? ' disabled' : '') + '>Chọn file .zip</button>');

      h += row('<div class="fs-small text-text-dark" style="margin-bottom:8px">Hoặc dán trực tiếp 1 tweak:</div>' +
        '<label class="label">package.json</label><textarea data-pkgjson ' + IN + ' rows="6" style="font-size:12px;white-space:pre;overflow:auto">' + esc(S.pkgJson) + '</textarea>' +
        '<label class="label" style="margin-top:8px">tweak.js</label><textarea data-pkgscript ' + IN + ' rows="8" style="font-size:12px;white-space:pre;overflow:auto">' + esc(S.pkgScript) + '</textarea>' +
        '<button type="button" data-addpaste class="btn btn-primary" style="margin-top:10px"' + (S.busy ? ' disabled' : '') + '>Thêm / cập nhật tweak này</button>');

      var pkgs = (S.repoObj.packages || []);
      h += '<label class="label" style="display:block;margin-top:16px">Tweak trong nguồn này (' + pkgs.length + ')</label>';
      if (!pkgs.length) h += '<p class="fs-small text-text-dark">Chưa có tweak nào.</p>';
      pkgs.forEach(function (p) {
        h += row('<div style="display:flex;align-items:center;gap:8px"><div class="fs-small" style="flex:1"><b>' + esc(p.name || p.id) + '</b> <span class="text-text-dark mono">v' + esc(p.version) + '</span>' +
          '<div class="text-text-dark mono" style="margin-top:2px">' + esc(p.id) + (p.app ? ' · app: ' + esc(p.app) : '') + '</div></div>' +
          '<button type="button" data-edit="' + esc(p.id) + '" class="btn btn-ghost"' + (S.busy ? ' disabled' : '') + '>Sửa</button>' +
          '<button type="button" data-del="' + esc(p.id) + '" class="btn btn-ghost"' + (S.busy ? ' disabled' : '') + '>Xoá</button></div>');
      });
    }
    h += '<p data-msg class="fs-small" style="margin-top:12px;color:#ffcc80">' + esc(S.msg) + '</p>';
    root.innerHTML = h;
    wire();
  }

  function checksHtml() {
    return S.checks.map(function (x) {
      return '<div class="fs-small" style="color:' + (x.ok ? '#8ef0a5' : (x.pending ? '#ffcc80' : '#ff8a8a')) + '">' + (x.ok ? '✓ ' : (x.pending ? '… ' : '✗ ')) + esc(x.label) + (x.note ? ' — ' + esc(x.note) : '') + '</div>';
    }).join('');
  }

  function wire() {
    var o = q('[data-open]');
    if (o) o.onclick = function () { openName(q('[data-name]').value); };
    Array.prototype.forEach.call(root.querySelectorAll('[data-rec]'), function (b) { b.onclick = function () { openName(b.getAttribute('data-rec')); }; });
    if (!S.loaded) return;
    q('[data-copy]').onclick = function () {
      var done = function () { say('Đã sao chép link'); };
      try { navigator.clipboard.writeText(S.base).then(done, done); } catch (e) { done(); }
    };
    q('[data-check]').onclick = function () { run(function () { return verify(false); }); };
    q('[data-switch]').onclick = function () { S.loaded = false; S.checks = []; S.msg = ''; draw(); };
    q('[data-savemeta]').onclick = function () {
      S.repoObj.name = q('[data-rname]').value; S.repoObj.description = q('[data-rdesc]').value;
      run(function () { return pushRepoObj('Cập nhật tên/mô tả nguồn'); });
    };
    var zi = q('[data-zip]');
    q('[data-pickzip]').onclick = function () { zi.click(); };
    zi.onchange = function () { var f = zi.files && zi.files[0]; zi.value = ''; if (f) run(function () { return addZip(f); }); };
    var pj = q('[data-pkgjson]'), ps = q('[data-pkgscript]');
    pj.oninput = function () { S.pkgJson = pj.value; };
    ps.oninput = function () { S.pkgScript = ps.value; };
    q('[data-addpaste]').onclick = function () {
      S.pkgJson = pj.value; S.pkgScript = ps.value;
      if (!S.pkgJson.trim() || !S.pkgScript.trim()) { say('Cần cả package.json lẫn tweak.js'); return; }
      run(async function () {
        var built = await buildPackage(S.pkgJson, S.pkgScript);
        await addOne(built);
        say('Đã thêm/cập nhật ' + built.entry.id);
      });
    };
    Array.prototype.forEach.call(root.querySelectorAll('[data-edit]'), function (b) {
      b.onclick = function () { run(function () { return loadForEdit(b.getAttribute('data-edit')); }); };
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-del]'), function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-del');
        if (!window.confirm('Xoá tweak "' + id + '" khỏi nguồn này?')) return;
        run(function () { return removeOne(id); });
      };
    });
  }

  async function run(fn) {
    if (S.busy) return;
    S.busy = true; draw();
    try { await fn(); } catch (e) { S.msg = 'Lỗi: ' + (e && e.message ? e.message : e); }
    S.busy = false; draw();
  }

  function forget() { /* giữ trong "recent" kể cả khi đổi nguồn khác, không cần xoá ở đây */ }

  async function openSource() {
    var api = apiOf(), me = await api('/user'), repo = me.login + '/' + S.name;
    say('Đang kiểm tra…');
    var info = await api('/repos/' + repo, 'GET', null, 404), isNew = !info;
    if (isNew) {
      say('Đang tạo repo ' + S.name + '…');
      info = await api('/user/repos', 'POST', { name: S.name, private: false, auto_init: true, description: 'Nguồn tweak jinsb, tạo bằng Build Trạm' });
      await wait(2500);
    }
    if (info.private) throw Error('Repo phải công khai để dùng GitHub Pages miễn phí');
    S.repo = repo; S.branch = info.default_branch || 'main';
    say('Đang bật GitHub Pages…');
    try { await api('/repos/' + repo + '/pages', 'POST', { source: { branch: S.branch, path: '/' } }); } catch (e) { /* có thể đã bật */ }
    var pg = null;
    try { pg = await api('/repos/' + repo + '/pages'); } catch (e) {}
    S.base = ((pg && pg.html_url) || ('https://' + me.login + '.github.io/' + S.name + '/')).replace(/\/?$/, '/');
    var existing = await api('/repos/' + repo + '/contents/repo.json?ref=' + S.branch, 'GET', null, 404);
    if (existing) {
      try { S.repoObj = JSON.parse(decodeURIComponent(escape(atob(String(existing.content).replace(/\s/g, ''))))); }
      catch (e) { throw Error('repo.json đã có trong repo này nhưng không đọc được: ' + e.message); }
      if (!Array.isArray(S.repoObj.packages)) S.repoObj.packages = [];
    } else {
      S.repoObj = { name: S.name, description: '', packages: [] };
      await commit(api, repo, S.branch, [{ path: 'repo.json', content: JSON.stringify(S.repoObj, null, 1) }, { path: '.nojekyll', content: '' }], 'Khởi tạo nguồn');
    }
    S.recent = [S.name].concat(S.recent.filter(function (n) { return n !== S.name; })).slice(0, 8);
    saveMine({ name: S.name, recent: S.recent });
    S.loaded = true; S.checks = [];
    say(isNew ? 'Đã tạo nguồn. Có thể mất 1–2 phút mới mở được link.' : 'Đã mở nguồn ' + repo);
    if (isNew) verify(true);
  }

  function openName(v) {
    v = String(v || '').trim().replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[-.]+|[-.]+$/g, '');
    if (!v) { say('Nhập tên nguồn'); return; }
    S.name = v;
    run(openSource);
  }

  async function pushRepoObj(msg) {
    var api = apiOf();
    await commit(api, S.repo, S.branch, [{ path: 'repo.json', content: JSON.stringify(S.repoObj, null, 1) }], msg);
    say('Đã lưu. Đang chờ GitHub Pages cập nhật…');
    verify(true);
  }

  async function addOne(built) {
    var api = apiOf();
    var pkgs = S.repoObj.packages.filter(function (p) { return p.id !== built.entry.id; });
    pkgs.push(built.entry);
    S.repoObj.packages = pkgs;
    await commit(api, S.repo, S.branch,
      [{ path: 'repo.json', content: JSON.stringify(S.repoObj, null, 1) }, { path: 'packages/' + built.fileName, content: built.content }],
      'Thêm/cập nhật ' + built.entry.id);
    verify(true);
  }

  async function addZip(f) {
    say('Đang giải nén ' + f.name + '…');
    var raw = await window.__zsite.unzip(new Uint8Array(await f.arrayBuffer()));
    var list = window.__zsite.clean(raw);
    var found = findTweaks(list);
    if (!found.length) throw Error('Không tìm thấy thư mục nào có cả package.json lẫn tweak.js trong zip này');
    say('Tìm thấy ' + found.length + ' tweak, đang đóng gói…');
    var files = [], entries = [];
    for (var i = 0; i < found.length; i++) {
      var t = found[i], built;
      try { built = await buildPackage(t.pkgText, t.jsText); }
      catch (e) { throw Error('Thư mục ' + t.dir + ': ' + e.message); }
      files.push({ path: 'packages/' + built.fileName, content: built.content });
      entries.push(built.entry);
    }
    var pkgs = S.repoObj.packages.slice();
    entries.forEach(function (en) { pkgs = pkgs.filter(function (p) { return p.id !== en.id; }); pkgs.push(en); });
    S.repoObj.packages = pkgs;
    files.push({ path: 'repo.json', content: JSON.stringify(S.repoObj, null, 1) });
    var api = apiOf();
    await commit(api, S.repo, S.branch, files, 'Thêm ' + found.length + ' tweak từ ' + f.name);
    say('Đã thêm ' + entries.map(function (e) { return e.id; }).join(', '));
    verify(true);
  }

  async function loadForEdit(id) {
    var p = S.repoObj.packages.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var api = apiOf(), f = await api('/repos/' + S.repo + '/contents/' + p.file.split('/').map(encodeURIComponent).join('/') + '?ref=' + S.branch);
    var full = JSON.parse(decodeURIComponent(escape(atob(String(f.content).replace(/\s/g, '')))));
    S.pkgScript = full.script || '';
    delete full.script;
    S.pkgJson = JSON.stringify(full, null, 1);
    say('Đã nạp ' + id + ' vào 2 ô dán. Sửa xong bấm "Thêm / cập nhật tweak này".');
  }

  async function removeOne(id) {
    var p = S.repoObj.packages.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var api = apiOf();
    S.repoObj.packages = S.repoObj.packages.filter(function (x) { return x.id !== id; });
    await commit(api, S.repo, S.branch, [{ path: 'repo.json', content: JSON.stringify(S.repoObj, null, 1) }, { path: p.file, content: null }], 'Xoá ' + id);
    say('Đã xoá ' + id);
  }

  var seq = 0;
  async function verify(poll) {
    var my = ++seq, tries = poll ? 40 : 1;
    for (var t = 0; t < tries; t++) {
      if (my !== seq) return;
      var res = [];
      try {
        var r = await fetch(S.base + 'repo.json?t=' + Date.now(), { cache: 'no-store' });
        res.push({ label: 'repo.json mở được', ok: r.ok, note: r.ok ? '' : 'HTTP ' + r.status });
        if (r.ok) { try { var j = await r.json(); res.push({ label: 'repo.json hợp lệ', ok: Array.isArray(j.packages), note: Array.isArray(j.packages) ? j.packages.length + ' gói' : 'thiếu "packages"' }); } catch (e) { res.push({ label: 'repo.json hợp lệ', ok: false, note: 'không phải JSON' }); } }
      } catch (e) { res = [{ label: 'repo.json mở được', ok: false, note: e.message }]; }
      var bad = res.filter(function (x) { return !x.ok; }).length;
      S.checks = res;
      if (!bad) { if (my === seq) { S.msg = 'Nguồn đã hoạt động ✓ — dán link vào tab Sources của jinsb.'; draw(); } return; }
      if (!poll || t === tries - 1) break;
      S.msg = 'Đang chờ GitHub Pages cập nhật… (' + (t + 1) + '/' + tries + ')';
      redrawChecks(); await wait(6000);
    }
    if (my === seq) { S.msg = 'Chưa mở được — đợi vài phút rồi bấm "Kiểm tra link".'; draw(); }
  }
  function redrawChecks() {
    if (!root) return;
    var box = root.querySelector('[data-checks]'); if (box) box.innerHTML = checksHtml();
    var m = root.querySelector('[data-msg]'); if (m) m.textContent = S.msg;
  }

  window.__zjsrcui = function (el) {
    root = el;
    if (el.firstChild) return;
    draw();
  };
})();
