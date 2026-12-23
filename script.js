'use strict';
{
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const ease = t => 1 - (1 - t) ** 3;
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const INK = '#0b0b0e';

  /* ───────── Language ───────── */

  const htmlLang = { en: 'en', de: 'de', zh: 'zh-Hant-TW' };
  const cvTitle = { en: 'Josua_Loos_CV', de: 'Josua_Loos_Lebenslauf', zh: 'Josua_Loos_履歷' };

  // Attributes such as alt and aria-label: English in the markup, translations in data-alt-de etc.
  const localized = $$('[data-alt-de], [data-aria-label-de]').map(el => {
    const name = el.dataset.altDe ? 'alt' : 'aria-label';
    return { el, name, en: el.getAttribute(name), de: el.getAttribute(`data-${name}-de`), zh: el.getAttribute(`data-${name}-zh`) };
  });

  function applyLanguage(lang) {
    root.dataset.lang = lang;
    root.lang = htmlLang[lang];
    $$('[data-set-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.setLang === lang));
    localized.forEach(item => item.el.setAttribute(item.name, item[lang]));
  }

  function switchLanguage(lang) {
    // Texts differ in length: keep the block the reader is looking at where it is.
    const anchor = $$('.hero, .schedule, .entry, .thesis, .project, .rows > div, .contact')
      .find(el => el.getBoundingClientRect().bottom > 90);
    const before = anchor.getBoundingClientRect().top;
    applyLanguage(lang);
    if (scrollY > 0) scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' });
    if (!reduced.matches) $('main').animate([{ opacity: .2 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    try {
      localStorage.setItem('lang', lang);
      const url = new URL(location);
      if (lang === 'en') url.searchParams.delete('lang'); else url.searchParams.set('lang', lang);
      history.replaceState(null, '', url); // so that a copied address keeps the language
    } catch { /* opened as a local file, or storage blocked */ }
  }

  applyLanguage(root.dataset.lang);
  $$('[data-set-lang]').forEach(b => b.addEventListener('click', () => switchLanguage(b.dataset.setLang)));

  /* ───────── Save as PDF ───────── */

  // Profiles that have an address also appear at the top of the printed CV
  $$('[data-profile]').forEach(a => { if (a.getAttribute('href')) $('#print-contact').append(`, ${a.href.replace(/^https?:\/\/(www\.)?|\/$/g, '')}`); });

  const pageTitle = document.title;
  addEventListener('beforeprint', () => { document.title = cvTitle[root.dataset.lang]; }); // becomes the file name
  addEventListener('afterprint', () => { document.title = pageTitle; });
  $$('[data-print]').forEach(b => b.addEventListener('click', () => print()));

  /* ───────── Thin-film interference ─────────
     Colour of a silicon dioxide film of thickness d (nm) on silicon, seen from above.
     This is why real wafers shimmer, and where all accent colours of this page come from. */

  const film = (() => {
    const lobe = (x, peak, left, right) => Math.exp(-0.5 * ((x - peak) * (x < peak ? left : right)) ** 2);
    // CIE 1931 colour matching functions, analytic fit by Wyman, Sloan and Shirley (2013)
    const observer = l => [
      0.362 * lobe(l, 442, .0624, .0374) + 1.056 * lobe(l, 599.8, .0264, .0323) - 0.065 * lobe(l, 501.1, .049, .0382),
      0.821 * lobe(l, 568.8, .0213, .0247) + 0.286 * lobe(l, 530.9, .0613, .0322),
      1.217 * lobe(l, 437, .0845, .0278) + 0.681 * lobe(l, 459, .0385, .0725),
    ];
    const reflectance = (d, l) => { // two interfaces: air to oxide, oxide to silicon
      const oxide = 1.46, silicon = 3.9 + Math.max(0, 480 - l) * .012;
      const a = (1 - oxide) / (1 + oxide), b = (oxide - silicon) / (oxide + silicon);
      const c = 2 * a * b * Math.cos(4 * Math.PI * oxide * d / l);
      return (a * a + b * b + c) / (1 + a * a * b * b + c);
    };
    const gamma = v => Math.round(255 * (v < .0031 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055));
    const scale = Array.from({ length: 601 }, (_, d) => {
      const sum = [0, 0, 0], white = [0, 0, 0];
      for (let l = 390; l <= 700; l += 10) observer(l).forEach((s, i) => { sum[i] += s * reflectance(d, l); white[i] += s; });
      const [x, y, z] = sum.map((s, i) => s / white[i]);
      const rgb = [3.2406 * x - 1.5372 * y - .4986 * z, -.9689 * x + 1.8758 * y + .0415 * z, .0557 * x - .204 * y + 1.057 * z];
      const grey = .3 * rgb[0] + .59 * rgb[1] + .11 * rgb[2];
      const saturation = 1.5 * clamp(.15 + d / 70); // bare silicon is grey, the oxide brings the colour
      return `rgb(${rgb.map(v => gamma(clamp((grey + (v - grey) * saturation) * 1.75)))})`;
    });
    return d => scale[clamp(Math.round(d), 0, 600)];
  })();

  $('.film-strip').style.background = `linear-gradient(90deg, ${Array.from({ length: 52 }, (_, i) => `${film(i * 10)} ${i / .52}% ${(i + 1) / .52}%`)})`;

  /* ───────── Small helpers for the animations ───────── */

  // Calls draw(t) with t running from 0 to 1. Returns a function that (re)starts it.
  function timeline(ms, draw, done) {
    let frame = 0;
    return () => {
      cancelAnimationFrame(frame);
      const start = performance.now();
      const step = now => {
        const t = clamp((now - start) / ms);
        draw(t);
        if (t < 1) frame = requestAnimationFrame(step); else if (done) done();
      };
      frame = requestAnimationFrame(step);
    };
  }

  // Runs once as soon as enough of the element is visible.
  function whenVisible(el, threshold, callback) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { observer.disconnect(); callback(); }
    }, { threshold });
    observer.observe(el);
  }

  function fitCanvas(canvas) {
    const ratio = Math.min(2, devicePixelRatio || 1), { width, height } = canvas.getBoundingClientRect();
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    return { ctx, width, height };
  }

  const random = (seed => () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; })(7);

  /* ───────── Header ───────── */

  const header = $('.top'), menu = $('#menu'), line = $('.film-line'), hero = $('.hero');
  const links = $$('.nav a'), targets = links.map(a => $(a.hash));

  function onScroll() {
    const progress = clamp(scrollY / Math.max(1, root.scrollHeight - innerHeight));
    line.style.transform = `scaleX(${progress})`;
    line.style.background = film(90 + progress * 330);
    header.classList.toggle('past', scrollY > $('h1').offsetTop + $('h1').offsetHeight - 64);
    let current = -1;
    targets.forEach((el, i) => { if (el.getBoundingClientRect().top < innerHeight * .4) current = i; });
    if (progress > .995) current = targets.length - 1;
    links.forEach((a, i) => a.setAttribute('aria-current', i === current));
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  const toggleMenu = open => { header.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); };
  menu.addEventListener('click', () => toggleMenu(!header.classList.contains('open')));
  links.forEach(a => a.addEventListener('click', () => toggleMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape' && header.classList.contains('open')) { toggleMenu(false); menu.focus(); } });
  document.addEventListener('click', e => { if (!header.contains(e.target)) toggleMenu(false); });

  /* ───────── Wafer ─────────
     On load an oxide film grows on every die, row by row like a wafer stepper works.
     Afterwards the colours shift with the pointer and with scrolling, as if you tilted the wafer. */

  {
    const canvas = $('#wafer');
    let view, dies, growth = reduced.matches ? 1 : 0, frame = 0;
    let tilt = [0, 0, 0], goal = [0, 0, 0]; // sideways, up and down, extra thickness while scrolling

    const layout = () => {
      view = fitCanvas(canvas);
      const size = view.width, w = size * .0527, h = size * .0649, r = size / 2;
      dies = [];
      for (let row = -8; row <= 7; row++) {
        for (let k = -10; k <= 9; k++) {
          const col = row % 2 ? -1 - k : k; // serpentine
          const x = (col + .5) * w, y = (row + .5) * h;
          if (Math.hypot(Math.max(0, Math.abs(x) - w / 2), Math.max(0, Math.abs(y) - h / 2)) < r * .975) dies.push({ x, y, u: x / r, v: y / r });
        }
      }
      dies.forEach((die, i) => { die.start = i / dies.length * .55; });
    };

    const draw = () => {
      const { ctx, width: size } = view, r = size / 2, w = size * .0527, h = size * .0649, gap = Math.max(1, size * .0036);
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.translate(r, r);
      ctx.fillStyle = '#e7e5e1';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, r * .978, 0, 7); ctx.clip();
      for (const { x, y, u, v, start } of dies) {
        const thickness = 222 + tilt[2] + (u * (.75 + tilt[0] * .5) + v * (.66 + tilt[1] * .5)) * 62 + (u * u + v * v) * 14;
        ctx.fillStyle = film(thickness * ease(clamp((growth - start) / .45)));
        ctx.fillRect(x - w / 2 + gap / 2, y - h / 2 + gap / 2, w - gap, h - gap);
      }
      ctx.restore();
    };

    const settle = () => {
      let moving = false;
      tilt = goal.map((g, i) => { const d = g - tilt[i]; if (Math.abs(d) > .002) moving = true; return tilt[i] + d * .09; });
      draw();
      frame = moving ? requestAnimationFrame(settle) : 0;
    };
    const aim = (i, value) => { goal[i] = value; if (!frame && growth === 1) frame = requestAnimationFrame(settle); };

    layout();
    draw();
    addEventListener('resize', () => { layout(); draw(); });
    if (!reduced.matches) {
      timeline(2600, t => { growth = t; draw(); })();
      hero.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse') return;
        aim(0, e.clientX / innerWidth * 2 - 1);
        aim(1, e.clientY / innerHeight * 2 - 1);
      });
      addEventListener('scroll', () => { if (scrollY < innerHeight * 1.5) aim(2, scrollY / innerHeight * 60); }, { passive: true });
    }
  }

  /* ───────── Schedule ───────── */

  {
    const chart = $('#chart'), now = new Date();
    const months = (now.getFullYear() - 2023) * 12 + now.getMonth() - 9 + (now.getDate() - 1) / 31; // since October 2023
    if (months > 0 && months < 42) {
      chart.style.setProperty('--at', months / 42);
      $('#now').hidden = false;
    }
    whenVisible(chart, .25, () => chart.classList.add('in'));
  }

  /* ───────── Credits ───────── */

  {
    const box = $('#credits');
    box.innerHTML = Array.from({ length: 180 }, (_, i) => `<i${i < 164 ? ' class="done"' : ''} style="--i:${i}"></i>`).join('');
    whenVisible(box, .4, () => box.classList.add('in'));
  }

  /* ───────── Thesis: two schedulers, same work, same clock ─────────
     Schematic. Each cell is one of the 188 streaming multiprocessors of an RTX PRO 6000. */

  {
    const sim = $('#sim'), rows = $$('.sim-row', sim).map(el => ({ mode: el.dataset.mode, canvas: $('canvas', el) }));
    const cells = Array.from({ length: 188 }, (_, i) => ({ col: i % 24, row: Math.floor(i / 24), jitter: random(), phase: random(), pace: .85 + random() * .3 }));
    const kernel = {
      hardware: (c, t) => t < .49 + c.jitter * .03 ? 'compute' : t < 1 - c.jitter * .02 ? 'memory' : null,
      manual: (c, t) => t < .6 - c.jitter * .02 ? (c.col < 13 ? 'compute' : 'memory') : null,
    };
    let last = [1, 1], resting = false;

    // t is the clock. At rest (still > 0) the bars stay complete and the cells show a typical moment:
    // one kernel fills the whole GPU, or both share it.
    const draw = (t, still = 0) => {
      last = [t, still];
      sim.style.setProperty('--t', t);
      for (const { mode, canvas } of rows) {
        const { ctx, width, height } = canvas.view, pitch = width / 24, size = pitch - Math.max(1.5, pitch * .18);
        ctx.clearRect(0, 0, width, height);
        for (const c of cells) {
          const busy = t > 0 && kernel[mode](c, still ? .25 : t);
          const x = c.col * pitch, y = c.row * (height / 8), block = (t * 20 * c.pace + c.phase) % 1;
          ctx.fillStyle = 'rgb(11 11 14 / .14)';
          ctx.fillRect(x, y, size, size);
          if (!busy) continue;
          const s = size * (still ? ease(clamp(still * 1.6 - c.jitter * .6)) : .45 + .55 * ease(clamp(block * 5))); // new blocks grow into place
          ctx.fillStyle = busy === 'compute' ? INK : '#fff';
          ctx.fillRect(x + (size - s) / 2, y + (size - s) / 2, s, s);
        }
      }
    };
    const fit = () => { rows.forEach(r => { r.canvas.view = fitCanvas(r.canvas); }); draw(...last); };
    const rest = timeline(700, s => { if (resting) draw(1, s); });
    const simulate = timeline(6500, t => draw(t), () => { resting = true; rest(); });
    const run = () => { resting = false; simulate(); };

    fit();
    addEventListener('resize', fit);
    $('#replay').addEventListener('click', run);
    if (!reduced.matches) { draw(0); whenVisible(sim, .45, run); }
  }

  /* ───────── Project pictures ───────── */

  const NS = 'http://www.w3.org/2000/svg';
  const add = (parent, tag, attributes, text) => {
    const el = document.createElementNS(NS, tag);
    for (const key in attributes) el.setAttribute(key, attributes[key]);
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  };
  // One <tspan> per language, the style sheet shows the active one
  const translated = (text, byLang) => Object.entries(byLang).map(([lang, value]) => add(text, 'tspan', { lang }, value));
  const LIGHT = 'rgb(255 255 255 / .42)';
  const label = { 'font-size': 15, 'font-weight': 500, fill: INK };

  const pictures = {

    // A real program in 32-bit RISC-V machine code: it adds 4 + 3 + 2 + 1. Every square is one bit.
    riscv(svg) {
      svg.setAttribute('viewBox', '0 0 372 168');
      const i = (imm, rs1, f3, rd, op) => ((imm & 0xfff) << 20 | rs1 << 15 | f3 << 12 | rd << 7 | op) >>> 0;
      const r = (f7, rs2, rs1, f3, rd, op) => (f7 << 25 | rs2 << 20 | rs1 << 15 | f3 << 12 | rd << 7 | op) >>> 0;
      const b = (imm, rs2, rs1, f3, op) => ((imm >> 12 & 1) << 31 | (imm >> 5 & 63) << 25 | rs2 << 20 | rs1 << 15 | f3 << 12 | (imm >> 1 & 15) << 8 | (imm >> 11 & 1) << 7 | op) >>> 0;
      const program = [
        { text: 'addi x5, x0, 4', code: i(4, 0, 0, 5, 0x13), run: x => { x[5] = 4; } },
        { text: 'add x6, x6, x5', code: r(0, 5, 6, 0, 6, 0x33), run: x => { x[6] += x[5]; } },
        { text: 'addi x5, x5, −1', code: i(-1, 5, 0, 5, 0x13), run: x => { x[5] -= 1; } },
        { text: 'bne x5, x0, −8', code: b(-8, 0, 5, 1, 0x63), run: x => x[5] !== 0 ? 1 : undefined },
      ];
      const trace = [], x = { 5: 0, 6: 0 };
      for (let pc = 0; pc < 4;) { const jump = program[pc].run(x); trace.push({ pc, x5: x[5], x6: x[6] }); pc = jump ?? pc + 1; }

      const fields = [25, 20, 15, 12, 7]; // where funct7, rs2, rs1, funct3 and rd end
      const lines = program.map(({ code }, row) => Array.from({ length: 32 }, (_, k) => {
        const bit = 31 - k, left = k * 11 + fields.filter(f => bit < f).length * 4;
        return add(svg, 'rect', { x: left, y: row * 27, width: 9, height: 20, rx: 1, 'data-bit': code >>> bit & 1 });
      }));
      const text = add(svg, 'text', { ...label, x: 0, y: 144, 'font-size': 23 });
      const registers = [272, 372].map(x => add(svg, 'text', { ...label, x, y: 144, 'font-size': 23, 'text-anchor': 'end' }));
      return t => {
        const { pc, x5, x6 } = trace[Math.min(trace.length - 1, Math.floor(t * trace.length))];
        lines.forEach((bits, row) => bits.forEach(el => el.setAttribute('fill', el.dataset.bit === '1' ? (row === pc ? INK : 'rgb(11 11 14 / .34)') : (row === pc ? '#fff' : LIGHT))));
        text.textContent = program[pc].text;
        registers[0].textContent = `x5 = ${x5}`;
        registers[1].textContent = `x6 = ${x6}`;
      };
    },

    // The same 200 work items: eight at a time on a CPU, all at once on a GPU.
    gpu(svg) {
      svg.setAttribute('viewBox', '0 0 372 168');
      const make = left => Array.from({ length: 200 }, (_, k) => add(svg, 'rect', { x: left + k % 20 * 8.8, y: Math.floor(k / 20) * 12.6, width: 6.8, height: 10.6, rx: 1 }));
      const cpu = make(0), gpu = make(198);
      const units = { en: ['step', 'steps'], de: ['Schritt', 'Schritte'], 'zh-Hant': ['步', '步'] };
      const counter = (x, name) => {
        const spans = translated(add(svg, 'text', { ...label, x, y: 153, 'font-size': 22 }), units);
        return n => spans.forEach(el => { const lang = el.getAttribute('lang'); el.textContent = `${name}${lang === 'zh-Hant' ? '：' : ', '}${n} ${units[lang][n > 1 ? 1 : 0]}`; });
      };
      const cpuSteps = counter(0, 'CPU'), gpuSteps = counter(198, 'GPU');
      const paint = (items, done, active) => items.forEach((el, k) => el.setAttribute('fill', k < done ? INK : k < done + active ? '#fff' : LIGHT));
      return t => {
        const step = Math.floor(t * 25.99);
        paint(cpu, step * 8, 8);
        paint(gpu, step >= 2 ? 200 : 0, 200);
        cpuSteps(Math.min(25, step + 1));
        gpuSteps(1);
      };
    },

    // A 3 × 3 convolution window reads 晶圓, the Chinese word for wafer.
    glyphs(svg) {
      svg.setAttribute('viewBox', '0 0 312 168');
      const bitmaps = [
        ['..................', '....##########....', '....#........#....', '....#........#....', '....##########....', '....#........#....', '....#........#....', '....##########....', '..................', '..######..######..', '..#....#..#....#..', '..#....#..#....#..', '..######..######..', '..#....#..#....#..', '..#....#..#....#..', '..######..######..', '..................'],
        ['.################.', '.#..............#.', '.#...########...#.', '.#...#......#...#.', '.#...########...#.', '.#..............#.', '.#..##########..#.', '.#..#........#..#.', '.#..##########..#.', '.#..#........#..#.', '.#..##########..#.', '.#..#........#..#.', '.#..##########..#.', '.#....##..##....#.', '.#..##......##..#.', '.#..............#.', '.################.'],
      ];
      const p = 6.6, cells = [];
      bitmaps.forEach((rows, n) => rows.forEach((line, y) => [...line].forEach((c, x) => {
        cells.push({ on: c === '#', x: x + n * 19, y, el: add(svg, 'rect', { x: 32 + (x + n * 19) * p, y: y * p, width: p - 1.2, height: p - 1.2 }) });
      })));
      const box = add(svg, 'rect', { width: 3 * p + .8, height: 3 * p + .8, fill: 'none', stroke: '#fff', 'stroke-width': 2.4 });
      const word = add(svg, 'text', { ...label, x: 156, y: 156, 'font-size': 25, 'font-weight': 700, 'text-anchor': 'middle' });
      translated(word, { en: '晶圓, wafer', de: '晶圓, Wafer', 'zh-Hant': '晶圓' });
      return t => {
        const scan = clamp(t / .82), row = Math.min(5, Math.floor(scan * 6)), along = scan * 6 - row;
        const col = (row % 2 ? 1 - along : along) * 34;
        cells.forEach(c => {
          const band = Math.floor(c.y / 3), seen = band < row || (band === row && (row % 2 ? c.x >= col : c.x <= col + 3)) || scan === 1;
          c.el.setAttribute('fill', c.on ? (seen ? INK : 'rgb(11 11 14 / .3)') : LIGHT);
        });
        box.setAttribute('x', 32 + col * p - 1); box.setAttribute('y', Math.min(row * 3, 14) * p - 1);
        box.style.opacity = scan < 1 ? 1 : 0;
        word.style.opacity = clamp((t - .84) / .12);
      };
    },

    // A B+ tree answers "find 17, then read on up to 31": one path down, then along the leaves.
    btree(svg) {
      svg.setAttribute('viewBox', '0 0 312 168');
      const s = 30, leaves = [[2, 5, 9], [13, 17, 19], [27, 31, 40]].map((keys, n) => ({ keys, x: n * 108 }));
      const edges = [0, 1, 2].map(n => add(svg, 'path', { d: `M${126 + n * 30} 47 C${126 + n * 30} 84 ${leaves[n].x + 48} 74 ${leaves[n].x + 48} 107`, fill: 'none', stroke: INK }));
      const hops = [0, 1].map(n => add(svg, 'path', { d: `M${leaves[n].x + 97} 124 h9`, stroke: INK, 'stroke-width': 2.4 }));
      const cell = (x, y, key) => {
        const group = add(svg, 'g', {}), rect = add(group, 'rect', { x, y, width: s, height: s, rx: 2 });
        const text = add(group, 'text', { ...label, x: x + s / 2, y: y + 21, 'font-size': 17, 'text-anchor': 'middle' }, key);
        return { key, on: hit => { rect.setAttribute('fill', hit ? INK : 'rgb(255 255 255 / .62)'); text.setAttribute('fill', hit ? '#fff' : INK); } };
      };
      const top = [13, 27].map((key, k) => cell(125 + k * 32, 16, key));
      const bottom = leaves.flatMap(leaf => leaf.keys.map((key, k) => cell(leaf.x + k * 33, 108, key)));
      return t => {
        top.forEach(c => c.on(t > .1 && c.key === 13));
        edges.forEach((e, n) => e.setAttribute('stroke-width', n === 1 && t > .3 ? 5 : 1.6));
        const read = t < .5 ? 0 : 1 + Math.floor((t - .5) / .1), result = [17, 19, 27, 31];
        bottom.forEach(c => { const at = result.indexOf(c.key); c.on(at >= 0 && at < read); });
        hops[1].setAttribute('stroke-width', read > 2 ? 5 : 2.4);
      };
    },

    // Seidel's idea in the plane: add one constraint after another, the optimum moves only if it is cut off.
    lp(svg) {
      svg.setAttribute('viewBox', '0 0 312 168');
      const constraints = [[270, 66], [200, 104], [-14, 112], [96, 78], [42, 92], [152, 98], [68, 76]].map(([deg, distance]) => {
        const a = deg * Math.PI / 180;
        return { n: [Math.cos(a), -Math.sin(a)], distance };
      });
      const centre = [156, 88], goal = [.42, -.91];
      const area = add(svg, 'polygon', { fill: 'rgb(255 255 255 / .55)' });
      const lines = constraints.map(() => add(svg, 'line', { stroke: INK, 'stroke-width': 1.8 }));
      add(svg, 'path', { d: 'M136 124 L154 85 M142 93 L154 85 L157 99', fill: 'none', stroke: INK, 'stroke-width': 2.6, 'stroke-linecap': 'round' }); // objective
      const dot = add(svg, 'circle', { r: 8, fill: INK, stroke: '#fff', 'stroke-width': 3 });
      const clip = (polygon, n, d) => polygon.flatMap((p, i) => {
        const q = polygon[(i + 1) % polygon.length], a = p[0] * n[0] + p[1] * n[1] - d, b = q[0] * n[0] + q[1] * n[1] - d, out = [];
        if (a <= 0) out.push(p);
        if (a * b < 0) out.push([p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]);
        return out;
      });
      return t => {
        let polygon = [[-300, -300], [600, -300], [600, 500], [-300, 500]];
        constraints.forEach(({ n, distance }, i) => {
          const p = ease(clamp(t * constraints.length * 1.04 - i)), offset = distance + (1 - p) * 260, d = centre[0] * n[0] + centre[1] * n[1] + offset;
          polygon = clip(polygon, n, d);
          const foot = [centre[0] + n[0] * offset, centre[1] + n[1] * offset];
          lines[i].setAttribute('x1', foot[0] - n[1] * 400); lines[i].setAttribute('y1', foot[1] + n[0] * 400);
          lines[i].setAttribute('x2', foot[0] + n[1] * 400); lines[i].setAttribute('y2', foot[1] - n[0] * 400);
        });
        area.setAttribute('points', polygon.map(p => p.map(v => v.toFixed(1)).join()).join(' '));
        const best = polygon.reduce((m, p) => p[0] * goal[0] + p[1] * goal[1] > m[0] * goal[0] + m[1] * goal[1] ? p : m);
        dot.setAttribute('cx', best[0]); dot.setAttribute('cy', best[1]);
      };
    },
  };

  const duration = { riscv: 5200, gpu: 3800, glyphs: 3800, btree: 3000, lp: 3800 };
  $$('.project').forEach(card => {
    const name = card.dataset.visual, svg = add($('.visual', card), 'svg', { preserveAspectRatio: 'xMidYMid meet' });
    const draw = pictures[name](svg);
    if (reduced.matches) return draw(1);
    let running = false;
    const run = timeline(duration[name], draw, () => { running = false; });
    const start = () => { if (!running) { running = true; run(); } };
    draw(0);
    whenVisible($('.visual', card), .7, start);
    $('.visual', card).addEventListener('pointerenter', start);
    $('.visual', card).addEventListener('click', start);
  });
}
