// HGU attribute editing: loads saved edits from the server, applies them to the
// HGU layer data, and provides the in-popup editor used on the map.
(function () {
    'use strict';

    var API = '/api/hgu/edits';
    var PIN_VALUE_KEY = 'gis_info_pin_value';
    var NUMERIC = { LUASTERTUL: true, LUASPETA: true };
    var LONG = { PEMILIK: true, Keterangan: true, NO_SU_PLL: true };

    function hasData() { return typeof json_HGU_13 !== 'undefined' && json_HGU_13 && json_HGU_13.features; }
    function olFeatures() { return typeof features_HGU_13 !== 'undefined' ? features_HGU_13 : null; }

    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function fieldNames() {
        if (!hasData() || !json_HGU_13.features.length) return [];
        return Object.keys(json_HGU_13.features[0].properties || {});
    }

    function applyEdit(idx, props) {
        if (!hasData()) return;
        var f = json_HGU_13.features[idx];
        if (!f) return;
        var names = fieldNames();
        var clean = {};
        names.forEach(function (k) { if (Object.prototype.hasOwnProperty.call(props, k)) clean[k] = props[k]; });
        f.properties = Object.assign({}, f.properties, clean);
        var feats = olFeatures();
        if (feats && feats[idx]) feats[idx].setProperties(clean);
    }

    var ready = (hasData() ? fetch(API, { cache: 'no-store' }) : Promise.reject(new Error('no data')))
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (rows) {
            (rows || []).forEach(function (row) { applyEdit(row.idx, row.properties || {}); });
            return rows;
        })
        .catch(function () { return []; });

    function indexOf(feature) {
        var feats = olFeatures();
        return feats ? feats.indexOf(feature) : -1;
    }

    function buttonHtml(feature) {
        var idx = indexOf(feature);
        if (idx < 0) return '';
        return '<button type="button" class="hgu-edit-btn" data-hgu-idx="' + idx + '" title="Edit atribut HGU">' +
            '<i class="fas fa-pen"></i> Edit</button>';
    }

    // Distinct existing values per field, offered as suggestions while typing.
    var suggestCache = null;
    function suggestions() {
        if (suggestCache) return suggestCache;
        suggestCache = {};
        fieldNames().forEach(function (k) {
            if (NUMERIC[k]) return;
            var set = {};
            var n = 0;
            json_HGU_13.features.forEach(function (f) {
                var v = f.properties[k];
                if (v == null || v === '') return;
                v = String(v);
                if (!set[v]) { set[v] = true; n++; }
            });
            if (n > 0 && n <= 40) suggestCache[k] = Object.keys(set).sort();
        });
        return suggestCache;
    }

    function getStoredPin() {
        try { return sessionStorage.getItem(PIN_VALUE_KEY) || ''; } catch (e) { return ''; }
    }
    function storePin(pin) {
        try { sessionStorage.setItem(PIN_VALUE_KEY, pin); } catch (e) {}
    }

    function viewHtml(feature) {
        return '<ul><li><a><b>HGU</b>' + buttonHtml(feature) + '</a><table>' +
            createPopupField(feature, feature.getKeys(), lyr_HGU_13) + '</table></li></ul>';
    }

    function showView(feature, notice) {
        popupContent = viewHtml(feature);
        if (notice) popupContent = '<div class="hgu-edit-notice">' + esc(notice) + '</div>' + popupContent;
        updatePopup();
    }

    function openEditor(idx) {
        var feats = olFeatures();
        var feature = feats && feats[idx];
        if (!feature) return;
        var names = fieldNames();
        var sugg = suggestions();
        var lists = '';
        var rows = names.map(function (k) {
            var v = feature.get(k);
            var id = 'hgu-f-' + k;
            var listAttr = '';
            if (sugg[k]) {
                listAttr = ' list="hgu-l-' + k + '"';
                lists += '<datalist id="hgu-l-' + k + '">' + sugg[k].map(function (s) {
                    return '<option value="' + esc(s) + '"></option>';
                }).join('') + '</datalist>';
            }
            var input = LONG[k]
                ? '<textarea id="' + id + '" name="' + k + '" rows="2">' + esc(v) + '</textarea>'
                : '<input id="' + id + '" name="' + k + '" type="text"' +
                  (NUMERIC[k] ? ' inputmode="decimal"' : '') + listAttr + ' value="' + esc(v) + '" />';
            return '<label class="hgu-edit-row" for="' + id + '"><span>' + esc(k) + '</span>' + input + '</label>';
        }).join('');

        var pin = getStoredPin();
        popupContent =
            '<form class="hgu-edit-form" autocomplete="off" novalidate>' +
                '<div class="hgu-edit-head"><i class="fas fa-pen"></i> Edit atribut HGU' +
                    '<span class="hgu-edit-sub">NIB ' + esc(feature.get('NIB')) + '</span></div>' +
                '<div class="hgu-edit-fields">' + rows + '</div>' + lists +
                '<label class="hgu-edit-row hgu-edit-pin" for="hgu-f-pin"' + (pin ? ' hidden' : '') + '><span>PIN</span>' +
                    '<input id="hgu-f-pin" type="password" inputmode="numeric" maxlength="8" value="' + esc(pin) + '" /></label>' +
                '<div class="hgu-edit-error" aria-live="polite"></div>' +
                '<div class="hgu-edit-actions">' +
                    '<button type="button" class="hgu-edit-cancel">Batal</button>' +
                    '<button type="submit" class="hgu-edit-save">Simpan</button>' +
                '</div>' +
            '</form>';
        updatePopup();

        var form = content.querySelector('.hgu-edit-form');
        var error = form.querySelector('.hgu-edit-error');
        var saveBtn = form.querySelector('.hgu-edit-save');
        var pinRow = form.querySelector('.hgu-edit-pin');
        var pinInput = form.querySelector('#hgu-f-pin');

        form.querySelector('.hgu-edit-cancel').addEventListener('click', function () { showView(feature); });

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            error.textContent = '';
            var props = {};
            for (var i = 0; i < names.length; i++) {
                var k = names[i];
                var raw = form.elements[k].value.trim();
                if (raw === '') { props[k] = null; continue; }
                if (NUMERIC[k]) {
                    var n = Number(raw.replace(/,/g, ''));
                    if (!isFinite(n)) {
                        error.textContent = k + ' harus berupa angka.';
                        form.elements[k].focus();
                        return;
                    }
                    props[k] = n;
                } else {
                    props[k] = raw;
                }
            }
            var pinVal = pinInput.value.trim();
            if (!pinVal) {
                pinRow.hidden = false;
                error.textContent = 'Masukkan PIN untuk menyimpan.';
                pinInput.focus();
                return;
            }
            saveBtn.disabled = true;
            saveBtn.textContent = 'Menyimpan…';
            fetch(API + '/' + idx, {
                method: 'PUT',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ pin: pinVal, properties: props })
            }).then(function (r) {
                return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
            }).then(function (res) {
                if (!res.ok) {
                    if (res.status === 401) {
                        pinRow.hidden = false;
                        pinInput.value = '';
                        pinInput.focus();
                        storePin('');
                    }
                    throw new Error((res.data && res.data.error) || 'Gagal menyimpan.');
                }
                storePin(pinVal);
                applyEdit(idx, res.data.properties || props);
                suggestCache = null;
                showView(feature, 'Perubahan tersimpan.');
            }).catch(function (err) {
                error.textContent = err.message || 'Gagal menyimpan. Coba lagi.';
                saveBtn.disabled = false;
                saveBtn.textContent = 'Simpan';
            });
        });

        var first = form.querySelector('input, textarea');
        if (first) setTimeout(function () { first.focus(); }, 50);
    }

    // Open the editor when an Edit button inside the popup is clicked.
    document.addEventListener('click', function (e) {
        var btn = e.target.closest && e.target.closest('.hgu-edit-btn');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        openEditor(Number(btn.getAttribute('data-hgu-idx')));
    });

    window.HGUEdits = {
        ready: ready,
        buttonHtml: buttonHtml,
        openEditor: openEditor,
        storePin: storePin
    };
})();
