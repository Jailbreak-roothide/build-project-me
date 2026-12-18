/* Build Trạm — đồng bộ 1:1 khi đẩy source
 * Vấn đề: commit mới luôn dựa trên base_tree nên file của bản cũ vẫn nằm lại
 * (App/, Shared/, CallExt/ ...), XcodeGen/Theos gom cả file cũ lẫn mới -> build lỗi.
 * Cách sửa: trước khi tạo tree, tính danh sách file cũ cần xoá và gửi kèm sha:null
 *  -> repo sau khi đẩy = đúng những file trong danh sách bạn đẩy.
 *  - Chỉ áp dụng cho lần "Đẩy source" (có callback tiến trình), không áp dụng khi
 *    ghi 1 file workflow.
 *  - Giữ nguyên đầu ra build + metadata repo Cydia: debs/, Packages*, Release*,
 *    CydiaIcon*, index.html, sileo-featured.json, LICENSE*, .git*
 */
(function () {
  var LS_KEY = 'buildtram_sync_manifest_v1';
  window.__zsyncLastDeleted = 0;

  function loadManifest(repo) {
    try {
      var all = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
      var v = all[repo];
      return Array.isArray(v) ? v : [];
    } catch (e) {
      return [];
    }
  }

  function saveManifest(repo, paths) {
    try {
      var all = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
      all[repo] = paths;
      localStorage.setItem(LS_KEY, JSON.stringify(all));
    } catch (e) {}
  }

  // file thuộc đầu ra build / metadata repo -> không bao giờ xoá
  function keepPath(p, hasWf) {
    var low = p.toLowerCase();
    if (!hasWf && low.indexOf('.github/workflows/') === 0) return true;
    var top = low.split('/')[0];
    if (top === 'debs' || top === 'deb_out' || top === 'packages' || top === 'release' || top === '.git') return true;
    if (low.indexOf('/') < 0) {
      if (low === 'packages' || low === 'packages.bz2' || low === 'packages.gz') return true;
      if (low === 'release' || low === 'release.gpg') return true;
      if (low === 'index.html' || low === 'sileo-featured.json') return true;
      if (low.indexOf('cydiaicon') === 0) return true;
      if (low === 'license' || low.indexOf('license.') === 0) return true;
      if (low === '.gitignore' || low === '.gitattributes') return true;
    }
    return false;
  }

  function toast(msg) {
    try {
      var d = document.createElement('div');
      d.textContent = msg;
      d.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147483647;' +
        'background:#111317;color:#e8eaed;border:1px solid #2b2f36;border-radius:10px;padding:9px 14px;' +
        'font:500 13px/1.35 -apple-system,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.45);' +
        'pointer-events:none;max-width:88vw;text-align:center';
      document.body.appendChild(d);
      setTimeout(function () {
        d.style.transition = 'opacity .4s';
        d.style.opacity = '0';
        setTimeout(function () { d.remove(); }, 500);
      }, 5200);
    } catch (e) {}
  }

  window.__zsync = async function (opts) {
    var repo = opts.repo;
    var base = opts.base;
    var entries = opts.entries || [];
    var full = opts.full;
    var req = opts.req;
    var fallback = { base_tree: base, tree: entries };

    if (!full || !entries.length) return fallback;

    var newPaths = Object.create(null);
    var i;
    var hasWf = false;
    for (i = 0; i < entries.length; i++) {
      newPaths[entries[i].path] = 1;
      if (entries[i].path.toLowerCase().indexOf('.github/workflows/') === 0) hasWf = true;
    }

    var dels = Object.create(null);
    var truncated = false;

    // file đã đẩy ở lần trước nhưng lần này không còn
    var prev = loadManifest(repo);
    for (i = 0; i < prev.length; i++) {
      var p = prev[i];
      if (p && !newPaths[p] && !keepPath(p, hasWf)) {
        dels[p] = { path: p, mode: '100644', type: 'blob', sha: null };
      }
    }

    // file còn sót trong repo mà lần này không đẩy lên
    try {
      var tree = await req('/repos/' + repo + '/git/trees/' + base + '?recursive=1');
      if (tree && Array.isArray(tree.tree)) {
        truncated = !!tree.truncated;
        if (!truncated) {
          for (i = 0; i < tree.tree.length; i++) {
            var node = tree.tree[i];
            if (!node || node.type !== 'blob') continue;
            if (newPaths[node.path] || keepPath(node.path, hasWf)) continue;
            dels[node.path] = {
              path: node.path,
              mode: node.mode || '100644',
              type: 'blob',
              sha: null
            };
          }
        }
      }
    } catch (e) {
      // không đọc được tree thì chỉ dùng danh sách lần trước, không chặn việc đẩy code
    }

    var delList = [];
    for (var k in dels) delList.push(dels[k]);
    window.__zsyncLastDeleted = delList.length;

    if (delList.length) {
      try {
        console.log('[sync] xoá ' + delList.length + ' file cũ:', delList.map(function (d) { return d.path; }).join(', '));
      } catch (e) {}
      toast('Đã dọn ' + delList.length + ' file cũ trong repo (giữ debs/, Packages, Release)');
    } else if (truncated) {
      toast('Repo quá lớn nên lần này chưa dọn được file cũ');
    }

    saveManifest(repo, Object.keys(newPaths));
    window.__zsyncPushedAt = Date.now();
    [4000, 10000, 20000].forEach(function (ms) {
      setTimeout(function () { window.dispatchEvent(new Event('zsync-pushed')); }, ms);
    });
    return { base_tree: base, tree: entries.concat(delList) };
  };

  function hasMarker(list) {
    for (var i = 0; i < list.length; i++) {
      var low = list[i].path.toLowerCase();
      if (low.indexOf('/') >= 0) {
        if (low.indexOf('.github/') === 0) return true;
        continue;
      }
      if (low === 'makefile' || low === 'project.yml' || low === 'package.swift' || low === 'control') return true;
      if (/\.(xcodeproj|xcworkspace)$/.test(low)) return true;
    }
    return false;
  }


  // Quét danh sách file vừa nạp, báo loại project sẽ build
  window.__zdetect = function (list) {
    var wf = 0, theos = false, xg = false, xc = false, gr = false, ext = 0, i, low, it;
    for (i = 0; i < list.length; i++) {
      it = list[i];
      low = it.path.toLowerCase();
      if (/^\.github\/workflows\/[^\/]+\.ya?ml$/.test(low)) wf++;
      if (/(^|\/)makefile$/.test(low) && !it.binary && /theos/i.test(it.content || '')) theos = true;
      if (/(^|\/)project\.yml$/.test(low)) {
        xg = true;
        if (!it.binary) ext += ((it.content || '').match(/type:\s*app-extension/g) || []).length;
      }
      if (/\.(xcodeproj|xcworkspace)\//.test(low)) xc = true;
      if (/(^|\/)(gradlew|build\.gradle(\.kts)?|settings\.gradle(\.kts)?)$/.test(low)) gr = true;
    }
    var out = [];
    if (theos) out.push('Theos → .deb');
    if (xg) out.push('XcodeGen' + (ext ? ' (' + ext + ' extension)' : '') + ' → .ipa');
    else if (xc) out.push('Xcode → .ipa');
    if (gr) out.push('Gradle → .apk');
    var msg = out.length ? 'Phát hiện: ' + out.join(' · ') : 'Chưa nhận ra Makefile Theos / Xcode / Gradle';
    if (wf) msg += ' · có ' + wf + ' workflow riêng (sẽ ưu tiên dùng)';
    return msg;
  };

  window.__zfix = function (list) {
    var out = [];
    var i;
    for (i = 0; i < list.length; i++) {
      var path = list[i].path.replace(/\\/g, '/').replace(/^\/+/, '');
      var segs = path.split('/');
      var base = segs[segs.length - 1];
      if (path.indexOf('__MACOSX') >= 0 || base === '.DS_Store' || base.indexOf('._') === 0) continue;
      var item = {};
      for (var k in list[i]) item[k] = list[i][k];
      item.path = path;
      out.push(item);
    }
    for (var round = 0; round < 3 && out.length; round++) {
      if (hasMarker(out)) break;
      var root = out[0].path.split('/')[0];
      var ok = root !== '.github';
      for (i = 0; ok && i < out.length; i++) {
        var parts = out[i].path.split('/');
        if (parts.length < 2 || parts[0] !== root) ok = false;
      }
      if (!ok) break;
      for (i = 0; i < out.length; i++) out[i].path = out[i].path.slice(root.length + 1);
    }
    if (out.length > 2) { try { toast(window.__zdetect(out)); } catch (e) {} }
    return out;
  };

  window.__zpick = function (list, s) {
    if (!list || !list.length) return null;
    var T = '.github/workflows/zaka-build.yml';
    var mine = list.filter(function (w) { return w.path !== T && w.path !== '.github/workflows/link-build.yml' && w.state === 'active'; });
    var fresh = window.__zsyncPushedAt && Date.now() - window.__zsyncPushedAt < 90000;
    var cur = s && s.workflowId && list.some(function (w) { return String(w.id) === String(s.workflowId); });
    if (fresh) return mine[0] || list[0];
    if (cur) return null;
    return mine[0] || list[0];
  };

  // nhận ra workflow mẫu cũ của app (chỉ tìm ở thư mục gốc nên hay lỗi)
  window.__zold = function (tx) {
    var nm = ((/^name:\s*(.+)$/m.exec(tx) || [])[1] || '').replace(/["']/g, '').trim();
    if (nm === 'Smart Build') return !/^# bt25$/m.test(tx);
    return (/^(Xcode IPA Build|iOS Build)$/.test(nm) && /\(\.ipa không dấu\)/.test(tx)) ||
      (nm === 'Theos Tweak Build' && /make package FINALPACKAGE/.test(tx) && !/Smart Build/.test(tx));
  };

  window.__zname = function (list, fallback) {
    var i, m;
    function clean(s) { return String(s || '').replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[-.]+|[-.]+$/g, ''); }
    for (i = 0; i < list.length; i++) {
      if (/(^|\/)project\.yml$/i.test(list[i].path) && !list[i].binary) {
        m = /^name:\s*["']?([^\s"'#]+)/m.exec(list[i].content || '');
        if (m && clean(m[1])) return clean(m[1]);
      }
    }
    for (i = 0; i < list.length; i++) {
      if (/(^|\/)makefile$/i.test(list[i].path) && !list[i].binary) {
        m = /^(?:TWEAK_NAME|APPLICATION_NAME|TOOL_NAME|BUNDLE_NAME)\s*[:+?]?=\s*([^\s#]+)/m.exec(list[i].content || '');
        if (m && clean(m[1])) return clean(m[1]);
      }
    }
    for (i = 0; i < list.length; i++) {
      m = /(?:^|\/)([^\/]+)\.xcodeproj\//.exec(list[i].path);
      if (m && clean(m[1])) return clean(m[1]);
    }
    return clean(fallback);
  };
})();

/* Build từ link GitHub công khai: workflow nằm ở repo của bạn, checkout mã nguồn từ repo người khác */
(function () {
  var KEY = 'buildtram:settings:v1', WF = '.github/workflows/link-build.yml', DEST = 'buildtram-link';

  window.__zparse = function (u) {
    var m = /^\s*(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?(?:\/tree\/([A-Za-z0-9._-]+)[^?#]*)?\/?(?:[?#].*)?\s*$/.exec(u || '');
    return m ? { repo: m[1] + '/' + m[2], ref: m[3] || '' } : null;
  };

  window.__zlinkyaml = function (yaml, repo, ref) {
    return yaml.replace(/^name: .*$/m, 'name: Link Build').replace(
      /- uses: actions\/checkout@v4\n(        with:\n          submodules: recursive\n)?/g,
      '- uses: actions/checkout@v4\n        with:\n          repository: "' + repo + '"\n          ref: "' + ref +
      '"\n          submodules: recursive\n          persist-credentials: false\n');
  };

  // chọn workflow build của repo nguồn (null nếu không có cái nào ra .ipa/.deb/.apk)
  window.__zscore = function (tx) {
    if (!/^jobs\s*:/m.test(tx)) return 0;
    var sc = /xcodebuild|xcodegen|theos|make package|gradlew|gradle |flutter build|\bapk\b|\bipa\b|\.deb|ldid/i.test(tx) ? 3 : 0;
    return sc && /workflow_dispatch/.test(tx) ? sc + 1 : sc;
  };

  // biến workflow của repo nguồn thành workflow chạy ở repo trung gian:
  // chỉ chạy bằng tay (workflow_dispatch) và mọi actions/checkout lấy code từ repo nguồn
  window.__zadapt = function (yaml, repo, ref, callee) {
    var L = yaml.replace(/\r\n?/g, '\n').split('\n'), i, m, n = 0;
    function ind(t) { return /^(\s*)/.exec(t)[1].length; }
    var on = -1;
    for (i = 0; i < L.length; i++) if (/^["']?on["']?\s*:/.test(L[i])) { on = i; break; }
    if (on < 0 && !callee) return null;
    if (!callee) {
      var e = on + 1;
      while (e < L.length && (L[e].trim() === '' || /^\s/.test(L[e]) || /^#/.test(L[e]))) e++;
      var keep = ['on:', '  workflow_dispatch:'];
      if (!/^["']?on["']?\s*:\s*\S/.test(L[on])) {
        // giữ nguyên khối workflow_dispatch (kèm inputs) của repo; bỏ các trigger khác (push, pull_request...)
        for (var j = on + 1; j < e; j++) {
          if (/^\s+workflow_dispatch\s*:/.test(L[j])) {
            var ci = ind(L[j]), blk = [L[j].replace(/^\s+/, '  ')], sh = ci - 2;
            for (var k2 = j + 1; k2 < e; k2++) {
              if (L[k2].trim() !== '' && !/^\s*#/.test(L[k2]) && ind(L[k2]) <= ci) break;
              blk.push(L[k2].trim() === '' ? '' : (sh > 0 ? L[k2].slice(Math.min(sh, ind(L[k2]))) : L[k2]));
            }
            keep = ['on:'].concat(blk);
            break;
          }
        }
      }
      L.splice.apply(L, [on, e - on].concat(keep, ['']));
    }
    var hit = [];
    for (i = 0; i < L.length; i++) {
      m = /^(\s*)(-\s+)?uses:\s*["']?actions\/checkout@/.exec(L[i]);
      if (m) hit.push({ i: i, m: m });
    }
    for (var h = hit.length - 1; h >= 0; h--) {
      i = hit[h].i; m = hit[h].m;
      var dash, key, s0 = i;
      if (m[2]) { dash = m[1].length; key = m[1].length + m[2].length; }
      else {
        key = m[1].length; dash = -1;
        for (var j = i - 1; j >= 0; j--) {
          if (L[j].trim() !== '' && ind(L[j]) < key) { if (/^\s*-\s/.test(L[j])) { dash = ind(L[j]); s0 = j; } break; }
        }
        if (dash < 0) continue;
      }
      var e0 = i + 1;
      while (e0 < L.length && (L[e0].trim() === '' || ind(L[e0]) > dash)) e0++;
      var last = e0 - 1;
      while (last > s0 && L[last].trim() === '') last--;
      var w = -1;
      for (var k = s0; k <= last; k++) if (ind(L[k]) === key && /^\s*(-\s+)?with:\s*$/.test(L[k]) || (k === s0 && /^\s*-\s+with:\s*$/.test(L[k]))) { w = k; break; }
      var unit = 2;
      for (var u = 0; u < L.length; u++) if (/^ +\S/.test(L[u]) && !/^\s*#/.test(L[u])) { unit = ind(L[u]); break; }
      var pad = new Array(key + unit + 1).join(' ');
      var add = [pad + 'repository: "' + repo + '"', pad + 'ref: "' + ref + '"'];
      if (w < 0) {
        L.splice.apply(L, [last + 1, 0, new Array(key + 1).join(' ') + 'with:'].concat(add, [pad + 'persist-credentials: false']));
        n++; continue;
      }
      var we = w + 1;
      while (we <= last && (L[we].trim() === '' || ind(L[we]) > key)) we++;
      var skip = false, body = [];
      for (k = w + 1; k < we; k++) if (L[k].trim() !== '' && !/^\s*#/.test(L[k])) { pad = new Array(ind(L[k]) + 1).join(' '); add = [pad + 'repository: "' + repo + '"', pad + 'ref: "' + ref + '"']; break; }
      for (k = w + 1; k < we; k++) {
        if (/^\s*repository\s*:/.test(L[k])) skip = true;
        if (!/^\s*(ref|repository)\s*:/.test(L[k])) body.push(L[k]);
      }
      if (skip) continue;
      L.splice.apply(L, [w + 1, we - w - 1].concat(add, body));
      n++;
    }
    var y = L.join('\n').replace(/\bmacos-(11|12|13|14)\b/g, 'macos-15');
    if (!callee) y = /^name:/m.test(y) ? y.replace(/^name:.*$/m, 'name: Link Build') : 'name: Link Build\n' + y;
    return { yaml: y, n: n };
  };

  window.__zapi = function (token) {
    return async function (path, method, body, okStatus) {
      var h = { Accept: 'application/vnd.github+json' };
      if (token) h.Authorization = 'Bearer ' + token;
      var r = await fetch('https://api.github.com' + path, { method: method || 'GET', cache: 'no-store', headers: h,
        body: body ? JSON.stringify(body) : undefined });
      if (r.status === okStatus) return null;
      var j = r.status === 204 ? {} : await r.json().catch(function () { return {}; });
      if (!r.ok) throw Error(j.message || 'HTTP ' + r.status);
      return j;
    };
  };

  // đọc workflow của repo nguồn, chọn cái build, trả về yml đã chuyển + workflow con
  window.__zchoose = async function (api, repo, ref) {
    var wfs = null, all = {}, best = null, bs = 0, q;
    try { wfs = await api('/repos/' + repo + '/contents/.github/workflows?ref=' + encodeURIComponent(ref), 'GET', null, 404); } catch (e) { wfs = null; }
    await Promise.all((wfs || []).filter(function (w) { return /\.ya?ml$/i.test(w.name) && w.type === 'file'; }).map(async function (w) {
      try {
        var f = await api('/repos/' + repo + '/contents/' + w.path + '?ref=' + encodeURIComponent(ref));
        all[w.name] = decodeURIComponent(escape(atob(String(f.content).replace(/\s/g, ''))));
      } catch (e) {}
    }));
    function callees(tx, seen) {
      var re = /uses:\s*["']?\.\/\.github\/workflows\/([A-Za-z0-9._-]+\.ya?ml)/g, m, out = [];
      while ((m = re.exec(tx))) if (all[m[1]] && !seen[m[1]]) { seen[m[1]] = 1; out.push(m[1]); out = out.concat(callees(all[m[1]], seen)); }
      return out;
    }
    for (var nm in all) {
      var tx = all[nm];
      if (/workflow_call/.test(tx) && !/workflow_dispatch|^\s+push\s*:|pull_request|schedule/m.test(tx)) continue;
      var sc = window.__zscore(tx), cl = callees(tx, {});
      for (q = 0; q < cl.length; q++) sc += window.__zscore(all[cl[q]]) ? 2 : 0;
      if (sc > bs) { bs = sc; best = { name: nm, text: tx, callees: cl }; }
    }
    if (!best) return null;
    var ad = window.__zadapt(best.text, repo, ref);
    if (!ad) return null;
    var extra = [];
    for (q = 0; q < best.callees.length; q++) {
      var cy = window.__zadapt(all[best.callees[q]], repo, ref, true);
      extra.push({ path: '.github/workflows/' + best.callees[q], text: cy ? cy.yaml : all[best.callees[q]] });
    }
    return { name: best.name, yaml: ad.yaml, extra: extra, inputs: window.__zinputs(ad.yaml) };
  };

  // đọc danh sách input của workflow_dispatch
  window.__zinputs = function (yaml) {
    var L = yaml.split('\n'), i, out = [];
    function ind(t) { return /^(\s*)/.exec(t)[1].length; }
    var d = -1;
    for (i = 0; i < L.length; i++) if (/^\s+workflow_dispatch\s*:\s*$/.test(L[i])) { d = i; break; }
    if (d < 0) return out;
    var di = ind(L[d]), inp = -1;
    for (i = d + 1; i < L.length; i++) {
      if (L[i].trim() === '' || /^\s*#/.test(L[i])) continue;
      if (ind(L[i]) <= di) break;
      if (/^\s+inputs\s*:\s*$/.test(L[i])) { inp = i; break; }
    }
    if (inp < 0) return out;
    var ii = ind(L[inp]), ki = -1, cur = null;
    for (i = inp + 1; i < L.length; i++) {
      if (L[i].trim() === '' || /^\s*#/.test(L[i])) continue;
      var n = ind(L[i]);
      if (n <= ii) break;
      if (ki < 0) ki = n;
      var m;
      if (n === ki && (m = /^\s*["']?([A-Za-z0-9_-]+)["']?\s*:/.exec(L[i]))) {
        cur = { name: m[1], type: 'string', def: '', desc: '', options: [] }; out.push(cur);
      } else if (cur && n > ki) {
        if ((m = /^\s*type\s*:\s*["']?(\w+)/.exec(L[i]))) cur.type = m[1];
        else if ((m = /^\s*default\s*:\s*(.*?)\s*$/.exec(L[i]))) cur.def = m[1].replace(/^["']|["']$/g, '');
        else if ((m = /^\s*description\s*:\s*(.*?)\s*$/.exec(L[i]))) cur.desc = m[1].replace(/^["']|["']$/g, '');
        else if ((m = /^\s*-\s*["']?(.*?)["']?\s*$/.exec(L[i])) && n > ki + 1) cur.options.push(m[1]);
      }
    }
    return out;
  };

  window.__zlink = async function (url, target, say, extraIn) {
    var src = window.__zparse(url);
    if (!src) throw Error('Link không đúng. Ví dụ: https://github.com/tên/repo');
    var s = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (!s.token) throw Error('Chưa có token — kết nối GitHub ở tab Kết nối trước');
    async function api(path, method, body, okStatus) {
      var r = await fetch('https://api.github.com' + path, { method: method || 'GET', cache: 'no-store',
        headers: { Authorization: 'Bearer ' + s.token, Accept: 'application/vnd.github+json' },
        body: body ? JSON.stringify(body) : undefined });
      if (r.status === okStatus) return null;
      var j = r.status === 204 ? {} : await r.json().catch(function () { return {}; });
      if (!r.ok) throw Error(j.message || 'HTTP ' + r.status);
      return j;
    }
    function wait(ms) { return new Promise(function (z) { setTimeout(z, ms); }); }
    say('Đang kiểm tra repo nguồn…');
    var info = await api('/repos/' + src.repo);
    if (info.private) throw Error('Chỉ build được repo công khai');
    var me = await api('/user');
    var dest = me.login + '/' + DEST;
    var d = await api('/repos/' + dest, 'GET', null, 404);
    if (!d) {
      say('Đang tạo repo ' + DEST + '…');
      d = await api('/user/repos', 'POST', { name: DEST, private: false, auto_init: true });
      await wait(3000);
    }
    var ref = src.ref || info.default_branch, yml = null, own = false, wfs = null, extra = [];
    if (target === 'auto') {
      say('Đang đọc workflow của repo nguồn…');
      var ch = await window.__zchoose(api, src.repo, ref);
      if (ch) {
        yml = ch.yaml; own = true; extra = ch.extra;
        say('Dùng workflow của repo: ' + ch.name + (extra.length ? ' (+' + extra.length + ' workflow con)' : '')); await wait(800);
      }
      if (!own) { say('Repo không có workflow build → dùng mẫu của app'); await wait(800); }
    }
    var userIn = null;
    if (extraIn && typeof extraIn === 'object') { for (var kk in extraIn) { userIn = userIn || {}; userIn[kk] = extraIn[kk]; } extraIn = ''; }
    String(extraIn || '').split(/[,\n;]+/).forEach(function (p) {
      var m = /^\s*([A-Za-z0-9_-]+)\s*[=:]\s*(.*?)\s*$/.exec(p);
      if (m) { userIn = userIn || {}; userIn[m[1]] = m[2]; }
    });
    async function putFile(path, y) {
      var o = await api('/repos/' + dest + '/contents/' + path, 'GET', null, 404);
      await api('/repos/' + dest + '/contents/' + path, 'PUT', {
        message: 'Build ' + src.repo, sha: o ? o.sha : undefined, branch: d.default_branch,
        content: btoa(unescape(encodeURIComponent(y))) });
    }
    async function put(y) {
      var old = await api('/repos/' + dest + '/contents/' + WF, 'GET', null, 404);
      await api('/repos/' + dest + '/contents/' + WF, 'PUT', {
        message: 'Build ' + src.repo, sha: old ? old.sha : undefined, branch: d.default_branch,
        content: btoa(unescape(encodeURIComponent(y))) });
    }
    async function fire(isOwn) {
      var inputs = isOwn ? userIn : { target: target, scheme: '', rootless: s.rootless === false ? '0' : '1', extra_flags: '' };
      for (var i = 0; ; i++) {
        await wait(3000);
        try {
          await api('/repos/' + dest + '/actions/workflows/link-build.yml/dispatches', 'POST', isOwn ? (userIn ? { ref: d.default_branch, inputs: userIn } : { ref: d.default_branch }) : { ref: d.default_branch, inputs: inputs });
          return;
        } catch (e) { if (i >= 5) throw e; }
      }
    }
    say('Đang ghi workflow…');
    if (!yml) yml = window.__zlinkyaml(window.__zyaml(), src.repo, ref);
    for (var x = 0; x < extra.length; x++) await putFile(extra[x].path, extra[x].text);
    await put(yml);
    say('Đang gửi lệnh build…');
    try { await fire(own); }
    catch (e) {
      if (!own) throw e;
      say('Workflow của repo không chạy được (' + e.message + ') → dùng mẫu của app…');
      own = false;
      await put(window.__zlinkyaml(window.__zyaml(), src.repo, ref));
      await fire(false);
    }
    var wf = await api('/repos/' + dest + '/actions/workflows/link-build.yml');
    s.repo = dest; s.branch = d.default_branch; s.workflowId = String(wf.id); s.workflowFile = WF;
    localStorage.setItem(KEY, JSON.stringify(s));
    say('Đã gửi lệnh build. Đang tải lại trang — chuyển sang tab Build.');
    try { sessionStorage.setItem('zgo', 'build'); } catch (e) {}
    await wait(1500);
    location.reload();
  };

  // nội dung tab Link
  window.__zlinkui = function (el) {
    if (el.firstChild) return;
    el.innerHTML = '<h2 class="fs-subheading font-title text-text-white">Build bằng link</h2>' +
      '<p class="fs-small text-text-dark" style="margin:4px 0 14px">Dán link repo công khai, không cần tải code về.</p>' +
      '<label class="label">Link repo</label><input class="field mono w-full" style="font-size:16px" placeholder="https://github.com/tên/repo" autocapitalize="off" autocorrect="off" spellcheck="false">' +
      '<label class="label" style="display:block;margin-top:12px">Kiểu build</label><select class="field w-full" style="font-size:16px"><option value="auto">Tự động (ưu tiên yml của repo)</option><option value="theos">Theos (mẫu của app)</option><option value="ipa">IPA (mẫu của app)</option><option value="apk">APK (mẫu của app)</option></select>' +
      '<div data-opts style="margin-top:12px"></div>' +
      '<button type="button" class="btn btn-primary w-full" style="margin-top:14px;justify-content:center">Build</button>' +
      '<p class="fs-small" style="margin-top:10px;color:#ffcc80"></p>' +
      '<p class="fs-small text-text-dark" style="margin-top:6px">Repo trung gian buildtram-link là công khai. Chỉ cài bản build từ mã nguồn bạn tin.</p>';
    var inputs = el.querySelectorAll('input'), url = inputs[0], sel = el.querySelector('select'),
      opts = el.querySelector('[data-opts]'), freeBox = { style: {} }, free = { value: '' },
      b = el.querySelector('button'), note = el.querySelectorAll('p')[1];
    var controls = [], lastRepo = '', seq = 0;

    function row(inner) {
      var d = document.createElement('div');
      d.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;margin-top:8px;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:rgba(0,0,0,.25)';
      d.innerHTML = inner; return d;
    }
    function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

    function render(list) {
      opts.innerHTML = ''; controls = [];
      if (!list || !list.length) { freeBox.style.display = ''; return; }
      freeBox.style.display = 'none';
      var bools = list.filter(function (x) { return x.type === 'boolean'; });
      var h = document.createElement('label'); h.className = 'label'; h.style.display = 'block';
      h.textContent = 'Chọn phần cần build'; opts.appendChild(h);
      if (bools.length > 1) {
        var bar = document.createElement('div'); bar.style.cssText = 'display:flex;gap:8px;margin-top:6px';
        [['Bật hết', true], ['Tắt hết', false]].forEach(function (p) {
          var x = document.createElement('button'); x.type = 'button'; x.className = 'btn btn-ghost'; x.textContent = p[0];
          x.onclick = function () { controls.forEach(function (c) { if (c.type === 'boolean') c.el.checked = p[1]; }); };
          bar.appendChild(x);
        });
        opts.appendChild(bar);
      }
      list.forEach(function (x) {
        var label = '<span style="min-width:0"><span class="mono" style="font-size:.85rem;color:#fff;word-break:break-all">' + esc(x.name) + '</span>' +
          (x.desc ? '<br><span class="fs-small text-text-dark">' + esc(x.desc) + '</span>' : '') + '</span>';
        var r, c;
        if (x.type === 'boolean') {
          r = row(label + '<input type="checkbox" style="width:26px;height:26px;flex:none;accent-color:#c6ff3d"' + (/^(true|1|yes)$/i.test(x.def) ? ' checked' : '') + '>');
          c = { name: x.name, type: 'boolean', el: r.querySelector('input') };
        } else if (x.type === 'choice' && x.options.length) {
          r = row(label + '<select class="field" style="font-size:16px;max-width:55%">' + x.options.map(function (o) { return '<option' + (o === x.def ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>');
          c = { name: x.name, type: 'choice', el: r.querySelector('select') };
        } else {
          r = row(label + '<input class="field mono" style="font-size:16px;max-width:50%" value="' + esc(x.def) + '" autocapitalize="off" autocorrect="off" spellcheck="false">');
          c = { name: x.name, type: 'string', el: r.querySelector('input'), def: x.def };
        }
        controls.push(c); opts.appendChild(r);
      });
    }

    async function peek() {
      var src = window.__zparse(url.value);
      if (!src || sel.value !== 'auto') { seq++; lastRepo = ''; render(null); if (!src) note.textContent = ''; return; }
      if (src.repo === lastRepo) return;
      lastRepo = src.repo;
      var my = ++seq;
      note.textContent = 'Đang đọc workflow của ' + src.repo + '…';
      try {
        var s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e2) {}
        var api = window.__zapi(s.token);
        var info = await api('/repos/' + src.repo);
        var ch = await window.__zchoose(api, src.repo, src.ref || info.default_branch);
        if (my !== seq) return;
        if (!ch) { render(null); note.textContent = 'Repo không có workflow build — sẽ dùng mẫu của app.'; return; }
        render(ch.inputs);
        note.textContent = 'Workflow: ' + ch.name + (ch.inputs.length ? ' · ' + ch.inputs.length + ' lựa chọn' : ' · không có lựa chọn');
      } catch (e) { if (my === seq) { lastRepo = ''; render(null); note.textContent = ''; } }
    }
    url.addEventListener('change', peek);
    url.addEventListener('blur', peek);
    url.addEventListener('paste', function () { setTimeout(peek, 50); });
    sel.addEventListener('change', function () { lastRepo = ''; if (sel.value === 'auto') peek(); else { render(null); note.textContent = ''; } });

    b.onclick = async function () {
      b.disabled = true;
      try {
        var o = {}, any = false;
        controls.forEach(function (c) {
          var v = c.type === 'boolean' ? (c.el.checked ? 'true' : 'false') : c.el.value;
          if (c.type === 'string' && v === '' && !c.def) return;
          o[c.name] = v; any = true;
        });
        String(free.value || '').split(/[,\n;]+/).forEach(function (p) {
          var m = /^\s*([A-Za-z0-9_-]+)\s*[=:]\s*(.*?)\s*$/.exec(p);
          if (m) { o[m[1]] = m[2]; any = true; }
        });
        await window.__zlink(url.value, sel.value, function (m) { note.textContent = m; }, any ? o : '');
      } catch (e) { note.textContent = 'Lỗi: ' + e.message; b.disabled = false; }
    };
  };
})();
