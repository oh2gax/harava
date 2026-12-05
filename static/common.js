/* Harava — helpers shared by the full page (app.js) and the phone app (m-app.js).
   Classic script: everything here is a global of the page. */
'use strict';

// Device layers: one per Fieldwatch signature class (names match CLASS_CATEGORY in the server), plus
// Harava's own splits (EXTRA_LAYERS in the server): of Home & IoT (TV & media, EV charger, Printer, Sensor,
// Lighting, and Heating & air together with Fieldwatch's thermostats), of Vehicle (Scooter & bike, Work
// vehicle) and of Phone / PC (Apple device, Android / Google, Samsung, Windows PC).
const PHONE_LAYERS = ['Phone / PC', 'Apple device', 'Android / Google', 'Samsung', 'Windows PC'];
// Watch-list layers get an icon pin on the map so they stand out from the dots.
const CAT = [
    ['Watch list', 'Glasses & VR', '#e879f9', '🕶️'],
    ['Watch list', 'Tracker', '#f43f5e', '🏷️'],
    ['Watch list', 'Surveillance', '#e11d48', '🎥'],
    ['Watch list', 'Police / body cam', '#3b82f6', '🚓'],
    ['Watch list', 'Drone', '#fb923c', '🚁'],
    ['Watch list', 'Hacking tool', '#d946ef', '💀'],
    ['Personal', 'Phone / PC', '#38bdf8'],
    ['Personal', 'Apple device', '#0ea5e9'],
    ['Personal', 'Android / Google', '#22c55e'],
    ['Personal', 'Samsung', '#1d4ed8'],
    ['Personal', 'Windows PC', '#ea580c'],
    ['Personal', 'Audio', '#a78bfa'],
    ['Personal', 'Wearable', '#c084fc'],
    ['Personal', 'Health', '#f472b6'],
    ['Places & things', 'Vehicle', '#f59e0b'],
    ['Places & things', 'Work vehicle', '#9a3412'],
    ['Places & things', 'Scooter & bike', '#fdba74'],
    ['Places & things', 'EV charger', '#0d9488'],
    ['Places & things', 'Camera', '#fbbf24'],
    ['Places & things', 'Smart lock', '#a3e635'],
    ['Places & things', 'Home & IoT', '#4ade80'],
    ['Places & things', 'Lighting', '#fde047'],
    ['Places & things', 'TV & media', '#6366f1'],
    ['Places & things', 'Printer', '#db2777'],
    ['Places & things', 'Sensor', '#65a30d'],
    ['Places & things', 'Heating & air', '#34d399'],
    ['Places & things', 'Shelf label / sign', '#22d3ee'],
    ['Places & things', 'Beacon', '#2dd4bf'],
    ['Places & things', 'Mesh radio', '#facc15'],
    ['Places & things', 'Two-way radio', '#b45309'],
    ['Places & things', 'Military', '#556b2f'],
    ['Background', 'Network', '#60a5fa'],
    ['Background', 'Unidentified', '#94a3b8'],
];
const CAT_COLORS = Object.fromEntries(CAT.map(c => [c[1], c[2]]));
const CAT_ICON = Object.fromEntries(CAT.filter(c => c[3]).map(c => [c[1], c[3]]));
const CAT_ORDER = CAT.map(c => c[1]);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// A text as an argument of an inline handler (onclick="f(${jsArg(x)})"): esc() alone is not enough
// there, because the browser turns &#39; back into a quote before it runs the handler.
const jsArg = v => esc(JSON.stringify(String(v ?? '')));
// Uploads: the server takes at most FWA.maxUploadMb at a time (max_upload_mb in config.ini).
// Returns the message to show when these files are over it, '' when they fit.
function uploadTooBig(files) {
    const max = Number((window.FWA || {}).maxUploadMb) || 0, mb = b => (b / 1048576).toFixed(0);
    if (!max) return '';
    const list = [...files], big = list.find(f => f.size > max * 1048576);
    if (big) return `${big.name} is ${mb(big.size)} MB; the limit is ${max} MB.`;
    const sum = list.reduce((a, f) => a + f.size, 0);
    return sum > max * 1048576 ? `These files are ${mb(sum)} MB together; at most ${max} MB at a time. Send them in smaller lots.` : '';
}
const TOO_LARGE = () => `The upload is too large: at most ${(window.FWA || {}).maxUploadMb || '?'} MB at a time.`;
const pad = n => String(n).padStart(2, '0');
function fmtTime(ms, withDate) {
    if (!ms) return '';
    const d = new Date(ms);
    const t = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    return withDate ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${t}` : t;
}
function fmtM(m) { return m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m'; }
// The Fieldwatch signature table behind the layers (/api/ids → signatures): where it comes from, and a
// warning when this data has signature names it does not know (Fieldwatch was updated; Harava was not).
function sigTableHtml(s) {
    if (!s) return { line: '', warn: '' };
    const line = `Fieldwatch signature table: catalog ${s.catalog ?? '?'}${s.app_version ? ' (Fieldwatch ' + esc(s.app_version) + ')' : ''}, ` +
        `${s.names} names${s.fetched ? ', fetched ' + esc(s.fetched) : ''}`;
    const list = a => a.map(x => `<b>${esc(x.name)}</b> (${x.radios})`).join(', ');
    let warn = '';
    if (s.unknown && s.unknown.length) warn += `<div class="sig-warn">⚠ Signature names in this data that the table does not know: ${list(s.unknown)}. ` +
        'Fieldwatch has probably been updated: refresh the table (<span class="mono">python tools/update_fieldwatch_signatures.py</span>).</div>';
    if (s.no_layer && s.no_layer.length) warn += `<div class="sig-warn">⚠ Signatures of a class that has no layer yet: ${list(s.no_layer)}. They show as Unidentified.</div>`;
    return { line, warn };
}
function fmtDur(ms) { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${pad(m % 60)} min` : `${m} min`; }

