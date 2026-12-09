// Dashboard HGU – computes summary statistics from the HGU layer (json_HGU_13) in the browser.
(window.HGUEdits ? window.HGUEdits.ready : Promise.resolve()).then(function () {
    'use strict';

    if (typeof json_HGU_13 === 'undefined') {
        document.getElementById('db-sub').textContent = 'Data HGU tidak dapat dimuat.';
        return;
    }

    // ---------- Helpers ----------
    var nfInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
    var nfHa = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    var nfPct = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
    var dateFmt = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function clean(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
    function ha(m2) { return (Number(m2) || 0) / 10000; }
    function fmtHa(v) { return nfHa.format(v); }
    function fmtHaShort(v) {
        if (v >= 1000) return nfInt.format(Math.round(v));
        return nfHa.format(v);
    }

    var COLORS = { BUMN: 'var(--series-1)', BUMS: 'var(--series-2)' };
    var OWNER_LABEL = { BUMN: 'BUMN', BUMS: 'BUMS' };
    var STATUS = {
        expired: { label: 'Sudah berakhir', color: 'var(--critical)', icon: '✕' },
        y1: { label: 'Berakhir ≤ 1 tahun', color: 'var(--serious)', icon: '!' },
        y5: { label: 'Berakhir 1–5 tahun', color: 'var(--warning)', icon: '!' },
        ok: { label: 'Lebih dari 5 tahun', color: 'var(--good)', icon: '✓' },
        none: { label: 'Tanggal tidak tersedia', color: 'var(--neutral)', icon: '–' }
    };
    var STATUS_ORDER = ['expired', 'y1', 'y5', 'ok', 'none'];

    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var DAY = 86400000;

    function parseDate(v) {
        if (!v) return null;
        var s = String(v).slice(0, 10);
        // 1899-12-30 is the spreadsheet "zero date" used in the data for an empty value.
        if (s < '1900-01-01') return null;
        var d = new Date(s + 'T00:00:00');
        return isNaN(d) ? null : d;
    }

    function addYears(d, n) { var x = new Date(d); x.setFullYear(x.getFullYear() + n); return x; }
    var in1y = addYears(today, 1);
    var in5y = addYears(today, 5);

    function statusOf(d) {
        if (!d) return 'none';
        if (d < today) return 'expired';
        if (d <= in1y) return 'y1';
        if (d <= in5y) return 'y5';
        return 'ok';
    }

    function remainingText(d) {
        if (!d) return '–';
        var days = Math.round((d - today) / DAY);
        var abs = Math.abs(days);
        var txt;
        if (abs < 31) txt = abs + ' hari';
        else if (abs < 365) txt = Math.round(abs / 30.44) + ' bulan';
        else {
            var y = Math.floor(abs / 365.25);
            var m = Math.round((abs - y * 365.25) / 30.44);
            if (m === 12) { y += 1; m = 0; }
            txt = y + ' th' + (m ? ' ' + m + ' bln' : '');
        }
        return days < 0 ? 'lewat ' + txt : txt;
    }

    // Normalise owner names so spelling variants of the same company count once.
    function ownerName(raw) {
        var s = clean(raw).toUpperCase();
        if (!s) return '(Tanpa nama)';
        s = s.replace(/\bBERKEDUDUKAN DI.*$/, '')
            .replace(/\(PERSERO\)|\bPERSERO\b|\bTBK\b|\bREGIONAL\s+[IVX0-9]+\b/g, '')
            .replace(/^PT\.?\s*/, 'PT ')
            .replace(/[.,]/g, ' ')
            .replace(/^PT NUSANTARA/, 'PT PERKEBUNAN NUSANTARA')
            .replace(/\s+MEDAN$/, '')
            .replace(/\s+/g, ' ')
            .trim();
        return s;
    }
    function ownerKey(name) {
        return name.replace(/\bCORPORATION\b/g, '')
            .replace(/\bPENERBANGAN\b/g, '')
            .replace(/\bLEIDONG WEST INDONESIA\b/g, 'LEIDONG WEST')
            .replace(/\s+/g, '');
    }

    // ---------- Build records ----------
    var records = json_HGU_13.features.map(function (f, i) {
        var p = f.properties || {};
        var tipe = /BUMN/.test(p.TIPEPEMILI || '') ? 'BUMN' : 'BUMS';
        var end = parseDate(p.BERAKHIR);
        var name = ownerName(p.PEMILIK);
        return {
            id: i,
            p: p,
            tipe: tipe,
            owner: name,
            ownerKey: ownerKey(name),
            tipehak: clean(p.TIPEHAK) || 'Tidak diketahui',
            kecamatan: clean(p.KECAMATAN).toUpperCase() || 'Tidak diketahui',
            desa: clean(p.DESA),
            komoditas: clean(p.GUNATANAHK) || 'Tidak diketahui',
            luas: ha(p.LUASPETA),
            luasTertulis: ha(p.LUASTERTUL),
            start: parseDate(p.MULAI_BERL),
            end: end,
            status: statusOf(end),
            search: [p.PEMILIK, p.NIB, p.NIBEL_NIB, p.NO_HAK, p.NO_SK_HGU, p.DESA, p.KECAMATAN, p.TIPEHAK]
                .map(clean).join(' ').toLowerCase()
        };
    });

    // Display name per owner key = most frequent spelling.
    var nameVotes = {};
    records.forEach(function (r) {
        var v = nameVotes[r.ownerKey] || (nameVotes[r.ownerKey] = {});
        v[r.owner] = (v[r.owner] || 0) + 1;
    });
    records.forEach(function (r) {
        var v = nameVotes[r.ownerKey];
        r.ownerDisplay = Object.keys(v).sort(function (a, b) { return v[b] - v[a]; })[0];
    });

    // ---------- Filters ----------
    var el = function (id) { return document.getElementById(id); };
    function uniqueSorted(key) {
        var s = {};
        records.forEach(function (r) { s[r[key]] = true; });
        return Object.keys(s).sort(function (a, b) { return a.localeCompare(b, 'id'); });
    }
    function fillSelect(sel, values) {
        sel.insertAdjacentHTML('beforeend', values.map(function (v) {
            return '<option value="' + esc(v) + '">' + esc(v) + '</option>';
        }).join(''));
    }
    fillSelect(el('f-tipehak'), uniqueSorted('tipehak'));
    fillSelect(el('f-kecamatan'), uniqueSorted('kecamatan'));
    fillSelect(el('f-komoditas'), uniqueSorted('komoditas'));

    function filtered() {
        var fp = el('f-pemilik').value, ft = el('f-tipehak').value,
            fk = el('f-kecamatan').value, fc = el('f-komoditas').value;
        return records.filter(function (r) {
            return (!fp || r.tipe === fp) && (!ft || r.tipehak === ft) &&
                (!fk || r.kecamatan === fk) && (!fc || r.komoditas === fc);
        });
    }

    // ---------- Tooltip ----------
    var tip = el('tooltip');
    function showTip(html, evt) {
        tip.innerHTML = html;
        tip.hidden = false;
        moveTip(evt);
    }
    function moveTip(evt) {
        var pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
        var x = evt.clientX + pad, y = evt.clientY + pad;
        if (x + w > window.innerWidth - 8) x = evt.clientX - w - pad;
        if (y + h > window.innerHeight - 8) y = evt.clientY - h - pad;
        tip.style.left = x + 'px';
        tip.style.top = y + 'px';
    }
    function hideTip() { tip.hidden = true; }
    function bindTips(container, getHtml) {
        container.querySelectorAll('[data-tip]').forEach(function (node) {
            node.addEventListener('mouseenter', function (e) { showTip(getHtml(node.getAttribute('data-tip')), e); });
            node.addEventListener('mousemove', moveTip);
            node.addEventListener('mouseleave', hideTip);
        });
    }
    function ttRow(color, label, value) {
        return '<div class="tt-row">' + (color ? '<i class="db-swatch" style="background:' + color + '"></i>' : '') +
            '<span>' + esc(label) + '</span><span>' + value + '</span></div>';
    }

    // ---------- Aggregation ----------
    function sum(list, key) { return list.reduce(function (a, r) { return a + (r[key] || 0); }, 0); }
    function groupBy(list, key) {
        var g = {};
        list.forEach(function (r) {
            var k = r[key];
            (g[k] || (g[k] = [])).push(r);
        });
        return g;
    }
    function countOwners(list) {
        var s = {};
        list.forEach(function (r) { s[r.ownerKey] = true; });
        return Object.keys(s).length;
    }

    // ---------- KPI tiles ----------
    function renderKpis(list) {
        var bumn = list.filter(function (r) { return r.tipe === 'BUMN'; });
        var bums = list.filter(function (r) { return r.tipe === 'BUMS'; });
        var luas = sum(list, 'luas');
        var hgu = list.filter(function (r) { return r.tipehak === 'Hak Guna Usaha'; });
        var expired = list.filter(function (r) { return r.status === 'expired'; });
        var soon = list.filter(function (r) { return r.status === 'y1' || r.status === 'y5'; });
        var active = list.filter(function (r) { return clean(r.p.STATUS_HAK).toLowerCase() === 'aktif'; });
        var next = list.filter(function (r) { return r.end && r.end >= today; })
            .sort(function (a, b) { return a.end - b.end; })[0];

        var tiles = [
            { label: 'Total bidang', value: nfInt.format(list.length), meta: nfInt.format(countOwners(list)) + ' perusahaan / pemilik' },
            { label: 'BUMN', swatch: COLORS.BUMN, value: nfInt.format(bumn.length) + '<small>bidang</small>', meta: nfInt.format(countOwners(bumn)) + ' perusahaan · ' + fmtHaShort(sum(bumn, 'luas')) + ' ha' },
            { label: 'BUMS', swatch: COLORS.BUMS, value: nfInt.format(bums.length) + '<small>bidang</small>', meta: nfInt.format(countOwners(bums)) + ' perusahaan · ' + fmtHaShort(sum(bums, 'luas')) + ' ha' },
            { label: 'Total luas (peta)', value: fmtHaShort(luas) + '<small>ha</small>', meta: 'Luas tertulis ' + fmtHaShort(sum(list, 'luasTertulis')) + ' ha' },
            { label: 'Bidang ber-HGU', value: nfInt.format(hgu.length), meta: fmtHaShort(sum(hgu, 'luas')) + ' ha · ' + nfInt.format(active.length) + ' berstatus aktif' },
            { label: 'Sudah berakhir', swatch: STATUS.expired.color, value: nfInt.format(expired.length) + '<small>bidang</small>', meta: fmtHaShort(sum(expired, 'luas')) + ' ha' },
            { label: 'Berakhir ≤ 5 tahun', swatch: STATUS.y5.color, value: nfInt.format(soon.length) + '<small>bidang</small>', meta: fmtHaShort(sum(soon, 'luas')) + ' ha' },
            { label: 'Berakhir paling dekat', value: next ? esc(dateFmt.format(next.end)) : '–', meta: next ? esc(next.ownerDisplay) : 'Tidak ada' }
        ];
        el('kpis').innerHTML = tiles.map(function (t) {
            return '<div class="db-kpi"><p class="db-kpi-label">' +
                (t.swatch ? '<i class="db-swatch" style="background:' + t.swatch + '"></i>' : '') + esc(t.label) +
                '</p><p class="db-kpi-value">' + t.value + '</p><p class="db-kpi-meta">' + t.meta + '</p></div>';
        }).join('');
    }

    // ---------- BUMN vs BUMS ----------
    function renderOwner(list) {
        var types = ['BUMN', 'BUMS'];
        var g = groupBy(list, 'tipe');
        var metrics = [
            { title: 'Jumlah bidang', val: function (l) { return l.length; }, fmt: nfInt.format },
            { title: 'Jumlah perusahaan', val: countOwners, fmt: nfInt.format },
            { title: 'Luas peta (ha)', val: function (l) { return sum(l, 'luas'); }, fmt: fmtHa }
        ];
        var html = '<div class="owner-grid">' + metrics.map(function (m) {
            var vals = types.map(function (t) { return m.val(g[t] || []); });
            var total = vals[0] + vals[1];
            var stack = types.map(function (t, i) {
                if (!vals[i]) return '';
                return '<div data-tip="' + t + '|' + esc(m.title) + '|' + esc(m.fmt(vals[i])) + '|' + (total ? vals[i] / total * 100 : 0) +
                    '" style="flex:' + vals[i] + ';background:' + COLORS[t] + '"></div>';
            }).join('');
            var rows = types.map(function (t, i) {
                return '<div><i class="db-swatch" style="background:' + COLORS[t] + '"></i>' + OWNER_LABEL[t] +
                    '<strong>' + m.fmt(vals[i]) + '</strong><em>' + (total ? nfPct.format(vals[i] / total * 100) : 0) + '%</em></div>';
            }).join('');
            return '<div class="owner-metric"><h3>' + esc(m.title) + '</h3><div class="owner-stack">' + stack +
                '</div><div class="owner-rows">' + rows + '</div></div>';
        }).join('') + '</div>';
        var c = el('chart-owner');
        c.innerHTML = html;
        bindTips(c, function (d) {
            var a = d.split('|');
            return '<b>' + esc(a[0]) + '</b>' + ttRow(COLORS[a[0]], a[1], a[2]) + ttRow('', 'Porsi', nfPct.format(+a[3]) + '%');
        });
    }

    // ---------- Expiry by period (stacked columns) ----------
    function expiryBins() {
        var y0 = today.getFullYear();
        var bins = [{ key: 'expired', label: 'Sudah berakhir', test: function (r) { return r.status === 'expired'; } }];
        for (var y = y0; y <= 2056; y += 5) {
            (function (a, b) {
                bins.push({
                    key: a, label: a + '–' + b,
                    test: function (r) { return r.end && r.end >= today && r.end.getFullYear() >= a && r.end.getFullYear() <= b; }
                });
            })(y, y + 4);
        }
        var last = y0 + Math.ceil((2056 - y0 + 1) / 5) * 5;
        bins.push({ key: 'late', label: '≥ ' + last, test: function (r) { return r.end && r.end >= today && r.end.getFullYear() >= last; } });
        return bins;
    }

    function renderExpiry(list) {
        var bins = expiryBins().map(function (b) {
            var items = list.filter(b.test);
            return {
                label: b.label,
                BUMN: sum(items.filter(function (r) { return r.tipe === 'BUMN'; }), 'luas'),
                BUMS: sum(items.filter(function (r) { return r.tipe === 'BUMS'; }), 'luas'),
                nBUMN: items.filter(function (r) { return r.tipe === 'BUMN'; }).length,
                nBUMS: items.filter(function (r) { return r.tipe === 'BUMS'; }).length
            };
        });
        var max = Math.max.apply(null, bins.map(function (b) { return b.BUMN + b.BUMS; })) || 1;
        var step = niceStep(max / 4);
        var top = Math.ceil(max / step) * step;

        var W = 820, H = 260, L = 56, R = 8, T = 10, B = 34;
        var pw = W - L - R, ph = H - T - B;
        var bw = pw / bins.length;
        var barW = Math.min(46, bw * 0.6);
        var y = function (v) { return T + ph - v / top * ph; };

        var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Luas HGU menurut periode tahun berakhir">';
        for (var g = 0; g <= top + 1e-9; g += step) {
            svg += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '"/>' +
                '<text x="' + (L - 8) + '" y="' + (y(g) + 4) + '" text-anchor="end">' + nfInt.format(g) + '</text>';
        }
        bins.forEach(function (b, i) {
            var cx = L + bw * i + bw / 2, x = cx - barW / 2;
            var yBase = y(0);
            var h1 = b.BUMN / top * ph, h2 = b.BUMS / top * ph;
            if (h1 > 0) {
                svg += h2 > 0 ? rect(x, yBase - h1, barW, h1, COLORS.BUMN) : roundTop(x, yBase - h1, barW, h1, COLORS.BUMN);
            }
            if (h2 > 0) {
                var gap = h1 > 0 ? 2 : 0;
                svg += roundTop(x, yBase - h1 - gap - h2, barW, Math.max(h2, 1), COLORS.BUMS);
            }
            var total = b.BUMN + b.BUMS;
            if (total > 0) {
                svg += '<text x="' + cx + '" y="' + (yBase - h1 - h2 - 6) + '" text-anchor="middle">' + fmtHaShort(total) + '</text>';
            }
            svg += '<text x="' + cx + '" y="' + (H - B + 18) + '" text-anchor="middle">' + esc(b.label) + '</text>';
            svg += '<rect class="col-hit" data-tip="' + i + '" x="' + (L + bw * i) + '" y="' + T + '" width="' + bw + '" height="' + ph + '"/>';
        });
        svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="rgba(15,23,42,.25)"/>';
        svg += '</svg>';

        var c = el('chart-expiry');
        c.innerHTML = svg;
        bindTips(c, function (i) {
            var b = bins[+i];
            return '<b>' + esc(b.label) + '</b>' +
                ttRow(COLORS.BUMN, 'BUMN (' + b.nBUMN + ' bidang)', fmtHa(b.BUMN) + ' ha') +
                ttRow(COLORS.BUMS, 'BUMS (' + b.nBUMS + ' bidang)', fmtHa(b.BUMS) + ' ha') +
                ttRow('', 'Total', fmtHa(b.BUMN + b.BUMS) + ' ha');
        });
        var nodate = list.filter(function (r) { return !r.end; }).length;
        el('legend-expiry').innerHTML = legend(['BUMN', 'BUMS']) +
            (nodate ? '<span>' + nfInt.format(nodate) + ' bidang tanpa tanggal berakhir tidak ditampilkan</span>' : '');
    }
    function rect(x, y, w, h, fill) {
        return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"/>';
    }
    function roundTop(x, y, w, h, fill) {
        var r = Math.min(4, h, w / 2);
        return '<path fill="' + fill + '" d="M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y +
            'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z"/>';
    }
    function niceStep(raw) {
        var p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
        var n = raw / p;
        return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
    }
    function legend(types) {
        return types.map(function (t) {
            return '<span><i class="db-swatch" style="background:' + COLORS[t] + '"></i>' + OWNER_LABEL[t] + '</span>';
        }).join('');
    }

    // ---------- Horizontal bar lists ----------
    function hbars(container, rows, opts) {
        var max = Math.max.apply(null, rows.map(function (r) { return r.value; }).concat([0])) || 1;
        if (!rows.length) { container.innerHTML = '<p class="db-empty">Tidak ada data</p>'; return; }
        container.innerHTML = '<div class="hbar-list">' + rows.map(function (r, i) {
            return '<div class="hbar-row" data-tip="' + i + '">' +
                '<span class="hbar-label" title="' + esc(r.label) + '">' + (r.icon || '') + esc(r.label) + '</span>' +
                '<span class="hbar-track"><span class="hbar-fill" style="width:' + (r.value / max * 100) + '%;background:' + (r.color || 'var(--seq)') + '"></span></span>' +
                '<span class="hbar-value">' + r.valueText + '</span></div>';
        }).join('') + '</div>';
        bindTips(container, function (i) { return opts.tip(rows[+i]); });
    }

    function areaCountRows(list, key) {
        var g = groupBy(list, key);
        return Object.keys(g).map(function (k) {
            return { label: k, value: sum(g[k], 'luas'), count: g[k].length, items: g[k] };
        }).sort(function (a, b) { return b.value - a.value; });
    }
    function areaTip(r) {
        var nBUMN = r.items.filter(function (x) { return x.tipe === 'BUMN'; });
        var nBUMS = r.items.filter(function (x) { return x.tipe === 'BUMS'; });
        return '<b>' + esc(r.label) + '</b>' +
            ttRow('', 'Luas', fmtHa(r.value) + ' ha') +
            ttRow('', 'Bidang', nfInt.format(r.count)) +
            ttRow(COLORS.BUMN, 'BUMN', fmtHa(sum(nBUMN, 'luas')) + ' ha') +
            ttRow(COLORS.BUMS, 'BUMS', fmtHa(sum(nBUMS, 'luas')) + ' ha');
    }
    function withText(rows) {
        rows.forEach(function (r) {
            r.valueText = '<strong>' + fmtHaShort(r.value) + ' ha</strong> · ' + nfInt.format(r.count) + ' bidang';
        });
        return rows;
    }

    function renderStatus(list) {
        var g = groupBy(list, 'status');
        var rows = STATUS_ORDER.map(function (s) {
            var items = g[s] || [];
            return {
                label: STATUS[s].label,
                icon: '',
                value: items.length,
                count: items.length,
                luas: sum(items, 'luas'),
                color: STATUS[s].color,
                valueText: '<strong>' + nfInt.format(items.length) + '</strong> · ' + fmtHaShort(sum(items, 'luas')) + ' ha'
            };
        });
        hbars(el('chart-status'), rows, {
            tip: function (r) {
                return '<b>' + esc(r.label) + '</b>' + ttRow('', 'Bidang', nfInt.format(r.count)) + ttRow('', 'Luas', fmtHa(r.luas) + ' ha');
            }
        });
        el('chart-status').querySelectorAll('.hbar-label').forEach(function (node, i) {
            var s = STATUS[STATUS_ORDER[i]];
            node.innerHTML = '<span class="st"><i class="st-dot" style="background:' + s.color + '"></i>' + esc(s.label) + '</span>';
        });
    }

    function renderOwnerRanking(list) {
        var g = groupBy(list, 'ownerKey');
        var rows = Object.keys(g).map(function (k) {
            var items = g[k];
            return {
                label: items[0].ownerDisplay, value: sum(items, 'luas'), count: items.length, items: items,
                tipe: items[0].tipe, color: COLORS[items[0].tipe]
            };
        }).sort(function (a, b) { return b.value - a.value; });
        hbars(el('chart-top'), withText(rows), {
            tip: function (r) {
                var ends = r.items.map(function (x) { return x.end; }).filter(Boolean).sort(function (a, b) { return a - b; });
                return '<b>' + esc(r.label) + '</b>' + ttRow(r.color, r.tipe, '') +
                    ttRow('', 'Luas', fmtHa(r.value) + ' ha') + ttRow('', 'Bidang', nfInt.format(r.count)) +
                    (ends.length ? ttRow('', 'Berakhir paling awal', esc(dateFmt.format(ends[0]))) : '');
            }
        });
        var present = {};
        rows.forEach(function (r) { present[r.tipe] = true; });
        el('legend-top').innerHTML = legend(['BUMN', 'BUMS'].filter(function (t) { return present[t]; }));
    }

    // ---------- Expiry table ----------
    var sortKey = 'BERAKHIR', sortDir = 1;
    var tableRows = [];

    function sortValue(r, key) {
        switch (key) {
            case 'BERAKHIR': case 'sisa': return r.end ? r.end.getTime() : Infinity;
            case 'PEMILIK': return r.ownerDisplay;
            case 'tipe': return r.tipe;
            case 'TIPEHAK': return r.tipehak;
            case 'NO_HAK': return clean(r.p.NO_HAK);
            case 'NIB': return clean(r.p.NIB);
            case 'KECAMATAN': return r.kecamatan + ' ' + r.desa;
            case 'luas': return r.luas;
        }
        return '';
    }

    function renderTable(list) {
        var q = el('t-search').value.trim().toLowerCase();
        var st = el('t-status').value;
        tableRows = list.filter(function (r) {
            return (!st || r.status === st) && (!q || r.search.indexOf(q) !== -1);
        }).sort(function (a, b) {
            var va = sortValue(a, sortKey), vb = sortValue(b, sortKey);
            if (va === vb) return 0;
            if (va === Infinity) return 1;
            if (vb === Infinity) return -1;
            if (typeof va === 'string') return va.localeCompare(vb, 'id') * sortDir;
            return (va - vb) * sortDir;
        });

        var tbody = document.querySelector('#expiry-table tbody');
        if (!tableRows.length) {
            tbody.innerHTML = '<tr><td colspan="9" class="db-empty">Tidak ada bidang yang cocok</td></tr>';
        } else {
            tbody.innerHTML = tableRows.map(function (r) {
                var s = STATUS[r.status];
                return '<tr>' +
                    '<td>' + (r.end ? esc(dateFmt.format(r.end)) : '–') + (r.start ? '<small>mulai ' + esc(dateFmt.format(r.start)) + '</small>' : '') + '</td>' +
                    '<td><span class="st" title="' + esc(s.label) + '"><i class="st-dot" style="background:' + s.color + '"></i>' + esc(remainingText(r.end)) + '</span><small>' + esc(s.label) + '</small></td>' +
                    '<td>' + esc(clean(r.p.PEMILIK) || '(Tanpa nama)') + (r.p.NO_SK_HGU ? '<small>SK ' + esc(r.p.NO_SK_HGU) + '</small>' : '') + '</td>' +
                    '<td><span class="st"><i class="db-swatch" style="background:' + COLORS[r.tipe] + '"></i>' + r.tipe + '</span></td>' +
                    '<td>' + esc(r.tipehak) + (r.p.STATUS_HAK ? '<small>' + esc(r.p.STATUS_HAK) + '</small>' : '') + '</td>' +
                    '<td>' + esc(clean(r.p.NO_HAK) || '–') + '</td>' +
                    '<td>' + esc(clean(r.p.NIB) || '–') + '</td>' +
                    '<td>' + esc(r.kecamatan) + (r.desa ? '<small>' + esc(r.desa) + '</small>' : '') + '</td>' +
                    '<td class="num">' + fmtHa(r.luas) + '</td>' +
                    '</tr>';
            }).join('');
        }
        el('table-foot').textContent = 'Menampilkan ' + nfInt.format(tableRows.length) + ' dari ' + nfInt.format(list.length) +
            ' bidang · total ' + fmtHa(sum(tableRows, 'luas')) + ' ha';

        document.querySelectorAll('#expiry-table th[data-sort]').forEach(function (th) {
            var k = th.getAttribute('data-sort');
            var active = k === sortKey;
            th.setAttribute('aria-sort', active ? (sortDir === 1 ? 'ascending' : 'descending') : 'none');
        });
    }

    document.querySelectorAll('#expiry-table th[data-sort]').forEach(function (th) {
        th.addEventListener('click', function () {
            var k = th.getAttribute('data-sort');
            if (k === sortKey) sortDir = -sortDir;
            else { sortKey = k; sortDir = k === 'luas' ? -1 : 1; }
            renderTable(current);
        });
    });

    function csvCell(v) {
        var s = String(v == null ? '' : v);
        return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    el('t-csv').addEventListener('click', function () {
        var head = ['Berakhir', 'Mulai berlaku', 'Sisa waktu', 'Status masa berlaku', 'Pemilik', 'Tipe pemilik', 'Tipe hak',
            'Status hak', 'No. SK HGU', 'No. hak', 'NIB', 'Kecamatan', 'Desa', 'Komoditas', 'Luas peta (ha)', 'Luas tertulis (ha)'];
        var iso = function (d) { return d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : ''; };
        var lines = [head.join(';')].concat(tableRows.map(function (r) {
            return [iso(r.end), iso(r.start), remainingText(r.end), STATUS[r.status].label, clean(r.p.PEMILIK), r.tipe, r.tipehak,
                clean(r.p.STATUS_HAK), clean(r.p.NO_SK_HGU), clean(r.p.NO_HAK), clean(r.p.NIB), r.kecamatan, r.desa, r.komoditas,
                r.luas.toFixed(4).replace('.', ','), r.luasTertulis.toFixed(4).replace('.', ',')].map(csvCell).join(';');
        }));
        var blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'daftar-berakhir-hgu.csv';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    });

    // ---------- Render ----------
    var current = records;
    function render() {
        current = filtered();
        var active = ['f-pemilik', 'f-tipehak', 'f-kecamatan', 'f-komoditas'].filter(function (id) { return el(id).value; }).length;
        el('db-sub').textContent = nfInt.format(current.length) + ' bidang' +
            (active ? ' (terfilter dari ' + nfInt.format(records.length) + ')' : '') +
            ' · data per ' + dateFmt.format(today);
        renderKpis(current);
        renderOwner(current);
        renderExpiry(current);
        renderStatus(current);
        hbars(el('chart-tipehak'), withText(areaCountRows(current, 'tipehak')), { tip: areaTip });
        hbars(el('chart-komoditas'), withText(areaCountRows(current, 'komoditas')), { tip: areaTip });
        hbars(el('chart-kecamatan'), withText(areaCountRows(current, 'kecamatan').slice(0, 10)), { tip: areaTip });
        renderOwnerRanking(current);
        renderTable(current);
    }

    ['f-pemilik', 'f-tipehak', 'f-kecamatan', 'f-komoditas'].forEach(function (id) {
        el(id).addEventListener('change', render);
    });
    el('f-reset').addEventListener('click', function () {
        ['f-pemilik', 'f-tipehak', 'f-kecamatan', 'f-komoditas', 't-status'].forEach(function (id) { el(id).value = ''; });
        el('t-search').value = '';
        render();
    });
    el('t-search').addEventListener('input', function () { renderTable(current); });
    el('t-status').addEventListener('change', function () { renderTable(current); });

    render();
});
