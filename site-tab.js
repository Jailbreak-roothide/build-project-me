/* Build Trạm — tab "Tạo web": đăng web HTML tĩnh lên GitHub Pages (kiểu Netlify Drop) */
(function () {
  var KEY = 'buildtram:settings:v1', SKEY = 'buildtram:site:v1';
  var enc = new TextEncoder(), dec = new TextDecoder('utf-8');
  var X = (window.__zsite = {});

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function wait(ms) { return new Promise(function (z) { setTimeout(z, ms); }); }
  function fmtSize(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function settings() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  function mine() { try { return JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch (e) { return {}; } }
  function saveMine(o) { try { localStorage.setItem(SKEY, JSON.stringify(o)); } catch (e) {} }

  /* ---------- đọc .zip (stored + deflate) ---------- */
  async function inflate(u8) {
    var ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter();
    w.write(u8).catch(function () {}); w.close().catch(function () {});
    return new Uint8Array(await new Response(ds.readable).arrayBuffer());
  }
  X.unzip = async function (u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), e = -1, i;
    for (i = u8.length - 22; i >= Math.max(0, u8.length - 65600); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw Error('File zip không hợp lệ');
    var n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true), out = [];
    for (i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw Error('File zip bị lỗi');
      var flag = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true),
        nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true),
        name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + el + cl;
      if (/\/$/.test(name)) continue;
      if (flag & 1) throw Error('Zip có mật khẩu, không đọc được');
      var ln = dv.getUint16(lo + 26, true), le = dv.getUint16(lo + 28, true), st = lo + 30 + ln + le, raw = u8.subarray(st, st + csize), data;
      if (method === 0) data = raw.slice();
      else if (method === 8) data = await inflate(raw);
      else throw Error('Kiểu nén của ' + name + ' không hỗ trợ');
      out.push({ path: name, data: data });
    }
    return out;
  };

  // chuẩn hoá đường dẫn, bỏ rác, bỏ thư mục gốc chung
  X.clean = function (list) {
    var r = list.map(function (f) { return { path: f.path.replace(/\\/g, '/').replace(/^(\.?\/)+/, ''), data: f.data }; })
      .filter(function (f) {
        return f.path && !/(^|\/)(__MACOSX|\.git|node_modules)\//.test(f.path) && !/(^|\/)(\.DS_Store|Thumbs\.db|\._[^/]*)$/.test(f.path) && !/(^|\/)\.\.(\/|$)/.test(f.path);
      });
    if (r.length && !r.some(function (f) { return f.path.toLowerCase() === 'index.html'; })) {
      var first = r[0].path.split('/')[0];
      if (r.every(function (f) { return f.path.indexOf('/') > 0 && f.path.split('/')[0] === first; })) {
        r.forEach(function (f) { f.path = f.path.slice(first.length + 1); });
      }
    }
    return r;
  };

  /* ---------- trạng thái ---------- */
  var S = { name: mine().name || '', recent: mine().recent || [], repo: '', branch: 'main', base: '', files: [], history: [], expect: null, html: '', busy: false, msg: '', checks: [], loaded: false, autoTried: false };
  var root = null;
  var STARTER = '<!doctype html>\n<html lang="vi">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Trang của tôi</title>\n<style>body{font-family:system-ui,sans-serif;max-width:640px;margin:10vh auto;padding:0 20px;line-height:1.6}</style>\n</head>\n<body>\n<h1>Xin chào!</h1>\n<p>Đây là web đầu tiên của tôi.</p>\n</body>\n</html>\n';

  function say(m) { S.msg = m; var p = root && root.querySelector('[data-msg]'); if (p) p.textContent = m; }
  function apiOf() { var s = settings(); if (!s.token) throw Error('Chưa có token — kết nối GitHub ở tab Kết nối trước'); return window.__zapi(s.token); }
  function row(inner) { return '<div style="padding:12px;margin-top:10px;border:1px solid rgba(255,255,255,.12);border-radius:14px;background:rgba(0,0,0,.25)">' + inner + '</div>'; }
  var IN = 'class="field mono w-full" style="font-size:16px" autocapitalize="off" autocorrect="off" spellcheck="false"';
  function q(sel) { return root.querySelector(sel); }
  function commit() { return window.__zrepo.commit.apply(null, arguments); }

  function draw() {
    if (!root) return;
    var h = '<h2 class="fs-subheading font-title text-text-white">Tạo web HTML</h2>' +
      '<p class="fs-small text-text-dark" style="margin:4px 0 12px">Dán code HTML hoặc chọn file (.html, nhiều file, hoặc .zip) — app đăng lên GitHub Pages và trả link web, giống Netlify.</p>';
    if (!S.loaded) {
      h += '<label class="label">Tên web (thành địa chỉ)</label><input data-name ' + IN + ' placeholder="vd: web-cua-toi" value="' + esc(S.name) + '">' +
        '<button type="button" data-open class="btn btn-primary w-full" style="margin-top:12px;justify-content:center"' + (S.busy ? ' disabled' : '') + '>Tạo / mở web</button>';
      if (S.recent.length) {
        h += '<div class="fs-small text-text-dark" style="margin-top:14px">Web đã tạo (' + S.recent.length + ')</div>' +
          S.recent.map(function (n) {
            return row('<div style="display:flex;align-items:center;gap:8px"><div class="fs-small mono" style="flex:1;word-break:break-all">' + esc(n) + '</div>' +
              '<button type="button" data-rec="' + esc(n) + '" class="btn btn-primary"' + (S.busy ? ' disabled' : '') + '>Mở</button>' +
              '<button type="button" data-rmweb="' + esc(n) + '" class="btn btn-ghost"' + (S.busy ? ' disabled' : '') + '>Xoá web</button></div>');
          }).join('');
      }
    } else {
      h += row('<div class="fs-small text-text-dark">Link web của bạn</div>' +
        '<div class="mono" style="word-break:break-all;color:#c6ff3d;margin:4px 0 10px">' + esc(S.base) + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" data-copy class="btn btn-ghost">Sao chép</button>' +
        '<a class="btn btn-primary" href="' + esc(S.base) + '" target="_blank" rel="noopener">Mở web</a>' +
        '<button type="button" data-check class="btn btn-ghost">Kiểm tra link</button>' +
        '<button type="button" data-switch class="btn btn-ghost">Đổi web khác</button></div>' +
        '<div data-checks style="margin-top:10px">' + checksHtml() + '</div>');
      h += row('<label class="label">Code HTML (index.html)</label>' +
        '<textarea data-html ' + IN + ' rows="12" style="font-size:13px;white-space:pre;overflow:auto">' + esc(S.html) + '</textarea>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">' +
        '<button type="button" data-publish class="btn btn-primary"' + (S.busy ? ' disabled' : '') + '>Đăng lên web</button>' +
        '<button type="button" data-preview class="btn btn-ghost">Xem thử</button></div>');
      h += row('<div class="fs-small text-text-dark" style="margin-bottom:8px">Hoặc tải file lên: 1 file .html (thành index.html), nhiều file (html/css/js/ảnh…), hoặc 1 file .zip cả web. File .zip hoặc nhiều file = thay toàn bộ web (file cũ bị xoá hết). 1 file .html = chỉ thay index.html.</div>' +
        '<input data-files type="file" multiple style="display:none">' +
        '<input data-zip type="file" accept=".zip,application/zip" style="display:none">' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" data-pickfiles class="btn btn-ghost"' + (S.busy ? ' disabled' : '') + '>Chọn file</button>' +
        '<button type="button" data-pickzip class="btn btn-ghost"' + (S.busy ? ' disabled' : '') + '>Chọn file .zip</button></div>');
      h += row('<label class="label">Đổi tên web (đổi cả link)</label><input data-newname ' + IN + ' value="' + esc(S.name) + '">' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px"><button type="button" data-rename class="btn btn-ghost"' + (S.busy ? ' disabled' : '') + '>Đổi tên</button>' +
        '<button type="button" data-clear class="btn btn-ghost"' + (S.busy ? ' disabled' : '') + '>Xoá hết file</button>' +
        '<button type="button" data-rmthis class="btn btn-ghost"' + (S.busy ? ' disabled' : '') + '>Xoá web này</button></div>' +
        '<div class="fs-small text-text-dark" style="margin-top:8px">Đổi tên thì link cũ không còn dùng được. Xoá web là xoá luôn repo trên GitHub (cần token có quyền xoá repo).</div>');
      var vis = S.files.filter(function (f) { return !/^(buildtram-site\.json|\.nojekyll)$/.test(f.path); });
      h += '<label class="label" style="display:block;margin-top:16px">File trên web (' + vis.length + ')</label>';
      if (!vis.length) h += '<p class="fs-small text-text-dark">Chưa có file nào.</p>';
      vis.forEach(function (f) {
        h += row('<div style="display:flex;align-items:center;gap:8px"><div class="fs-small mono" style="flex:1;word-break:break-all">' + esc(f.path) + ' <span class="text-text-dark">· ' + fmtSize(f.size || 0) + '</span></div>' +
          (/\.(html?|css|js|txt|json|svg|md)$/i.test(f.path) ? '<button type="button" data-edit="' + esc(f.path) + '" class="btn btn-ghost">Sửa</button>' : '') +
          '<button type="button" data-del="' + esc(f.path) + '" class="btn btn-ghost">Xoá</button></div>');
      });
      h += '<label class="label" style="display:block;margin-top:16px">Lịch sử đăng (' + S.history.length + ')</label>';
      if (!S.history.length) h += '<p class="fs-small text-text-dark">Chưa có lịch sử.</p>';
      S.history.forEach(function (c, i) {
        var d = ''; try { d = new Date(c.commit.committer.date).toLocaleString('vi-VN'); } catch (e) {}
        h += row('<div style="display:flex;align-items:center;gap:8px"><div class="fs-small" style="flex:1;word-break:break-word">' + esc(String(c.commit.message).split('\n')[0]) +
          '<div class="text-text-dark mono" style="margin-top:2px">' + esc(d) + ' · ' + esc(String(c.sha).slice(0, 7)) + (i === 0 ? ' · hiện tại' : '') + '</div></div>' +
          (i === 0 ? '' : '<button type="button" data-restore="' + esc(c.sha) + '" class="btn btn-ghost"' + (S.busy ? ' disabled' : '') + '>Khôi phục</button>') + '</div>');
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
    Array.prototype.forEach.call(root.querySelectorAll('[data-rmweb]'), function (b) {
      b.onclick = function () {
        var n = b.getAttribute('data-rmweb');
        if (!window.confirm('Xoá hẳn web "' + n + '" (xoá luôn repo trên GitHub)? Không khôi phục được.')) return;
        run(function () { return removeSite(n); });
      };
    });
    if (!S.loaded) return;
    q('[data-copy]').onclick = function () {
      var done = function () { say('Đã sao chép link'); };
      try { navigator.clipboard.writeText(S.base).then(done, done); } catch (e) { done(); }
    };
    q('[data-check]').onclick = function () { run(function () { return verify(false); }); };
    q('[data-switch]').onclick = function () { S.loaded = false; S.checks = []; S.msg = ''; draw(); };
    var ta = q('[data-html]');
    ta.oninput = function () { S.html = ta.value; };
    q('[data-preview]').onclick = function () {
      var w = window.open('', '_blank');
      if (w) { w.document.open(); w.document.write(ta.value); w.document.close(); } else say('Trình duyệt chặn cửa sổ mới — cho phép popup rồi thử lại');
    };
    q('[data-publish]').onclick = function () {
      S.html = ta.value;
      if (!S.html.trim()) { say('Chưa có code HTML'); return; }
      run(function () { return deploy([{ path: 'index.html', data: enc.encode(S.html) }], 'Cập nhật index.html'); });
    };
    q('[data-rename]').onclick = function () {
      var v = q('[data-newname]').value.trim().replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[-.]+|[-.]+$/g, '');
      if (!v) { say('Nhập tên mới'); return; }
      if (v === S.name) { say('Tên mới trùng tên cũ'); return; }
      if (!window.confirm('Đổi tên web thành "' + v + '"? Link cũ sẽ không còn dùng được.')) return;
      run(function () { return renameSite(v); });
    };
    q('[data-clear]').onclick = function () {
      if (!window.confirm('Xoá hết file trên web? (web vẫn còn, nhưng trống)')) return;
      run(clearSite);
    };
    q('[data-rmthis]').onclick = function () {
      if (!window.confirm('Xoá hẳn web "' + S.name + '" (xoá luôn repo trên GitHub)? Không khôi phục được.')) return;
      run(function () { return removeSite(S.name); });
    };
    Array.prototype.forEach.call(root.querySelectorAll('[data-restore]'), function (b) {
      b.onclick = function () {
        if (!window.confirm('Khôi phục web về bản này?')) return;
        run(function () { return restore(b.getAttribute('data-restore')); });
      };
    });
    var fi = q('[data-files]'), zi = q('[data-zip]');
    q('[data-pickfiles]').onclick = function () { fi.click(); };
    q('[data-pickzip]').onclick = function () { zi.click(); };
    fi.onchange = function () { var fs = Array.prototype.slice.call(fi.files || []); fi.value = ''; if (fs.length) run(function () { return addFiles(fs); }); };
    zi.onchange = function () { var f = zi.files && zi.files[0]; zi.value = ''; if (f) run(function () { return addZip(f); }); };
    Array.prototype.forEach.call(root.querySelectorAll('[data-edit]'), function (b) {
      b.onclick = function () { run(function () { return loadFile(b.getAttribute('data-edit')); }); };
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-del]'), function (b) {
      b.onclick = function () {
        var p = b.getAttribute('data-del');
        if (!window.confirm('Xoá ' + p + ' khỏi web?')) return;
        run(async function () { say('Đang xoá…'); await commit(apiOf(), S.repo, S.branch, [{ path: p, content: null }], 'Xoá ' + p); await refresh(); say('Đã xoá ' + p); });
      };
    });
  }

  async function run(fn) {
    if (S.busy) return;
    S.busy = true; if (S.html !== undefined && root && q('[data-html]')) S.html = q('[data-html]').value;
    draw();
    try { await fn(); } catch (e) { S.msg = 'Lỗi: ' + (e && e.message ? e.message : e); }
    S.busy = false; draw();
  }

  async function refresh() {
    var api = apiOf();
    var t = await api('/repos/' + S.repo + '/git/trees/' + S.branch + '?recursive=1', 'GET', null, 404);
    S.files = ((t && t.tree) || []).filter(function (x) { return x.type === 'blob' && !/^\.git(hub)?\//.test(x.path); });
    try { S.history = (await api('/repos/' + S.repo + '/commits?per_page=20&sha=' + encodeURIComponent(S.branch))) || []; if (!Array.isArray(S.history)) S.history = []; } catch (e) { S.history = []; }
  }

  function forget(n) {
    S.recent = S.recent.filter(function (x) { return x !== n; });
    saveMine({ name: S.recent[0] || '', recent: S.recent });
    if (S.name === n) S.name = S.recent[0] || '';
  }

  async function removeSite(n) {
    var api = apiOf(), me = await api('/user');
    say('Đang xoá web ' + n + '…');
    try { await api('/repos/' + me.login + '/' + n, 'DELETE'); }
    catch (e) {
      if (/Not Found/i.test(e.message)) { forget(n); S.loaded = false; throw Error('Web ' + n + ' không còn trên GitHub, đã bỏ khỏi danh sách'); }
      if (/admin|Must have|forbidden|403|resource not accessible/i.test(e.message)) throw Error('Token chưa có quyền xoá repo. Tạo token mới có quyền delete_repo (classic) hoặc Administration: write (fine-grained), hoặc dùng "Xoá hết file".');
      throw e;
    }
    forget(n);
    if (S.repo === me.login + '/' + n) { S.loaded = false; S.repo = ''; S.files = []; S.history = []; S.checks = []; }
    say('Đã xoá web ' + n);
  }

  async function renameSite(v) {
    var api = apiOf(), me = await api('/user');
    say('Đang đổi tên…');
    var old = S.name, oldFull = S.repo;
    try { await api('/repos/' + S.repo, 'PATCH', { name: v }); }
    catch (e) { throw Error(/already exists|name/i.test(e.message) ? 'Tên "' + v + '" đã có trên GitHub, chọn tên khác' : e.message); }
    S.name = v; S.repo = me.login + '/' + v;
    S.recent = [v].concat(S.recent.filter(function (n) { return n !== old && n !== v; })).slice(0, 8);
    saveMine({ name: v, recent: S.recent });
    await wait(1500);
    var pg = null;
    try { pg = await api('/repos/' + S.repo + '/pages'); } catch (e) {}
    S.base = ((pg && pg.html_url) || ('https://' + me.login + '.github.io/' + v + '/')).replace(/\/?$/, '/');
    await refresh();
    S.expect = null; S.checks = [];
    var st = settings();
    if (st.repo === oldFull) { // repo này cũng đang được chọn ở các tab Source/Build → cập nhật rồi tải lại app
      st.repo = S.repo;
      try { localStorage.setItem(KEY, JSON.stringify(st)); sessionStorage.setItem('zgo', 'site'); } catch (e) {}
      say('Đã đổi tên dự án thành ' + v + '. Đang tải lại app…');
      setTimeout(function () { location.reload(); }, 1200);
      return;
    }
    say('Đã đổi tên. Link mới: ' + S.base + ' (có thể mất 1–2 phút mới mở được)');
    verify(true);
  }

  async function clearSite() {
    var api = apiOf(), fl = S.files.filter(function (f) { return !/^(buildtram-site\.json|\.nojekyll)$/.test(f.path); }).map(function (f) { return { path: f.path, content: null }; });
    if (!fl.length) throw Error('Web đang trống');
    say('Đang xoá file…');
    await commit(api, S.repo, S.branch, fl, 'Xoá hết file');
    await refresh(); S.html = ''; S.expect = null; S.checks = [];
    say('Đã xoá hết file.');
  }

  async function restore(sha) {
    var api = apiOf();
    say('Đang khôi phục…');
    var ref = await api('/repos/' + S.repo + '/git/ref/heads/' + S.branch), old = await api('/repos/' + S.repo + '/git/commits/' + sha);
    var nc = await api('/repos/' + S.repo + '/git/commits', 'POST', { message: 'Khôi phục về ' + String(sha).slice(0, 7), tree: old.tree.sha, parents: [ref.object.sha] });
    await api('/repos/' + S.repo + '/git/refs/heads/' + S.branch, 'PATCH', { sha: nc.sha });
    await refresh(); S.expect = null; S.checks = [];
    try { await loadFile('index.html'); } catch (e) { S.html = ''; }
    say('Đã khôi phục. Đang chờ GitHub Pages cập nhật…');
    verify(true);
  }

  async function loadFile(path) {
    var api = apiOf(), f = await api('/repos/' + S.repo + '/contents/' + path.split('/').map(encodeURIComponent).join('/') + '?ref=' + S.branch);
    S.html = decodeURIComponent(escape(atob(String(f.content).replace(/\s/g, ''))));
    S.editing = path;
    say('Đã nạp ' + path + ' vào ô code. Sửa xong bấm "Đăng lên web".');
  }

  function openName(v) {
    v = String(v || '').trim().replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[-.]+|[-.]+$/g, '');
    if (!v) { say('Nhập tên web'); return; }
    S.name = v;
    run(function () { return openSite(); });
  }

  async function openSite() {
    var api = apiOf(), me = await api('/user'), repo = me.login + '/' + S.name;
    say('Đang kiểm tra…');
    var info = await api('/repos/' + repo, 'GET', null, 404), isNew = !info;
    if (isNew) {
      say('Đang tạo web ' + S.name + '…');
      info = await api('/user/repos', 'POST', { name: S.name, private: false, auto_init: true, description: 'Web tạo bằng Build Trạm' });
      await wait(2500);
    }
    if (info.private) throw Error('Repo phải công khai để dùng GitHub Pages miễn phí');
    S.repo = repo; S.branch = info.default_branch || 'main';
    var marker = await api('/repos/' + repo + '/contents/buildtram-site.json?ref=' + S.branch, 'GET', null, 404);
    if (!isNew && !marker && !window.confirm('Repo "' + S.name + '" đã có sẵn và không phải web tạo từ app này. Vẫn dùng làm web (file cùng tên sẽ bị thay)?')) { throw Error('Đã huỷ'); }
    say('Đang bật GitHub Pages…');
    try { await api('/repos/' + repo + '/pages', 'POST', { source: { branch: S.branch, path: '/' } }); } catch (e) { /* có thể đã bật */ }
    var pg = null;
    try { pg = await api('/repos/' + repo + '/pages'); } catch (e) {}
    S.base = ((pg && pg.html_url) || ('https://' + me.login + '.github.io/' + S.name + '/')).replace(/\/?$/, '/');
    await refresh();
    var idx = S.files.filter(function (f) { return f.path === 'index.html'; })[0];
    S.html = STARTER; S.editing = 'index.html'; S.expect = null;
    if (idx && !isNew && marker) { try { await loadFile('index.html'); } catch (e) {} }
    if (isNew || !marker) {
      var fl = [{ path: 'buildtram-site.json', content: JSON.stringify({ app: 'buildtram', type: 'site', created: new Date().toISOString() }) }, { path: '.nojekyll', content: '' }];
      if (isNew) fl.push({ path: 'index.html', content: STARTER });
      await commit(api, repo, S.branch, fl, 'Khởi tạo web');
      await refresh();
    }
    S.recent = [S.name].concat(S.recent.filter(function (n) { return n !== S.name; })).slice(0, 8);
    saveMine({ name: S.name, recent: S.recent });
    S.loaded = true; S.checks = [];
    say(isNew ? 'Đã tạo web. Có thể mất 1–2 phút mới mở được.' : 'Đã mở web ' + repo);
    if (isNew) verify(true);
  }

  async function deploy(list, msg, replaceAll) {
    list = X.clean(list);
    if (!list.length) throw Error('Không có file nào hợp lệ để đăng');
    var api = apiOf(), files = list.map(function (f) { return { path: f.path, content: f.data }; }), i, big = 0;
    for (i = 0; i < list.length; i++) { if (list[i].data.length > 95 * 1048576) throw Error(list[i].path + ' lớn hơn 95 MB, GitHub không nhận'); big += list[i].data.length; }
    say('Đang tải lên ' + list.length + ' file (' + fmtSize(big) + ')…');
    files.push({ path: '.nojekyll', content: '' });
    if (replaceAll) {
      // thay cả web: xoá file cũ không có trong lần đăng này (giữ file hệ thống)
      var keep = {}; list.forEach(function (f) { keep[f.path] = 1; });
      S.files.forEach(function (f) { if (!keep[f.path] && !/^(buildtram-site\.json|\.nojekyll)$/.test(f.path)) files.push({ path: f.path, content: null }); });
    }
    var idx = list.filter(function (f) { return f.path === 'index.html'; })[0];
    S.expect = idx ? dec.decode(idx.data) : null;
    if (idx) S.html = S.expect;
    await commit(api, S.repo, S.branch, files, msg);
    await refresh();
    say('Đã đăng. Đang chờ GitHub Pages cập nhật…');
    verify(true);
  }

  async function addFiles(fs) {
    var list = [];
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i], u = new Uint8Array(await f.arrayBuffer()), p = f.webkitRelativePath || f.name;
      if (fs.length === 1 && /\.html?$/i.test(f.name)) p = 'index.html';
      list.push({ path: p, data: u });
    }
    if (fs.length === 1 && /\.html?$/i.test(fs[0].name)) S.html = dec.decode(list[0].data);
    await deploy(list, 'Tải ' + list.length + ' file', fs.length > 1);
  }

  async function addZip(f) {
    say('Đang giải nén ' + f.name + '…');
    var list = await X.unzip(new Uint8Array(await f.arrayBuffer()));
    await deploy(list, 'Tải web từ ' + f.name, true);
  }

  var seq = 0;
  async function verify(poll) {
    var my = ++seq, tries = poll ? 40 : 1;
    for (var t = 0; t < tries; t++) {
      if (my !== seq) return;
      var res = [];
      try {
        var r = await fetch(S.base + '?t=' + Date.now(), { cache: 'no-store' });
        res.push({ label: 'Trang web mở được', ok: r.ok, note: r.ok ? '' : 'HTTP ' + r.status });
        if (r.ok) {
          var txt = await r.text(), want = S.files.filter(function (f) { return f.path === 'index.html'; })[0];
          res.push({ label: 'Có nội dung trang chủ', ok: txt.trim().length > 0 });
          if (S.expect != null) res.push({ label: 'Nội dung trang chủ đã là bản mới', ok: txt.trim() === S.expect.trim(), note: txt.trim() === S.expect.trim() ? '' : 'GitHub Pages chưa cập nhật, đang chờ' });
          if (!want) res.push({ label: 'Có file index.html', ok: false, note: 'web chưa có index.html — hãy thêm' });
        }
      } catch (e) { res = [{ label: 'Trang web mở được', ok: false, note: e.message }]; }
      var bad = res.filter(function (x) { return !x.ok; }).length;
      S.checks = res;
      if (!bad) { if (my === seq) { S.msg = 'Web đã chạy ✓ — mở link để xem.'; draw(); } return; }
      if (!poll || t === tries - 1) break;
      S.msg = 'Đang chờ GitHub Pages cập nhật… (' + (t + 1) + '/' + tries + ')';
      redrawChecks(); await wait(6000);
    }
    if (my === seq) { S.msg = 'Web chưa mở được — đợi vài phút rồi bấm "Kiểm tra link".'; draw(); }
  }
  function redrawChecks() {
    if (!root) return;
    var box = root.querySelector('[data-checks]'); if (box) box.innerHTML = checksHtml();
    var m = root.querySelector('[data-msg]'); if (m) m.textContent = S.msg;
  }

  window.__zsiteui = function (el) {
    root = el;
    if (el.firstChild) return;
    draw();
  };
})();