// Bluetooth coverage on the timeline (/api/timeline → bt_gaps, bt_cov). When the screen goes dark,
// many phones (Samsung above all) park the Bluetooth scan while Wi-Fi goes on: those stretches are
// shaded, because "nothing heard" there does not mean nothing was there.
const BT_GAP_TITLE = 'Stretches of at least 3 min where the log has Wi-Fi rows but no Bluetooth rows: the phone ' +
    'paused its Bluetooth scan (usually the screen was off). Bluetooth radios there were not heard. ' +
    "Keep Fieldwatch in front with 'Keep screen on' to avoid it.";
function btGapNote(tl) {
    const g = (tl && tl.bt_gaps) || [], c = (tl && tl.bt_cov) || {};
    if (!g.length) return '';
    const pct = c.logged_ms ? Math.round(100 * c.silent_ms / c.logged_ms) : null;
    const tip = `${BT_GAP_TITLE}\n\n${g.length} stretch(es), ${fmtDur(c.silent_ms)}` +
        (pct != null ? ` = ${pct} % of the time the log was running (${fmtDur(c.logged_ms)}).` : '.');
    return `<span class="bt-gap-note" title="${esc(tip)}">▨ Bluetooth paused ${fmtDur(c.silent_ms)}${pct != null ? ` (${pct} %)` : ''}</span>`;
}
// Holes of the log inside a Sit (/api/timeline → log_holes): the Sit heard new radios, the log has no rows.
const LOG_HOLE_TITLE = 'Stretches where a Sit kept hearing new radios but the log has no rows: that part of the log is ' +
    'missing. Radios heard there are known from the Sit alone. A Sit export has no advertisement data, so Harava can ' +
    'identify them by name only, and it cannot tell an AirTag from an iPhone. Fieldwatch 1.1.43 deletes a part of its ' +
    'log each time the app starts: in Fieldwatch set "Rotate at" to 4096 KB (Settings), and after each import clear its log ' +
    '(Reports, "Reset / clear log").';
