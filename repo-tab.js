/* Build Trạm — tab "Repo Sileo": tạo repo Cydia/Sileo trên GitHub Pages, tải .deb lên, tự kiểm tra link */
(function () {
  var KEY = 'buildtram:settings:v1', RKEY = 'buildtram:repo:v1';
  var enc = new TextEncoder(), dec = new TextDecoder('utf-8');
  var T = (window.__zrepo = {}); // xuất hàm thuần để kiểm thử

  /* ---------- tiện ích ---------- */
  function ascii(u8, p, n) { var s = ''; for (var i = p; i < p + n && i < u8.length; i++) s += String.fromCharCode(u8[i]); return s; }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hex(buf) { var u = new Uint8Array(buf), s = ''; for (var i = 0; i < u.length; i++) s += (u[i] < 16 ? '0' : '') + u[i].toString(16); return s; }
  function b64(bytes) {
    if (typeof bytes === 'string') bytes = enc.encode(bytes);
    var s = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(s);
  }
  function fmtSize(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function wait(ms) { return new Promise(function (z) { setTimeout(z, ms); }); }

  /* ---------- MD5 ---------- */
  var MK = [], MS = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  for (var mi = 0; mi < 64; mi++) MK[mi] = Math.floor(Math.abs(Math.sin(mi + 1)) * 4294967296) | 0;
  T.md5 = function (u8) {
    var a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476, M = new Int32Array(16);
    function block(buf, off) {
      var j, i, A = a0, B = b0, C = c0, D = d0, F, g;
      for (j = 0; j < 16; j++) M[j] = buf[off + 4 * j] | (buf[off + 4 * j + 1] << 8) | (buf[off + 4 * j + 2] << 16) | (buf[off + 4 * j + 3] << 24);
      for (i = 0; i < 64; i++) {
        if (i < 16) { F = (B & C) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) & 15; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) & 15; }
        else { F = C ^ (B | ~D); g = (7 * i) & 15; }
        F = (F + A + MK[i] + M[g]) | 0; A = D; D = C; C = B;
        B = (B + ((F << MS[i]) | (F >>> (32 - MS[i])))) | 0;
      }
      a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
    }
    var len = u8.length, full = len - (len % 64), i2;
    for (i2 = 0; i2 < full; i2 += 64) block(u8, i2);
    var rest = len - full, tl = rest < 56 ? 64 : 128, tail = new Uint8Array(tl);
    tail.set(u8.subarray(full)); tail[rest] = 0x80;
    var bits = len * 8;
    for (i2 = 0; i2 < 8; i2++) tail[tl - 8 + i2] = Math.floor(bits / Math.pow(2, 8 * i2)) & 255;
    for (i2 = 0; i2 < tl; i2 += 64) block(tail, i2);
    var o = new Uint8Array(16), v = [a0, b0, c0, d0];
    for (i2 = 0; i2 < 16; i2++) o[i2] = (v[i2 >> 2] >>> (8 * (i2 & 3))) & 255;
    return hex(o);
  };

  async function digest(algo, u8) { return hex(await crypto.subtle.digest(algo, u8)); }
  async function pipe(Cls, fmt, u8) {
    var s = new Cls(fmt), w = s.writable.getWriter();
    w.write(u8).catch(function () {}); w.close().catch(function () {});
    return new Uint8Array(await new Response(s.readable).arrayBuffer());
  }
  T.gunzip = function (u8) { return pipe(DecompressionStream, 'gzip', u8); };
  T.gzip = function (u8) { return pipe(CompressionStream, 'gzip', u8); };

  /* ---------- LZMA / XZ (để đọc control.tar.xz / .lzma trong .deb) ---------- */
  function fill(n) { var a = new Uint16Array(n); a.fill(1024); return a; }
  function LenC() { return { c: fill(2), low: fill(128), mid: fill(128), high: fill(256) }; }
  function Lz() { this.out = new Uint8Array(1 << 16); this.n = 0; this.lc = 3; this.lp = 0; this.pb = 2; this.resetState(); }
  Lz.prototype.put = function (b) {
    if (this.n === this.out.length) { var o = new Uint8Array(this.out.length * 2); o.set(this.out); this.out = o; }
    this.out[this.n++] = b;
  };
  Lz.prototype.setProps = function (d) {
    this.lc = d % 9; d = (d / 9) | 0; this.lp = d % 5; this.pb = (d / 5) | 0; this.resetState();
  };
  Lz.prototype.resetState = function () {
    this.lit = fill(0x300 << (this.lc + this.lp));
    this.isMatch = fill(192); this.isRep = fill(12); this.isRepG0 = fill(12); this.isRepG1 = fill(12); this.isRepG2 = fill(12);
    this.isRep0Long = fill(192); this.posSlot = fill(256); this.specPos = fill(115); this.align = fill(16);
    this.lenC = LenC(); this.repC = LenC(); this.state = 0; this.rep = [0, 0, 0, 0];
  };
  // giải mã tới khi đủ `target` byte (hoặc gặp dấu kết thúc). Trả về vị trí đọc.
  Lz.prototype.chunk = function (src, p, target) {
    var self = this, code = 0, range = 4294967295, i;
    if (src[p] !== 0) throw Error('lzma');
    p++;
    for (i = 0; i < 4; i++) code = code * 256 + src[p++];
    function norm() { if (range < 16777216) { range *= 256; code = code * 256 + (src[p++] || 0); } }
    function bit(a, k) {
      var pr = a[k], bound = (range >>> 11) * pr, b;
      if (code < bound) { range = bound; a[k] = pr + ((2048 - pr) >> 5); b = 0; }
      else { range -= bound; code -= bound; a[k] = pr - (pr >> 5); b = 1; }
      norm(); return b;
    }
    function tree(a, base, n) { var m = 1, k; for (k = 0; k < n; k++) m = (m << 1) | bit(a, base + m); return m - (1 << n); }
    function rtree(a, base, n) { var m = 1, s = 0, k, b; for (k = 0; k < n; k++) { b = bit(a, base + m); m = (m << 1) + b; s |= b << k; } return s; }
    function len(c, ps) {
      if (!bit(c.c, 0)) return tree(c.low, ps << 3, 3);
      if (!bit(c.c, 1)) return 8 + tree(c.mid, ps << 3, 3);
      return 16 + tree(c.high, 0, 8);
    }
    function dist(l) {
      var slot = tree(self.posSlot, (l > 3 ? 3 : l) << 6, 6), nb, d, x, k, b;
      if (slot < 4) return slot;
      nb = (slot >> 1) - 1; d = (2 | (slot & 1)) * Math.pow(2, nb);
      if (slot < 14) return d + rtree(self.specPos, d - slot, nb);
      x = 0;
      for (k = 0; k < nb - 4; k++) {
        range = range >>> 1;
        if (code >= range) { code -= range; b = 1; } else b = 0;
        norm(); x = x * 2 + b;
      }
      return d + x * 16 + rtree(self.align, 0, 4);
    }
    var pbMask = (1 << this.pb) - 1, lpMask = (1 << this.lp) - 1, r = this.rep;
    while (this.n < target) {
      if (p > src.length + 8) throw Error('lzma-eof');
      var pos = this.n, ps = pos & pbMask, st = this.state, l;
      if (!bit(this.isMatch, (st << 4) + ps)) {
        var prev = pos ? this.out[pos - 1] : 0, base = 0x300 * (((pos & lpMask) << this.lc) + (prev >> (8 - this.lc))), sym = 1;
        if (st >= 7) {
          var mb = this.out[pos - r[0] - 1], mbit, b;
          do { mbit = (mb >> 7) & 1; mb <<= 1; b = bit(this.lit, base + ((1 + mbit) << 8) + sym); sym = (sym << 1) | b; if (mbit !== b) break; } while (sym < 0x100);
        }
        while (sym < 0x100) sym = (sym << 1) | bit(this.lit, base + sym);
        this.put(sym & 255); this.state = st < 4 ? 0 : (st < 10 ? st - 3 : st - 6);
        continue;
      }
      if (!bit(this.isRep, st)) {
        r[3] = r[2]; r[2] = r[1]; r[1] = r[0];
        l = len(this.lenC, ps); this.state = st < 7 ? 7 : 10;
        r[0] = dist(l);
        if (r[0] === 4294967295) return p;
      } else {
        if (!bit(this.isRepG0, st)) {
          if (!bit(this.isRep0Long, (st << 4) + ps)) { this.state = st < 7 ? 9 : 11; this.put(this.out[pos - r[0] - 1]); continue; }
        } else {
          var d;
          if (!bit(this.isRepG1, st)) d = r[1];
          else { if (!bit(this.isRepG2, st)) d = r[2]; else { d = r[3]; r[3] = r[2]; } r[2] = r[1]; }
          r[1] = r[0]; r[0] = d;
        }
        l = len(this.repC, ps); this.state = st < 7 ? 8 : 11;
      }
      l += 2;
      for (i = 0; i < l; i++) { var q = this.n - r[0] - 1; if (q < 0) throw Error('lzma-dist'); this.put(this.out[q]); }
    }
    return p;
  };
  T.lzmaAlone = function (u8) {
    var z = new Lz(), size = 0, i;
    z.setProps(u8[0]);
    for (i = 12; i >= 5; i--) size = size * 256 + u8[i];
    z.chunk(u8, 13, size >= 4294967295 * 256 ? Infinity : size);
    return z.out.subarray(0, z.n);
  };
  T.xz = function (u8) {
    if (u8[0] !== 0xFD || u8[1] !== 0x37 || u8[2] !== 0x7A) throw Error('xz');
    var p = 12, hs = (u8[p] + 1) * 4, fl = u8[p + 1], q = p + 2;
    function vint() { var v = 0, s = 0, b; do { b = u8[q++]; v += (b & 127) * Math.pow(2, s); s += 7; } while (b & 128); return v; }
    if (fl & 0x40) vint();
    if (fl & 0x80) vint();
    var nf = (fl & 3) + 1, id, k;
    for (k = 0; k < nf; k++) { id = vint(); q += vint(); }
    if (id !== 0x21) throw Error('xz-filter');
    p += hs;
    var z = new Lz();
    for (;;) {
      var c = u8[p++];
      if (c === 0) break;
      if (c === 1 || c === 2) {
        var sz = (u8[p] * 256 + u8[p + 1]) + 1; p += 2;
        for (k = 0; k < sz; k++) z.put(u8[p + k]);
        p += sz; continue;
      }
      if (c < 0x80) throw Error('lzma2');
      var un = ((c & 31) * 65536) + u8[p] * 256 + u8[p + 1] + 1; p += 2;
      var pk = u8[p] * 256 + u8[p + 1] + 1; p += 2;
      var mode = (c >> 5) & 3;
      if (mode >= 2) z.setProps(u8[p++]); else if (mode === 1) z.resetState();
      z.chunk(u8, p, z.n + un); p += pk;
    }
    return z.out.subarray(0, z.n);
  };

  /* ---------- .deb ---------- */
  T.ar = function (u8) {
    if (ascii(u8, 0, 8) !== '!<arch>\n') throw Error('Không phải file .deb (thiếu chữ ký ar)');
    var p = 8, out = [];
    while (p + 60 <= u8.length) {
      var name = ascii(u8, p, 16).trim().replace(/\/$/, ''), size = parseInt(ascii(u8, p + 48, 10).trim(), 10);
      if (isNaN(size)) break;
      p += 60; out.push({ name: name, start: p, size: size }); p += size + (size & 1);
    }
    return out;
  };
  T.tarFind = function (u8, names) {
    var p = 0;
    while (p + 512 <= u8.length) {
      var name = ascii(u8, p, 100).replace(/\0[\s\S]*$/, '');
      if (!name) break;
      var size = parseInt(ascii(u8, p + 124, 12).replace(/\0[\s\S]*$/, '').trim(), 8) || 0;
      p += 512;
      if (names.indexOf(name) >= 0) return u8.subarray(p, p + size);
      p += Math.ceil(size / 512) * 512;
    }
    return null;
  };
  async function unpack(name, raw) {
    if (/\.gz$/.test(name)) return T.gunzip(raw);
    if (/\.xz$/.test(name)) return T.xz(raw);
    if (/\.lzma$/.test(name)) return T.lzmaAlone(raw);
    if (/\.tar$/.test(name)) return raw;
    throw Error('Nén ' + name.replace(/^control\.tar/, '') + ' chưa đọc được');
  }
  T.parseControl = function (t) {
    var out = [], cur = null;
    t.split(/\r?\n/).forEach(function (l) {
      if (/^\s/.test(l) && cur) cur[1] += '\n' + l;
      else if (l.trim() !== '') { var i = l.indexOf(':'); if (i > 0) { cur = [l.slice(0, i), l.slice(i + 1).trim()]; out.push(cur); } }
    });
    return out;
  };
  function getF(fields, k) {
    for (var i = 0; i < fields.length; i++) if (fields[i][0].toLowerCase() === k.toLowerCase()) return fields[i][1];
    return '';
  }
  T.getF = getF;
  T.debFields = async function (u8) {
    var files = T.ar(u8), c = null, i;
    for (i = 0; i < files.length; i++) if (/^control\.tar/.test(files[i].name)) { c = files[i]; break; }
    if (!c) throw Error('Không thấy control trong .deb');
    var tar = await unpack(c.name, u8.subarray(c.start, c.start + c.size));
    var ctl = T.tarFind(tar, ['./control', 'control']);
    if (!ctl) throw Error('Không thấy file control');
    return T.parseControl(dec.decode(ctl));
  };
  function guessFields(fname) {
    var m = /^(.+?)_(.+?)_([^_]+)\.deb$/i.exec(fname), base = fname.replace(/\.deb$/i, '');
    return [['Package', m ? m[1] : base], ['Version', m ? m[2] : '1.0'], ['Architecture', m ? m[3] : 'iphoneos-arm'],
      ['Maintainer', 'Unknown'], ['Description', m ? m[1] : base]];
  }

  /* ---------- Packages / Release / index ---------- */
  T.stanza = function (d) {
    var f = d.fields.filter(function (x) { return !/^(Filename|Size|MD5sum|SHA1|SHA256|SHA512|Name|Section)$/i.test(x[0]); });
    f.push(['Name', d.name], ['Section', d.section], ['Filename', './debs/' + d.file], ['Size', String(d.size)],
      ['MD5sum', d.md5], ['SHA1', d.sha1], ['SHA256', d.sha256]);
    return f.map(function (x) { return x[0] + ': ' + x[1]; }).join('\n');
  };
  T.packages = function (cfg) { return cfg.debs.length ? cfg.debs.map(T.stanza).join('\n\n') + '\n' : ''; };
  T.release = function (cfg) {
    var arch = ['iphoneos-arm', 'iphoneos-arm64'];
    cfg.debs.forEach(function (d) { if (d.arch && arch.indexOf(d.arch) < 0 && d.arch !== 'all') arch.push(d.arch); });
    var t = cfg.title || 'Repo';
    return 'Origin: ' + t + '\nLabel: ' + t + '\nSuite: stable\nVersion: 1.0\nCodename: ios\nArchitectures: ' + arch.join(' ') +
      '\nComponents: main\nDescription: ' + (cfg.desc || t).replace(/\n/g, ' ') + '\n';
  };
  T.indexHtml = function (cfg, base) {
    var secs = {}, names = [];
    cfg.debs.forEach(function (d) { var s = d.section || 'Tweaks'; if (!secs[s]) { secs[s] = []; names.push(s); } secs[s].push(d); });
    names.sort();
    var list = names.map(function (s) {
      return '<h2>' + esc(s) + '</h2>' + secs[s].map(function (d) {
        return '<div class="p"><b>' + esc(d.name) + '</b> <span>' + esc(d.version) + '</span><br><small>' + esc(d.desc || d.package) + '</small></div>';
      }).join('');
    }).join('') || '<p>Chưa có gói nào.</p>';
    return '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc(cfg.title) + '</title><style>body{margin:0;background:#0b0d10;color:#e8eaed;font:16px/1.5 -apple-system,system-ui,sans-serif;padding:24px 16px}' +
      '.w{max-width:560px;margin:0 auto}h1{margin:0 0 4px}h2{margin:22px 0 8px;font-size:1rem;color:#c6ff3d}.p{padding:12px 14px;margin:8px 0;background:#15181d;border:1px solid #262b33;border-radius:12px}' +
      '.p span{color:#8b93a1;font-size:.85rem}small{color:#8b93a1}a.b{display:inline-block;margin:10px 8px 0 0;padding:10px 16px;border-radius:12px;background:#c6ff3d;color:#10150a;font-weight:700;text-decoration:none}' +
      'a.g{background:#1b1f26;color:#e8eaed}code{display:block;margin-top:10px;padding:10px;background:#15181d;border-radius:10px;word-break:break-all;font-size:.85rem}</style></head><body><div class="w">' +
      '<h1>' + esc(cfg.title) + '</h1><p style="color:#8b93a1">' + esc(cfg.desc || '') + '</p>' +
      '<a class="b" href="sileo://source/' + esc(base) + '">Thêm vào Sileo</a><a class="b g" href="cydia://url/https://cydia.saurik.com/api/share#?source=' + esc(base) + '">Thêm vào Cydia</a>' +
      '<code>' + esc(base) + '</code>' + list + '</div></body></html>';
  };

  /* ---------- GitHub ---------- */
  function settings() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  function mine() { try { return JSON.parse(localStorage.getItem(RKEY) || '{}'); } catch (e) { return {}; } }
  function saveMine(o) { try { localStorage.setItem(RKEY, JSON.stringify(o)); } catch (e) {} }

  T.commit = async function (api, repo, branch, files, msg) {
    for (var attempt = 0; attempt < 2; attempt++) {
      var ref = await api('/repos/' + repo + '/git/ref/heads/' + branch);
      var cm = await api('/repos/' + repo + '/git/commits/' + ref.object.sha), tree = [], i;
      for (i = 0; i < files.length; i++) {
        var f = files[i];
        if (f.content === null) { tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null }); continue; }
        var bl = await api('/repos/' + repo + '/git/blobs', 'POST', { content: b64(f.content), encoding: 'base64' });
        tree.push({ path: f.path, mode: '100644', type: 'blob', sha: bl.sha });
      }
      var nt = await api('/repos/' + repo + '/git/trees', 'POST', { base_tree: cm.tree.sha, tree: tree });
      var nc = await api('/repos/' + repo + '/git/commits', 'POST', { message: msg, tree: nt.sha, parents: [ref.object.sha] });
      try { await api('/repos/' + repo + '/git/refs/heads/' + branch, 'PATCH', { sha: nc.sha }); return; }
      catch (e) { if (attempt) throw e; }
    }
  };

  // kiểm tra link repo
  T.check = async function (base, cfg, onStep) {
    var res = [], n = cfg.debs.length;
    async function get(path, method) {
      var r = await fetch(base + path + '?t=' + Date.now(), { cache: 'no-store', method: method || 'GET' });
      return r;
    }
    async function step(label, fn) {
      var o = { label: label, ok: false, note: '' };
      res.push(o);
      try { var v = await fn(); o.ok = v === true || v === undefined; if (typeof v === 'string') o.note = v; } catch (e) { o.note = e.message || 'lỗi mạng'; }
      if (onStep) onStep(res.slice());
    }
    await step('Trang web mở được', async function () { var r = await get(''); if (!r.ok) throw Error('HTTP ' + r.status); });
    await step('File Release hợp lệ', async function () {
      var r = await get('Release'); if (!r.ok) throw Error('HTTP ' + r.status);
      var t = await r.text(); if (!/^(Origin|Label|Codename|Suite):/m.test(t) || !/^Architectures:/m.test(t)) throw Error('nội dung Release sai');
    });
    await step('File Packages hợp lệ (' + n + ' gói)', async function () {
      var r = await get('Packages'); if (!r.ok) throw Error('HTTP ' + r.status);
      var t = await r.text(), c = (t.match(/^Package:/mg) || []).length;
      if (c !== n) throw Error('có ' + c + ' gói, cần ' + n);
    });
    await step('File Packages.gz', async function () { var r = await get('Packages.gz'); if (!r.ok) throw Error('HTTP ' + r.status); });
    for (var i = 0; i < cfg.debs.length; i++) {
      var d = cfg.debs[i];
      await step('Tải được ' + d.file, async function () { var r = await get('debs/' + encodeURIComponent(d.file), 'HEAD'); if (!r.ok) throw Error('HTTP ' + r.status); });
    }
    return res;
  };

  /* ---------- giao diện ---------- */
  var S = { repoName: mine().name || '', repo: '', branch: 'main', base: '', cfg: null, busy: false, msg: '', checks: [], loaded: false };
  var root = null;

  function say(m) { S.msg = m; var p = root && root.querySelector('[data-msg]'); if (p) p.textContent = m; }
  function apiOf() { var s = settings(); if (!s.token) throw Error('Chưa có token — kết nối GitHub ở tab Kết nối trước'); return window.__zapi(s.token); }
  function row(inner) { return '<div style="padding:12px;margin-top:10px;border:1px solid rgba(255,255,255,.12);border-radius:14px;background:rgba(0,0,0,.25)">' + inner + '</div>'; }
  var IN = 'class="field mono w-full" style="font-size:16px" autocapitalize="off" autocorrect="off" spellcheck="false"';

  function draw() {
    if (!root) return;
    var h = '<h2 class="fs-subheading font-title text-text-white">Repo Sileo / Cydia</h2>' +
      '<p class="fs-small text-text-dark" style="margin:4px 0 12px">Tạo repo cho máy jailbreak: chọn file .deb là tải lên, app tự tạo Packages, Release và trang web.</p>';
    if (!S.cfg) {
      h += '<label class="label">Tên repo trên GitHub</label><input data-name ' + IN + ' placeholder="vd: my-repo" value="' + esc(S.repoName) + '">' +
        '<button type="button" data-open class="btn btn-primary w-full" style="margin-top:12px;justify-content:center"' + (S.busy ? ' disabled' : '') + '>Tạo / mở repo</button>';
    } else {
      var c = S.cfg, secs = {};
      c.debs.forEach(function (d) { secs[d.section] = 1; });
      ['Tweaks', 'Themes', 'Utilities', 'Games'].forEach(function (s) { secs[s] = 1; });
      h += row('<div class="fs-small text-text-dark">Link repo (thêm vào Sileo)</div>' +
        '<div class="mono" style="word-break:break-all;color:#c6ff3d;margin:4px 0 10px">' + esc(S.base) + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" data-copy class="btn btn-ghost">Sao chép</button>' +
        '<a class="btn btn-primary" href="sileo://source/' + esc(S.base) + '">Thêm vào Sileo</a>' +
        '<a class="btn btn-ghost" href="' + esc(S.base) + '" target="_blank" rel="noopener">Mở trang</a>' +
        '<button type="button" data-check class="btn btn-ghost">Kiểm tra link</button></div>' +
        '<div data-checks style="margin-top:10px">' + S.checks.map(function (x) {
          return '<div class="fs-small" style="color:' + (x.ok ? '#8ef0a5' : (x.pending ? '#ffcc80' : '#ff8a8a')) + '">' + (x.ok ? '✓ ' : (x.pending ? '… ' : '✗ ')) + esc(x.label) + (x.note ? ' — ' + esc(x.note) : '') + '</div>';
        }).join('') + '</div>');
      h += row('<label class="label">Tên repo hiển thị</label><input data-title ' + IN + ' value="' + esc(c.title) + '">' +
        '<label class="label" style="display:block;margin-top:10px">Mô tả</label><input data-desc ' + IN + ' value="' + esc(c.desc) + '">' +
        '<button type="button" data-saveinfo class="btn btn-ghost" style="margin-top:10px">Lưu thông tin</button>');
      h += row('<div class="fs-small text-text-dark" style="margin-bottom:8px">Chọn file .deb là tải lên ngay (chọn được nhiều file).</div>' +
        '<input data-deb type="file" accept=".deb" multiple style="display:none">' +
        '<button type="button" data-pick class="btn btn-primary w-full" style="justify-content:center"' + (S.busy ? ' disabled' : '') + '>Chọn file .deb để tải lên</button>');
      h += '<datalist id="zsecs">' + Object.keys(secs).sort().map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist>';
      h += '<label class="label" style="display:block;margin-top:16px">Gói trong repo (' + c.debs.length + ')</label>';
      if (!c.debs.length) h += '<p class="fs-small text-text-dark">Chưa có gói nào.</p>';
      c.debs.forEach(function (d, i) {
        h += row('<div data-card="' + i + '"><label class="label">Tên gói</label><input data-n ' + IN + ' value="' + esc(d.name) + '">' +
          '<label class="label" style="display:block;margin-top:8px">Mục (Section)</label><input data-s list="zsecs" ' + IN + ' value="' + esc(d.section) + '">' +
          '<div class="fs-small text-text-dark mono" style="margin-top:6px;word-break:break-all">' + esc(d.package) + ' · ' + esc(d.version) + ' · ' + esc(d.arch) + ' · ' + fmtSize(d.size) + '</div>' +
          '<div style="display:flex;gap:8px;margin-top:10px"><button type="button" data-save class="btn btn-ghost">Lưu</button>' +
          '<button type="button" data-del class="btn btn-ghost">Xoá</button></div></div>');
      });
      h += row('<div class="fs-small text-text-dark" style="margin-bottom:8px">Giao diện trang web repo (index.html)' + (c.customHtml ? ' — đang dùng file của bạn' : ' — đang dùng mặc định') + '</div>' +
        '<input data-html type="file" accept=".html,.htm,text/html" style="display:none">' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" data-pickhtml class="btn btn-ghost">Tải giao diện .html</button>' +
        (c.customHtml ? '<button type="button" data-defhtml class="btn btn-ghost">Dùng mặc định</button>' : '') + '</div>');
    }
    h += '<p data-msg class="fs-small" style="margin-top:12px;color:#ffcc80">' + esc(S.msg) + '</p>';
    root.innerHTML = h;
    wire();
  }

  function q(sel) { return root.querySelector(sel); }
  function wire() {
    var o = q('[data-open]');
    if (o) o.onclick = function () {
      var v = q('[data-name]').value.trim().replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[-.]+|[-.]+$/g, '');
      if (!v) { say('Nhập tên repo'); return; }
      S.repoName = v; saveMine({ name: v }); run(function () { return openRepo(true); });
    };
    if (!S.cfg) return;
    q('[data-copy]').onclick = function () {
      var done = function () { say('Đã sao chép link'); };
      try { navigator.clipboard.writeText(S.base).then(done, done); } catch (e) { done(); }
    };
    q('[data-check]').onclick = function () { run(function () { return verify(false); }); };
    q('[data-saveinfo]').onclick = function () {
      S.cfg.title = q('[data-title]').value.trim() || S.repoName; S.cfg.desc = q('[data-desc]').value.trim();
      run(function () { return publish([], 'Cập nhật thông tin repo'); });
    };
    var inp = q('[data-deb]');
    q('[data-pick]').onclick = function () { inp.click(); };
    inp.onchange = function () { var fs = Array.prototype.slice.call(inp.files || []); inp.value = ''; if (fs.length) run(function () { return addDebs(fs); }); };
    var hi = q('[data-html]');
    q('[data-pickhtml]').onclick = function () { hi.click(); };
    hi.onchange = function () {
      var f = hi.files && hi.files[0]; hi.value = '';
      if (f) run(async function () { S.cfg.customHtml = true; S.cfg.html = await f.text(); await publish([], 'Cập nhật giao diện web'); });
    };
    var dh = q('[data-defhtml]');
    if (dh) dh.onclick = function () { run(function () { S.cfg.customHtml = false; S.cfg.html = ''; return publish([], 'Dùng giao diện mặc định'); }); };
    Array.prototype.forEach.call(root.querySelectorAll('[data-card]'), function (card) {
      var i = +card.getAttribute('data-card');
      card.querySelector('[data-save]').onclick = function () {
        var d = S.cfg.debs[i];
        d.name = card.querySelector('[data-n]').value.trim() || d.package;
        d.section = card.querySelector('[data-s]').value.trim() || 'Tweaks';
        run(function () { return publish([], 'Sửa ' + d.name); });
      };
      card.querySelector('[data-del]').onclick = function () {
        var d = S.cfg.debs[i];
        if (!window.confirm('Xoá ' + d.name + ' khỏi repo?')) return;
        run(function () { S.cfg.debs.splice(i, 1); return publish([{ path: 'debs/' + d.file, content: null }], 'Xoá ' + d.name); });
      };
    });
  }

  async function run(fn) {
    if (S.busy) return;
    S.busy = true; draw();
    try { await fn(); } catch (e) { S.msg = 'Lỗi: ' + (e && e.message ? e.message : e); }
    S.busy = false; draw();
  }

  async function openRepo(create) {
    var api = apiOf(), me = await api('/user'), repo = me.login + '/' + S.repoName, info;
    say('Đang kiểm tra repo…');
    info = await api('/repos/' + repo, 'GET', null, 404);
    if (!info) {
      if (!create) throw Error('Chưa có repo ' + repo);
      say('Đang tạo repo ' + repo + '…');
      info = await api('/user/repos', 'POST', { name: S.repoName, private: false, auto_init: true, description: 'Repo Cydia/Sileo' });
      await wait(2500);
    }
    if (info.private) throw Error('Repo phải công khai để dùng GitHub Pages miễn phí');
    S.repo = repo; S.branch = info.default_branch || 'main';
    var cur = await api('/repos/' + repo + '/contents/buildtram-repo.json?ref=' + S.branch, 'GET', null, 404), isNew = !cur;
    S.cfg = { title: S.repoName, desc: 'Repo Cydia/Sileo', customHtml: false, html: '', debs: [] };
    if (cur) { try { S.cfg = JSON.parse(decodeURIComponent(escape(atob(String(cur.content).replace(/\s/g, ''))))); S.cfg.debs = S.cfg.debs || []; } catch (e) {} }
    say('Đang bật GitHub Pages…');
    try { await api('/repos/' + repo + '/pages', 'POST', { source: { branch: S.branch, path: '/' } }); }
    catch (e) { if (!/already|exist|409|enabled/i.test(e.message)) { /* không chặn: có thể đã bật */ } }
    var pg = null;
    try { pg = await api('/repos/' + repo + '/pages'); } catch (e) {}
    S.base = ((pg && pg.html_url) || ('https://' + me.login + '.github.io/' + S.repoName + '/')).replace(/\/?$/, '/');
    if (isNew) await publish([], 'Khởi tạo repo Sileo');
    S.loaded = true;
    say(isNew ? 'Đã tạo repo. Trang web có thể mất 1–2 phút mới mở được.' : 'Đã mở repo ' + repo);
    if (isNew) verify(true);
  }

  // ghi Packages, Release, index... + file thêm vào 1 commit
  async function publish(extra, msg) {
    var api = apiOf(), c = S.cfg, pk = T.packages(c), files = extra.slice();
    say('Đang ghi repo…');
    files.push({ path: 'buildtram-repo.json', content: JSON.stringify(c) });
    files.push({ path: 'Packages', content: pk });
    files.push({ path: 'Release', content: T.release(c) });
    if (typeof CompressionStream !== 'undefined') files.push({ path: 'Packages.gz', content: await T.gzip(enc.encode(pk)) });
    files.push({ path: 'index.html', content: c.customHtml && c.html ? c.html : T.indexHtml(c, S.base) });
    files.push({ path: '.nojekyll', content: '' });
    await T.commit(api, S.repo, S.branch, files, msg);
    say('Đã cập nhật repo.');
  }

  async function addDebs(list) {
    for (var i = 0; i < list.length; i++) {
      var f = list[i], tag = '(' + (i + 1) + '/' + list.length + ') ';
      if (!/\.deb$/i.test(f.name)) { S.msg = 'Bỏ qua ' + f.name + ' (không phải .deb)'; continue; }
      say(tag + 'Đang đọc ' + f.name + '…');
      var u8 = new Uint8Array(await f.arrayBuffer()), fields, guessed = false;
      try { fields = await T.debFields(u8); } catch (e) { fields = guessFields(f.name); guessed = true; }
      say(tag + 'Đang tính mã kiểm tra…');
      var d = {
        file: f.name.replace(/[^A-Za-z0-9._+~-]/g, '_'), fields: fields, size: u8.length,
        md5: T.md5(u8), sha1: await digest('SHA-1', u8), sha256: await digest('SHA-256', u8)
      };
      d.package = getF(fields, 'Package') || d.file; d.version = getF(fields, 'Version') || '1.0';
      d.arch = getF(fields, 'Architecture') || 'iphoneos-arm';
      d.name = getF(fields, 'Name') || d.package;
      d.section = getF(fields, 'Section') || 'Tweaks';
      d.desc = (getF(fields, 'Description') || '').split('\n')[0];
      var dup = S.cfg.debs.filter(function (x) { return x.package === d.package && x.arch === d.arch; })[0], extra = [];
      if (dup) {
        d.name = dup.name; d.section = dup.section;
        if (dup.file !== d.file) extra.push({ path: 'debs/' + dup.file, content: null });
        S.cfg.debs.splice(S.cfg.debs.indexOf(dup), 1);
      }
      S.cfg.debs.push(d);
      extra.push({ path: 'debs/' + d.file, content: u8 });
      say(tag + 'Đang tải lên ' + d.file + ' (' + fmtSize(d.size) + ')…');
      try { await publish(extra, 'Thêm ' + d.name + ' ' + d.version); }
      catch (e) { S.cfg.debs.splice(S.cfg.debs.indexOf(d), 1); throw e; }
      if (guessed) S.msg = 'Không đọc được thông tin trong ' + f.name + ' nên lấy từ tên file — kiểm tra lại tên gói.';
    }
    if (!S.msg || /^\(/.test(S.msg) || /^Đã cập nhật/.test(S.msg)) S.msg = 'Đã tải lên ' + list.length + ' file. Đang chờ GitHub Pages cập nhật…';
    verify(true);
  }

  var verSeq = 0;
  async function verify(poll) {
    var my = ++verSeq, tries = poll ? 40 : 1, res = [];
    for (var t = 0; t < tries; t++) {
      if (my !== verSeq) return;
      try {
        res = await T.check(S.base, S.cfg, function (r) { if (my === verSeq) { S.checks = r.map(function (x, k) { return x; }); redrawChecks(); } });
      } catch (e) { res = [{ label: 'Kiểm tra', ok: false, note: e.message }]; }
      var bad = res.filter(function (x) { return !x.ok; }).length;
      if (!bad) { S.checks = res; if (my === verSeq) { S.msg = 'Link repo hợp lệ ✓ — dùng được trong Sileo.'; draw(); } return; }
      S.checks = res;
      if (!poll || t === tries - 1) break;
      S.msg = 'Đang chờ GitHub Pages cập nhật… (' + (t + 1) + '/' + tries + ')';
      redrawChecks(); await wait(6000);
    }
    if (my === verSeq) { S.msg = 'Link chưa hợp lệ — xem mục ✗ ở trên rồi bấm "Kiểm tra link" lại sau ít phút.'; draw(); }
  }
  function redrawChecks() {
    if (!root) return;
    var box = root.querySelector('[data-checks]'); if (!box) return;
    box.innerHTML = S.checks.map(function (x) {
      return '<div class="fs-small" style="color:' + (x.ok ? '#8ef0a5' : '#ff8a8a') + '">' + (x.ok ? '✓ ' : '✗ ') + esc(x.label) + (x.note ? ' — ' + esc(x.note) : '') + '</div>';
    }).join('');
    var m = root.querySelector('[data-msg]'); if (m) m.textContent = S.msg;
  }

  window.__zrepoui = function (el) {
    root = el;
    if (el.firstChild) return;
    draw();
    if (!S.cfg && S.repoName && settings().token && !S.busy && !S.autoTried) {
      S.autoTried = true;
      run(function () { return openRepo(false); });
    }
  };
})();
