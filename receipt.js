// The downloadable receipt: one self-contained HTML file with banknote-style security details,
// and a different design for every plan. Each receipt is also registered in Firestore,
// so verify.html can show what was really issued.
(() => {
  const THEMES = {
    free:    { paper: '#f1efe6', ink: '#55534b', a: '#8d8a7e', b: '#b5b1a2', emblem: '0', series: 'Economy Issue', motto: 'You get what you pay for', k: [5, 3], font: '"Courier New",monospace' },
    plus:    { paper: '#eef5e9', ink: '#1e4a2c', a: '#2f7d4f', b: '#8ab98f', emblem: '+', series: 'Emerald Issue', motto: 'In ads we trust', k: [7, 4], font: 'Georgia,serif' },
    pro:     { paper: '#edf2fa', ink: '#15305c', a: '#2b5cab', b: '#8aa8dc', emblem: '★', series: 'Sapphire Issue', motto: 'Minute by minute', k: [11, 6], font: '"Palatino Linotype",Georgia,serif' },
    premium: { paper: '#f8edf0', ink: '#5b1530', a: '#9b2c54', b: '#d495ab', emblem: '♛', series: 'Ruby Issue', motto: 'Every second counts', k: [13, 8], font: '"Book Antiqua",Georgia,serif' },
    ultra:   { paper: '#15181d', ink: '#dfe6ee', a: '#8fb8cc', b: '#4b6675', emblem: '◆', series: 'Platinum Issue', motto: 'Ultra paid, ultra printed', k: [17, 10], font: 'Cambria,Georgia,serif' },
    max:     { paper: '#100d07', ink: '#ecd9a2', a: '#c9a24b', b: '#6f5824', emblem: '∞', series: 'Imperial Gold Issue', motto: 'Nearly no ads', k: [23, 14], font: '"Times New Roman",serif' },
  };
  const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const money = n => '₪' + n.toLocaleString('en-US');
  const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');

  function seeded(s) { // the same serial always draws the same patterns
    let h = 2166136261;
    for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => {
      h = Math.imul(h ^ (h >>> 15), h | 1);
      h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
      return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
    };
  }

  function words(n) { // the total in words, like on a cheque
    const one = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    const ten = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    if (n < 20) return one[n];
    if (n < 100) return ten[Math.floor(n / 10)] + (n % 10 ? '-' + one[n % 10] : '');
    for (const [v, w] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand'], [100, 'hundred']])
      if (n >= v) return words(Math.floor(n / v)) + ' ' + w + (n % v ? ' ' + words(n % v) : '');
  }

  function rosette(t, rnd, size, rings) { // guilloché: layered epitrochoids
    let out = '';
    const [p, q] = t.k, phase = rnd() * Math.PI;
    for (let r = 0; r < rings; r++) {
      const R = size * (.48 - r * .045), d = .16 + rnd() * .2, lobes = p + r;
      let path = '';
      for (let i = 0; i <= 720; i++) {
        const u = i / 720 * Math.PI * 2;
        const rad = R * (1 - d + d * Math.cos(lobes * u + phase));
        const ang = u + .12 * Math.sin(q * u + r);
        path += (i ? 'L' : 'M') + (rad * Math.cos(ang)).toFixed(1) + ' ' + (rad * Math.sin(ang)).toFixed(1);
      }
      out += '<path d="' + path + 'Z" stroke="' + (r % 2 ? t.b : t.a) + '"/>';
    }
    const h = size / 2;
    return '<svg viewBox="' + [-h, -h, size, size].join(' ') + '" fill="none" stroke-width=".55">' + out + '</svg>';
  }

  function waves(t, rnd) {
    let out = '';
    for (let l = 0; l < 26; l++) {
      let path = '';
      const amp = 8 + rnd() * 16, f = .008 + rnd() * .012, ph = rnd() * 7;
      for (let x = 0; x <= 900; x += 6) path += (x ? 'L' : 'M') + x + ' ' + (l * 48 + amp * Math.sin(x * f + ph) + amp / 2 * Math.sin(x * f * 2.7)).toFixed(1);
      out += '<path d="' + path + '" stroke="' + (l % 3 ? t.b : t.a) + '"/>';
    }
    return '<svg class="waves" viewBox="0 0 900 1200" preserveAspectRatio="none" fill="none" stroke-width=".6">' + out + '</svg>';
  }

  function fibers(rnd) { // coloured fibres "in the paper"; they glow under UV
    let out = '';
    for (let i = 0; i < 70; i++) {
      const x = rnd() * 900, y = rnd() * 1200, c = ['#e0457b', '#2aa9e0', '#e0b020'][i % 3];
      out += '<path d="M' + x.toFixed(0) + ' ' + y.toFixed(0) + 'q' + (rnd() * 30 - 15).toFixed(0) + ' ' + (rnd() * 30 - 15).toFixed(0) + ' ' + (rnd() * 40 - 20).toFixed(0) + ' ' + (rnd() * 40 - 20).toFixed(0) + '" stroke="' + c + '"/>';
    }
    return '<svg class="fibers" viewBox="0 0 900 1200" preserveAspectRatio="none" fill="none" stroke-width="1.2" stroke-linecap="round">' + out + '</svg>';
  }

  function barcode(code) {
    let x = 0, out = '';
    for (const ch of code) {
      const v = parseInt(ch, 16);
      for (let b = 0; b < 2; b++) {
        const w = 1 + ((v >> b * 2) & 3);
        out += '<rect x="' + x + '" width="' + w + '" height="34"/>';
        x += w + 2;
      }
    }
    return '<svg class="bar" viewBox="0 0 ' + x + ' 34" preserveAspectRatio="none" fill="currentColor">' + out + '</svg>';
  }

  function build({ plan, card, rows, total, payments, code, registered, verifyUrl, date }) {
    const t = THEMES[plan.id] || THEMES.pro, rnd = seeded(code);
    const serial = plan.id.slice(0, 2).toUpperCase() + ' ' + code.slice(0, 12).toUpperCase().replace(/(.{4})/g, '$1 ').trim();
    const micro = (plan.name.toUpperCase() + ' · ' + serial + ' · GENUINE DEMO RECEIPT · DO NOT EAT · ').repeat(30);
    const bill = [card.invName || card.name, card.biz, card.address, card.country, card.taxId ? (card.taxType || 'Tax ID') + ': ' + card.taxId : ''].filter(Boolean).map(esc).join('<br>');
    const body = rows.map((e, i) => '<tr><td>' + String(i + 1).padStart(3, '0') + '</td><td>' + esc(e.t) + '</td><td>' + esc(e.id) + '</td><td>' + esc(plan.name) + ' - ' + (e.id === '-' ? '' : '1 ') + esc(e.item) + (e.lost ? ' (lost in the trash)' : '') + '</td><td class="r">' + money(e.amount) + '</td></tr>').join('');
    const css = `
*{box-sizing:border-box}
body{margin:0;padding:24px 12px;background:#77746c;font-family:${t.font};color:${t.ink}}
.note{position:relative;max-width:900px;margin:auto;background:${t.paper};overflow:hidden;box-shadow:0 10px 40px #0006;padding:14px;isolation:isolate;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.waves,.fibers{position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none}
.waves{opacity:.2}.fibers{opacity:.35}
.frame{border:3px double ${t.a};padding:5px}
.inner{position:relative;border:1px solid ${t.a};padding:30px 58px 26px}
.micro{font:3.5px/4px Arial,sans-serif;letter-spacing:.3px;white-space:nowrap;overflow:hidden;color:${t.a};height:4px;margin:3px 0}
.wm{position:absolute;left:50%;top:45%;transform:translate(-50%,-50%);width:520px;opacity:.16;z-index:-1}
.wm b{position:absolute;inset:0;display:grid;place-items:center;font-size:230px;font-weight:400}
.wm svg{display:block}
.thread{position:absolute;top:0;bottom:0;right:25%;width:9px;z-index:-1;opacity:.38;background:repeating-linear-gradient(${t.a} 0 46px,${t.b} 46px 62px)}
.thread:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#fff0,#fff9,#fff0)}
.head{display:flex;align-items:center;justify-content:space-between;gap:16px;text-align:center}
.seal{position:relative;width:124px;flex:none}
.seal svg{display:block}
.seal b{position:absolute;inset:0;display:grid;place-items:center;font-size:42px;font-weight:400}
.title small{display:block;letter-spacing:5px;font-size:10px;text-transform:uppercase}
.title h1{margin:6px 0;font-size:38px;font-weight:400;letter-spacing:8px;text-transform:uppercase;text-shadow:1px 1px 0 ${t.b}}
.title i{font-size:13px}
.holo{width:108px;height:108px;flex:none;border-radius:50%;display:grid;place-items:center;--r:0deg;background:conic-gradient(from var(--r),#ff9ab5,#ffe58a,#a5f3c4,#9ad7ff,#d7b3ff,#ff9ab5);box-shadow:inset 0 0 0 5px #fff5,inset 0 0 18px #fff,0 1px 4px #0004;color:#222}
.holo span{font:700 10px/1.4 Arial,sans-serif;letter-spacing:2px;text-align:center}
.holo span b{display:block;font-size:30px;letter-spacing:0;font-weight:400}
.serial{font:700 15px "Courier New",monospace;letter-spacing:3px;color:#b4232a}
.side{position:absolute;top:50%;writing-mode:vertical-rl;font-size:12px}
.side.l{left:18px;transform:translateY(-50%) rotate(180deg)}
.side.rt{right:18px;transform:translateY(-50%)}
.meta{display:flex;justify-content:space-between;gap:24px;margin:22px 0 4px;font-size:13px;line-height:1.6}
.meta h3{margin:0 0 4px;font-size:10px;letter-spacing:3px;text-transform:uppercase;color:${t.a}}
.meta .r{text-align:right}
table{width:100%;border-collapse:collapse;margin:16px 0}
th,td{padding:7px 5px;border-bottom:1px solid ${t.b};text-align:left;font-size:12px}
th{font-size:9px;letter-spacing:2px;text-transform:uppercase;color:${t.a};border-bottom:2px solid ${t.a}}
.r{text-align:right}
.total{position:relative;border:1px solid ${t.a};outline:1px solid ${t.a};outline-offset:3px;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;gap:16px;background:repeating-linear-gradient(45deg,transparent 0 4px,${t.b}22 4px 5px),repeating-linear-gradient(-45deg,transparent 0 4px,${t.b}22 4px 5px)}
.total small{display:block;font-size:9px;letter-spacing:3px;text-transform:uppercase}
.total .w{font-size:13px;font-style:italic;max-width:470px}
.total strong{font-size:30px;font-weight:700;background:linear-gradient(100deg,${t.ink},${t.a},#2f9e77,#7b4fc9,${t.ink}) 0 0/300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:ink 7s linear infinite}
@keyframes ink{to{background-position:300% 0}}
.foot{display:flex;justify-content:space-between;align-items:end;gap:24px;margin-top:26px}
.sig{text-align:center;font-size:9px;letter-spacing:2px;text-transform:uppercase}
.sig b{display:block;font:italic 400 30px "Brush Script MT","Segoe Script",cursive;letter-spacing:0;text-transform:none;border-bottom:1px solid ${t.a};padding:0 18px 4px;margin-bottom:5px;transform:rotate(-3deg)}
.bar{display:block;width:210px;height:34px}
.ver{font-size:10px;line-height:1.6;text-align:right;overflow-wrap:anywhere;max-width:380px}
.ver .bar{margin:0 0 6px auto}
.ver a{color:inherit}
.demo{text-align:center;font:10px Arial,sans-serif;margin:16px 0 2px}
.uv{position:absolute;inset:0;display:none;place-items:center;pointer-events:none;z-index:2;text-align:center;font:700 54px/1.25 Arial,sans-serif;letter-spacing:6px;color:#8dffdc;text-shadow:0 0 12px #3dffc0,0 0 40px #3dffc0}
.uv span{transform:rotate(-24deg)}
.uv small{display:block;font-size:17px;letter-spacing:4px}
.note.lit{filter:saturate(.7);background:#140a35;color:#8b7ce0}
.note.lit .uv{display:grid}
.note.lit .fibers{opacity:1;filter:drop-shadow(0 0 4px #fff)}
.copy{display:none}
.tools{max-width:900px;margin:14px auto 0;display:flex;gap:10px;justify-content:center}
.tools button{font:600 13px Arial,sans-serif;padding:10px 18px;border-radius:8px;border:0;background:#1a1a18;color:#fff;cursor:pointer}
@media(max-width:640px){.inner{padding:24px 30px}.head{flex-direction:column}.meta,.foot,.total{flex-direction:column;align-items:stretch}.meta .r,.ver{text-align:left}.ver .bar{margin-left:0}.side{display:none}.title h1{font-size:26px}}
@media print{body{background:#fff;padding:0}.tools{display:none}.note{box-shadow:none}.copy{display:grid;position:absolute;inset:0;place-items:center;pointer-events:none;z-index:3;font:700 190px Arial,sans-serif;letter-spacing:20px;color:#d0202055}.copy span{transform:rotate(-32deg)}}
@media(prefers-reduced-motion:reduce){.total strong{animation:none}}`;
    return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Receipt ' + serial + '</title><style>' + css + '</style></head><body>' +
      '<div class="note" id="note">' + waves(t, rnd) + fibers(rnd) +
      '<div class="frame"><div class="micro">' + esc(micro) + '</div><div class="inner">' +
      '<div class="wm">' + rosette(t, rnd, 520, 9) + '<b>' + t.emblem + '</b></div><div class="thread"></div>' +
      '<div class="side l serial">' + serial + '</div><div class="side rt serial">' + serial + '</div>' +
      '<div class="head"><div class="seal">' + rosette(t, rnd, 124, 6) + '<b>' + t.emblem + '</b></div>' +
      '<div class="title"><small>Our Subscriptions · ' + t.series + '</small><h1>Receipt</h1><i>“' + t.motto + '”</i><div class="serial">' + serial + '</div></div>' +
      '<div class="holo" id="holo"><span><b>' + t.emblem + '</b>' + esc(plan.name.toUpperCase()) + '</span></div></div>' +
      '<div class="meta"><div><h3>Billed to</h3>' + (bill ? bill + '<br>' : '') + (card.last4 === 'none' ? 'No payment method. It was free.' : 'Test card ending in ' + esc(card.last4)) + '</div>' +
      '<div class="r"><h3>Issued</h3>' + esc(date) + '<br>' + esc(plan.name) + ' plan<br>Payments: ' + payments.toLocaleString('en-US') + '</div></div>' +
      '<table><thead><tr><th>No.</th><th>Time</th><th>Reference</th><th>Description</th><th class="r">Amount</th></tr></thead><tbody>' + body + '</tbody></table>' +
      '<div class="total"><div><small>Total paid</small><div class="w">' + words(total) + ' shekels exactly</div></div><strong>' + money(total) + '</strong></div>' +
      '<div class="foot"><div class="sig"><b>The Ads</b>Chief Advertising Officer</div>' +
      '<div class="ver">' + barcode(code) + (registered
        ? 'Verification code: <b>' + code + '</b><br>Only the plan, total, payments and date on the official page are valid:<br><a href="' + esc(verifyUrl) + '" target="_blank" rel="noopener">' + esc(verifyUrl) + '</a>'
        : '<b>UNREGISTERED.</b> This receipt could not be registered, so it cannot be verified.') + '</div></div>' +
      '<p class="demo">Demo receipt. This is not a real invoice or tax document, and nothing was charged.</p>' +
      '</div><div class="micro">' + esc(micro) + '</div></div>' +
      '<div class="uv"><span>GENUINE<br>' + esc(plan.name.toUpperCase()) + '<small>' + serial + '<br>If you can read this, you also watched the ads</small></span></div>' +
      '<div class="copy"><span>COPY</span></div></div>' +
      '<div class="tools"><button id="uv">UV light</button><button onclick="print()">Print</button></div>' +
      '<script>const n=document.getElementById("note"),h=document.getElementById("holo");' +
      'document.getElementById("uv").onclick=e=>{e.target.textContent=n.classList.toggle("lit")?"Normal light":"UV light"};' +
      'addEventListener("pointermove",e=>h.style.setProperty("--r",(e.clientX+e.clientY)/2+"deg"));<\/script></body></html>';
  }

  window.buildReceipt = build;
  window.downloadReceipt = async (plan, card, rows, total, payments, btn) => {
    if (btn) { btn.disabled = true; btn.textContent = 'Printing your receipt...'; }
    const code = hex(12);
    let registered = false;
    try {
      if (!window.store) throw new Error('no store');
      await Promise.race([
        window.store.saveReceipt(code, { planId: plan.id, planName: plan.name, total, payments }),
        new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000)),
      ]);
      registered = true;
    } catch (e) { console.warn('Could not register the receipt:', (e && e.message) || e); }
    const html = build({ plan, card, rows, total, payments, code, registered,
      verifyUrl: new URL('verify.html?code=' + code, location.href).href,
      date: new Date().toLocaleDateString('en-GB') });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = 'receipt-' + plan.id + '-' + code.slice(0, 8) + '.html';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    if (btn) { btn.disabled = false; btn.textContent = 'Download receipt'; }
  };
})();