function logHoleNote(tl) {
    const g = (tl && tl.log_holes) || [];
    if (!g.length) return '';
    const ms = g.reduce((a, x) => a + (x.to - x.from), 0), n = g.reduce((a, x) => a + x.sit, 0);
    const tip = `${LOG_HOLE_TITLE}\n\n` + g.map(x => `${fmtTime(x.from).slice(0, 5)}–${fmtTime(x.to).slice(0, 5)}: ${x.sit} radios first heard${x.phone ? ' (' + x.phone + ')' : ''}`).join('\n');
    return `<span class="log-hole-note" title="${esc(tip)}">⚠ No log for ${fmtDur(ms)} of the Sit (${n} radios)</span>`;
}
// What Fieldwatch's own Collection export tells (/api/timeline → collection): the stretches when a radio
// was not collecting, with Fieldwatch's reason. It cannot tell the screen-off Bluetooth pauses above:
// Android parks that scan silently, and to Fieldwatch it still looks like running.
const COLL_TITLE = "From Fieldwatch's Collection export (Reports, Sit export, Collection): the stretches of the Sit when a radio " +
    'was not collecting, and why. Nothing could be heard on that radio then. It does not show the Bluetooth pauses of a dark screen: ' +
    'Android parks that scan without telling Fieldwatch (the amber bands show those).';
const hm5 = ms => fmtTime(ms).slice(0, 5);
function collLine(c) { return `${c.name} ${hm5(c.from)}–${hm5(c.to)}: ${c.text}${c.phone ? ' (' + c.phone + ')' : ''}`; }
function collNote(tl) {
    const c = (tl && tl.collection) || [];
    if (!c.length) return '';
    const sum = {};
    for (const x of c) sum[x.name] = (sum[x.name] || 0) + (x.to - x.from);
    const txt = Object.entries(sum).map(([n, ms]) => `${n} ${fmtDur(ms)}`).join(', ');
    return `<span class="coll-note" title="${esc(COLL_TITLE + '\n\n' + c.map(collLine).join('\n'))}">⏹ Fieldwatch: not collecting ${esc(txt)}</span>`;
}
function btGapsIn(tl, t0, t1) { return ((tl && tl.bt_gaps) || []).filter(g => g.to > t0 && g.from < t1); }
function btGapFooter(tl, binIndex) {
    const b = tl && tl.bins[binIndex];
    if (!b) return '';
    const holes = (tl.log_holes || []).filter(g => g.to > b.t && g.from < b.t + tl.bin_ms).map(g =>
        `No log ${fmtTime(g.from).slice(0, 5)}–${fmtTime(g.to).slice(0, 5)}: from the Sit alone${g.phone ? ' (' + g.phone + ')' : ''}`);
    const coll = (tl.collection || []).filter(c => c.to > b.t && c.from < b.t + tl.bin_ms).map(collLine);
    return btGapsIn(tl, b.t, b.t + tl.bin_ms).map(g =>
        `Bluetooth paused ${fmtTime(g.from).slice(0, 5)}–${fmtTime(g.to).slice(0, 5)}${g.phone ? ' (' + g.phone + ')' : ''}`).concat(holes, coll).join('\n');
}
// Chart.js plugin: shades the stretches under the bars. Options: plugins.btGaps = { tl, color }.
const BT_GAP_PLUGIN = {
    id: 'btGaps',
    beforeDatasetsDraw(chart, args, opts) {
        const tl = opts && opts.tl;
        if (!tl || !tl.bins || !tl.bins.length || !((tl.bt_gaps || []).length + (tl.log_holes || []).length + (tl.collection || []).length)) return;
        const x = chart.scales.x, area = chart.chartArea, ctx = chart.ctx;
        const t0 = tl.bins[0].t, t1 = tl.bins[tl.bins.length - 1].t + tl.bin_ms;
        const px = t => x.left + (Math.min(Math.max(t, t0), t1) - t0) / (t1 - t0) * (x.right - x.left);
        ctx.save();
        const band = (g, color) => {
            const a = px(g.from), b = px(g.to);
            if (b - a < 0.5) return;
            ctx.globalAlpha = 0.15; ctx.fillStyle = color;
            ctx.fillRect(a, area.top, b - a, area.bottom - area.top);
            ctx.globalAlpha = 0.8;
            ctx.fillRect(a, area.top, Math.max(b - a, 1), 3);
        };
        for (const g of tl.bt_gaps || []) band(g, opts.color || '#f59e0b');
        for (const g of tl.log_holes || []) band(g, opts.holeColor || '#ef4444');   // no log at all: red
        ctx.restore();
    },
    // Fieldwatch's own account (Collection export): strips under the top edge, over the bars, one row
    // per radio (Bluetooth, Wi-Fi, GPS), each with a dark outline so that a short one is still seen.
    afterDatasetsDraw(chart, args, opts) {
        const tl = opts && opts.tl, coll = (tl && tl.collection) || [];
        if (!tl || !tl.bins || !tl.bins.length || !coll.length) return;
        const x = chart.scales.x, area = chart.chartArea, ctx = chart.ctx;
        const t0 = tl.bins[0].t, t1 = tl.bins[tl.bins.length - 1].t + tl.bin_ms;
        const px = t => x.left + (Math.min(Math.max(t, t0), t1) - t0) / (t1 - t0) * (x.right - x.left);
        const row = { ble: 0, wifi: 1, gnss: 2 }, tint = { ble: '#15803d', wifi: '#1d4ed8', gnss: '#475569' };
        ctx.save();
        for (const c of coll) {
            if (c.to <= t0 || c.from >= t1) continue;
            const a = px(c.from), w = Math.max(px(c.to) - a, 3), y = area.top + 5 + 5 * (row[c.radio] ?? 2);
            ctx.fillStyle = '#fff'; ctx.fillRect(a - 1, y - 1, w + 2, 6);
            ctx.fillStyle = tint[c.radio] || '#475569'; ctx.fillRect(a, y, w, 4);
        }
        ctx.restore();
    },
};

// My devices: a rule matches a radio by address, address start, name or part of the name. A watch or a phone
// has none of these for long (its address and its advertisement change, and it sends no name), so there is one
// more kind: "always with me" claims every device of a layer that travelled with the phone and came very close
// (d.companion, decided by the server).
const OWN_MATCH_TXT = { mac: 'Address is', mac_prefix: 'Address starts with', name: 'Name is', name_contains: 'Name contains', companion: 'Always with me, on layer', along: 'Rides along with me, on layer' };
function ownRuleHits(r, d) {
    if (r.kind && r.kind !== d.kind) return false;
    const v = r.value.toLowerCase(), name = (d.name || d.group_name || '').toLowerCase(), mac = (d.mac || '').toLowerCase();
    if (r.match === 'companion') return !!d.companion && (v === 'any' || (d.category || '').toLowerCase() === v);
    // "rides along": the same device carried a little farther from the phone (in a bag, on the back seat)
    if (r.match === 'along') return !!d.along && (v === 'any' || (d.category || '').toLowerCase() === v);
    return (r.match === 'mac' && mac === v) || (r.match === 'mac_prefix' && mac.startsWith(v)) ||
        (r.match === 'name' && !!name && name === v) || (r.match === 'name_contains' && name.includes(v));
}


// Addresses that Harava's database says belong to one device (same Mesh UUID, same custom service …)
// become one row / one pin: the loudest address represents them, hears are summed.
function groupSame(list) {
    const out = [], seen = new Map();
    for (const d of list) {
        if (!d.group || (d.group_size || 1) < 2) { out.push(d); continue; }
        let g = seen.get(d.group);
        if (!g) { g = { ...d, _n: 0, _hears: 0, _first: d.first, _last: d.last }; seen.set(d.group, g); out.push(g); }
        g._n += 1; g._hears += d.hears;
        g._first = Math.min(g._first, d.first); g._last = Math.max(g._last, d.last);
        if ((d.rssi_max ?? -999) > (g.rssi_max ?? -999)) {   // the loudest address represents the device
            const keep = { _n: g._n, _hears: g._hears, _first: g._first, _last: g._last };
            Object.assign(g, d, keep);
        }
    }
    for (const g of seen.values()) {
        if (g._n > 1) {
            g.hears = g._hears; g.first = g._first; g.last = g._last; if (!g.name && g.group_name) g.name = g.group_name;
            if (g.group_spread_m != null) g.spread_m = g.group_spread_m;     // the device's spread, not one address's
        }
    }
    return out;
}

// A radio's own page is built from that address alone. What is judged across all radios (which addresses
// are one device, and how that device travelled along the phone's whole track) comes from the list.
function carryAcross(d, base) {
    for (const k of ['group', 'group_size', 'group_name', 'group_spread_m', 'travel', 'travelled', 'travel_stops', 'travel_km', 'travel_min', 'travel_at', 'along', 'along_km', 'along_min', 'along_rssi', 'companion']) d[k] = base[k];
}

// Fieldwatch's own description of each signature of a radio (/api/device → sig_notes; the catalog's words).
// The first sentence shows; a longer description opens with a click.
function sigNotes(d) {
    return (d.sig_notes || []).map(([n, t]) => {
        const m = /^(.{20,}?[.!?])\s+(\S.*)$/s.exec(t);
        return m ? `<details class="sig-note"><summary><b>${esc(n)}</b> ${esc(m[1])} <i>more</i></summary>${esc(m[2])}</details>`
            : `<div class="sig-note"><b>${esc(n)}</b> ${esc(t)}</div>`;
    }).join('');
}
// How the radio advertises (Fieldwatch 1.2.4 on): rows [label, html] for the panels.
function airRows(d) {
    const out = [];
    if (d.connectable) out.push(['Connectable', d.connectable === 'yes'
        ? 'yes <small class="air-sub">it accepts connections: a device, not a bare beacon</small>'
        : 'no <small class="air-sub">it only broadcasts: a beacon, a tag or a sensor</small>']);
    if (d.tx_power != null) {
        const near = d.within_m != null ? ` · loss ${d.path_loss} dB at its strongest: within about ${d.within_m} m` : '';
        out.push(['Tx power', `<span title="The transmit power the device ${d.tx_from === 'scan' ? 'reported to the phone\'s radio' : 'writes in its advertisement'}. Tx power minus the strongest signal is the loss on the way. In free air that loss stands for the distance shown. Walls, bodies and a car's shell only add loss, so the radio was at most about that far when it was heard best: an upper limit, not a distance.">${d.tx_power} dBm${near}</span>`]);
    }
    const how = [d.adv_ext ? 'extended' : '', d.phy ? 'LE ' + esc(d.phy) + (/coded/i.test(d.phy) ? ' (long range)' : '') : '',
        d.adv_cut ? '<span style="color:var(--amber)" title="Fieldwatch got only a part of the advertisement, so the identification may be missing something.">cut short</span>' : ''].filter(Boolean);
    if (how.length) out.push(['Advertising', how.join(' · ')]);
    return out;
}

// ── Travelled with the phone ──
// The server cuts the phone's own track into stops and movement, and gives each device a level:
// 'stops' = heard at two stops far apart (it was with the phone at both: the strong sign),
// 'road'  = heard for minutes while the phone moved (shared the road: expected in traffic).
// A 'road' device that was also close at far points of the way "rode along" (d.along): in your own car,
// bag or pocket, or near you in a bus. Other traffic is heard weakly.
const ALONG_HINT = 'On the same road and close to you at points far apart. In your own car this is something that rides with you (a passenger\'s phone, a device left in the car or in a bag); in a bus or a train it is a fellow passenger.';
function alongText(d) { return `Rode along: close to you (${d.along_rssi} dBm at best) for ${d.along_min} min over ${d.along_km} km`; }
function travelTag(d, cls) {
    if (d.travel === 'stops') return `<span class="${cls} amb" title="Heard at ${d.travel_stops} of your stops, ${d.travel_km} km apart">at ${d.travel_stops} stops</span>`;
    if (d.travel === 'road' && d.along) return `<span class="${cls} along" title="${alongText(d)}. ${esc(ALONG_HINT)}">rode along</span>`;
    if (d.travel === 'road') return `<span class="${cls}" title="Heard for ${d.travel_min} min while you moved ${d.travel_km} km; never at two stops">same road</span>`;
    return '';
}
function travelText(d) {
    if (d.travel === 'stops') return `With you at ${d.travel_stops} stops, ${d.travel_km} km apart`;
    if (d.travel === 'road' && d.along) return alongText(d);
    if (d.travel === 'road') return (d.travel_km < 1 ? `Beside you for ${d.travel_min} min while you moved ${Math.round(d.travel_km * 1000)} m` : `Same road for ${d.travel_min} min, ${d.travel_km} km`) + (d.travel_stops === 1 ? ', from a stop' : '');
    return '';
}
function travelPill(d, cls, amber) {
    if (d.travel === 'stops') return `<span class="${cls}" style="background:${amber || '#d97706'}">at ${d.travel_stops} stops with you</span>`;
    if (d.travel === 'road' && d.along) return `<span class="${cls} along">rode along</span>`;
    return d.travel === 'road' ? `<span class="${cls} ghost">same road</span>` : '';
}
// very close and travelling with you: yours, your passenger's, or something left in your bag
// "Always with me" is offered only where nothing else can hold the device: Bluetooth, no name.
function companionOffer(d) { return !!d.companion && !d.name && d.kind === 'BLE'; }
// The same for a device that rode along without coming that close: a phone in a bag or on the back seat.
function alongOffer(d) { return !!d.along && !d.companion && !d.name && d.kind === 'BLE'; }
const ALONG_OFFER = 'If it is your own (a second phone in your bag), ＋ My device marks everything on this layer that rides along like this as yours.';
const COMPANION_HINT = 'Very close to you all the way. If it is your own watch, earbuds or phone, ＋ My device marks everything that travels with you like this as yours.';
function travelWhen(d) {            // the stops where it was heard: "11:21–13:46, 14:25–14:59"
    const hm = ms => { const t = new Date(ms); return pad(t.getHours()) + ':' + pad(t.getMinutes()); };
    const day = ms => { const t = new Date(ms); return t.getDate() + '.' + (t.getMonth() + 1) + '. '; };
    const at = d.travel_at || [], many = at.length && new Date(at[0][0]).toDateString() !== new Date(at[at.length - 1][1]).toDateString();
    return at.map(v => (many ? day(v[0]) : '') + hm(v[0]) + '–' + hm(v[1])).join(', ');
}

// ── Phone check (classroom): which radios count as phones, and where the box limit goes ──
function phoneType(d, opts) {
    if (d.kind !== 'BLE') return null;
    if (!PHONE_LAYERS.includes(d.category) && d.category !== 'Unidentified') return null;
    // a phone's Find My message comes from a second address: the phone is counted by its other messages
    if ((d.ident_id || '').startsWith('findmy-')) return null;
    const f = d.fleets || '', n = (d.name || '').toLowerCase();
    if (/\btv\b|\[tv\]|qled|oled|series|monitor|soundbar|fridge|watch|buds|band|fit\d|ring|speaker/.test(n)) return null;
    if (f.includes('Microsoft Device')) return opts.ms ? 'Windows PC' : null;
    if (f.includes('Apple Device') || (d.mfg === '4C' && !f)) return 'Apple';
    if (d.mfg === '75') return 'Samsung';
    // (Google Fast Pair is sent by earbuds and headphones, not by the phone: such a radio is on Audio)
    if (f.includes('Google')) return 'Android';
    if (f.includes('Phone hotspot')) return 'Phone';
    if (opts.unident && d.category === 'Unidentified' && (d.flags || '').includes('RAND')) return 'Unidentified';
    return null;
}

// ph: [{rssi, …}] strongest first. Only phones loud enough to be in the room take part; the box limit
// never goes below the room limit + 3 dB. Returns {lim, why} or null (no clear box group).
function phoneBoxLimit(ph, n, room) {
    const floor = room + 3;
    const inRoom = ph.filter(x => x.rssi >= room);
    if (inRoom.length >= n) return { lim: Math.max(floor, inRoom[n - 1].rssi - 2), why: `just below the ${n}th strongest phone` };
    // fewer phones than expected: look for a clear gap (≥ 6 dB) between the box group and the rest of the room
    let best = 0, at = null;
    for (let i = 0; i < inRoom.length - 1; i++) {
        const gap = inRoom[i].rssi - inRoom[i + 1].rssi;
        if (gap > best) { best = gap; at = Math.floor((inRoom[i].rssi + inRoom[i + 1].rssi) / 2); }
    }
    if (at !== null && best >= 6) return { lim: Math.max(floor, at), why: `in the ${best} dB gap between the strong group and the rest` };
    return null;
}
// the verdict of a phone check: zone counts and a short text (html classes left to the caller)
function phoneZones(ph, box, room) {
    return ph.map(x => ({ ...x, zone: x.rssi >= box ? 'box' : (x.rssi >= room ? 'room' : 'out') }));
}
