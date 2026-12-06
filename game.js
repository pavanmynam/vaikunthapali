// వైకుంఠపాళి (Paramapadam) – snakes & ladders, Telugu style.
// Plain JS, no build step. Pass-and-play on one phone, any player can be the computer.
(() => {
  'use strict'

  // Ladders: good qualities lift you up. Snakes: bad qualities pull you down.
  const LADDERS = [
    { from: 4, to: 25, te: 'దానం', en: 'Charity' },
    { from: 13, to: 46, te: 'భక్తి', en: 'Devotion' },
    { from: 33, to: 49, te: 'సత్యం', en: 'Truth' },
    { from: 42, to: 63, te: 'దయ', en: 'Kindness' },
    { from: 50, to: 69, te: 'ఓర్పు', en: 'Patience' },
    { from: 62, to: 81, te: 'విద్య', en: 'Learning' },
    { from: 74, to: 92, te: 'ధర్మం', en: 'Righteousness' },
  ]
  const SNAKES = [
    { from: 27, to: 5, te: 'కోపం', en: 'Anger' },
    { from: 40, to: 3, te: 'అసూయ', en: 'Envy' },
    { from: 43, to: 18, te: 'అబద్ధం', en: 'Lying' },
    { from: 54, to: 31, te: 'దురాశ', en: 'Greed' },
    { from: 66, to: 45, te: 'గర్వం', en: 'Pride' },
    { from: 76, to: 58, te: 'సోమరితనం', en: 'Laziness' },
    { from: 89, to: 53, te: 'మోసం', en: 'Cheating' },
    { from: 99, to: 41, te: 'అహంకారం', en: 'Ego' },
  ]
  const JUMP = new Map([...LADDERS.map((l) => [l.from, { ...l, kind: 'ladder' }]), ...SNAKES.map((s) => [s.from, { ...s, kind: 'snake' }])])
  const COLORS = ['#e53935', '#1e88e5', '#43a047', '#fb8c00']
  const DEFAULT_NAMES = ['అమ్మ', 'నాన్న', 'అక్క', 'తమ్ముడు']
  const SNAKE_COLORS = [['#2e7d32', '#a5d6a7'], ['#6a1b9a', '#ce93d8'], ['#c62828', '#ffab91'], ['#00695c', '#80cbc4'], ['#ef6c00', '#ffe082'], ['#283593', '#9fa8da'], ['#4e342e', '#bcaaa4'], ['#ad1457', '#f48fb1']]
  const SAVE = 'vaikunthapali_v1'
  const $ = (id) => document.getElementById(id)
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  // ---------- board geometry (percent of board) ----------
  function cellXY(n) {
    const row = Math.floor((n - 1) / 10)
    let col = (n - 1) % 10
    if (row % 2 === 1) col = 9 - col
    return { x: col * 10 + 5, y: (9 - row) * 10 + 5 }
  }

  // ---------- sound (tiny Web Audio beeps, no files) ----------
  let soundOn = localStorage.getItem('vp_sound') !== 'off'
  let ac = null
  function tone(freq, dur = 0.08, type = 'sine', vol = 0.12, when = 0) {
    if (!soundOn) return
    try {
      ac ||= new (window.AudioContext || window.webkitAudioContext)()
      const t = ac.currentTime + when
      const o = ac.createOscillator(), g = ac.createGain()
      o.type = type; o.frequency.setValueAtTime(freq, t)
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02)
    } catch { /* no audio */ }
  }
  const sfx = {
    step: () => tone(660, 0.05, 'triangle', 0.08),
    dice: () => tone(200 + Math.random() * 300, 0.03, 'square', 0.04),
    ladder: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'triangle', 0.12, i * 0.09)),
    snake: () => [600, 480, 380, 300, 220].forEach((f, i) => tone(f, 0.14, 'sawtooth', 0.06, i * 0.1)),
    win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.14, i * 0.14)),
    no: () => tone(180, 0.18, 'square', 0.06),
  }

  // ---------- state ----------
  let setup = { n: 2, players: DEFAULT_NAMES.map((name, i) => ({ name, cpu: i === 1 })), needOne: false, exact: true }
  let S = null // { players:[{name,color,cpu,pos}], turn, sixes, needOne, exact, winner }
  let busy = false

  function save() { try { localStorage.setItem(SAVE, JSON.stringify(S)) } catch { /* ignore */ } }
  function loadSaved() { try { const s = JSON.parse(localStorage.getItem(SAVE)); return s && s.players && s.winner == null ? s : null } catch { return null } }

  // ---------- setup screen ----------
  function renderSetup() {
    document.querySelectorAll('#count button').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === setup.n))
    const rows = $('playerRows')
    rows.innerHTML = ''
    for (let i = 0; i < setup.n; i++) {
      const p = setup.players[i]
      const row = document.createElement('div')
      row.className = 'prow'
      row.innerHTML = `<span class="dot" style="background:${COLORS[i]}"></span>
        <input maxlength="14" value="${escapeHtml(p.name)}" placeholder="పేరు · Name" aria-label="Player ${i + 1} name" />
        <button class="who ${p.cpu ? 'cpu' : ''}">${p.cpu ? '🤖 కంప్యూటర్' : '🙂 మనిషి'}</button>`
      row.querySelector('input').oninput = (e) => { p.name = e.target.value }
      row.querySelector('input').onfocus = (e) => e.target.select()
      row.querySelector('.who').onclick = () => { p.cpu = !p.cpu; renderSetup() }
      rows.appendChild(row)
    }
    $('needOne').checked = setup.needOne
    $('exact').checked = setup.exact
    $('resume').hidden = !loadSaved()
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) }

  function newGame() {
    const players = setup.players.slice(0, setup.n).map((p, i) => ({
      name: (p.name || '').trim() || DEFAULT_NAMES[i], color: COLORS[i], cpu: p.cpu, pos: 0,
    }))
    if (players.every((p) => p.cpu)) players[0].cpu = false
    S = { players, turn: 0, sixes: 0, needOne: setup.needOne, exact: setup.exact, winner: null }
    try { localStorage.setItem('vp_setup', JSON.stringify(setup)) } catch { /* ignore */ }
    startGame()
  }
  function startGame() {
    $('setup').hidden = true
    $('game').hidden = false
    $('win').hidden = true
    busy = false
    renderPlayers(); renderTokens()
    say(`${who()} గారు, పాచిక వేయండి!`)
    save()
    nextTurnReady()
  }

  // ---------- board ----------
  function buildBoard() {
    const cells = $('cells')
    const vv = new Map()
    LADDERS.forEach((l) => vv.set(l.from, ['good', l.te]))
    SNAKES.forEach((s) => vv.set(s.from, ['bad', s.te]))
    for (let r = 9; r >= 0; r--) {
      for (let c = 0; c < 10; c++) {
        const n = r * 10 + (r % 2 === 0 ? c + 1 : 10 - c)
        const d = document.createElement('div')
        if (n === 100) {
          d.className = 'cell home'
          d.innerHTML = '<span class="om">🛕</span>వైకుంఠం'
        } else {
          d.className = `cell c${(n * 7 + r) % 5}`
          d.textContent = n
          if (vv.has(n)) {
            const [k, t] = vv.get(n)
            const s = document.createElement('span'); s.className = 'vv ' + k; s.textContent = t; d.appendChild(s)
          }
        }
        cells.appendChild(d)
      }
    }
    drawArt()
  }

  function drawArt() {
    const svg = $('art')
    let out = '<defs>'
    SNAKE_COLORS.forEach(([a, b], i) => { out += `<linearGradient id="sg${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient>` })
    out += '</defs>'
    for (const l of LADDERS) out += ladderSvg(cellXY(l.from), cellXY(l.to))
    SNAKES.forEach((s, i) => { out += snakeSvg(cellXY(s.from), cellXY(s.to), i) })
    svg.innerHTML = out
  }

  function ladderSvg(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy)
    const nx = -dy / len * 1.7, ny = dx / len * 1.7
    // shorten a little so the ends sit inside the squares
    const sx = a.x + dx * 0.04, sy = a.y + dy * 0.04, ex = b.x - dx * 0.04, ey = b.y - dy * 0.04
    let s = `<g class="ladder">`
    const rail = (o) => `<line x1="${sx + nx * o}" y1="${sy + ny * o}" x2="${ex + nx * o}" y2="${ey + ny * o}" stroke="#7a4a12" stroke-width="1.1" stroke-linecap="round"/>`
    const rungs = Math.max(3, Math.round(len / 3.6))
    for (let i = 1; i < rungs; i++) {
      const t = i / rungs, x = sx + (ex - sx) * t, y = sy + (ey - sy) * t
      s += `<line x1="${x + nx}" y1="${y + ny}" x2="${x - nx}" y2="${y - ny}" stroke="#b8792b" stroke-width=".8" stroke-linecap="round"/>`
    }
    s += `<g opacity=".25">${rail(1).replace('#7a4a12', '#000').replace('1.1', '1.6')}${rail(-1).replace('#7a4a12', '#000').replace('1.1', '1.6')}</g>`
    s += rail(1) + rail(-1) + '</g>'
    return s
  }

  function snakeSvg(head, tail, i) {
    const dx = tail.x - head.x, dy = tail.y - head.y, len = Math.hypot(dx, dy)
    const nx = -dy / len, ny = dx / len
    const waves = Math.max(1.5, len / 14), amp = Math.min(3.2, 1.4 + len / 25)
    const pts = []
    const N = 40
    for (let k = 0; k <= N; k++) {
      const t = k / N
      const fade = Math.sin(Math.PI * Math.min(1, t * 1.15)) // calmer near head and tail
      const off = Math.sin(t * Math.PI * 2 * waves) * amp * fade
      pts.push([head.x + dx * t + nx * off, head.y + dy * t + ny * off])
    }
    const d = 'M' + pts.map((p) => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join(' L')
    const [c1] = SNAKE_COLORS[i % SNAKE_COLORS.length]
    const ang = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]) * 180 / Math.PI + 180
    return `<g class="snake">
      <path d="${d}" fill="none" stroke="rgba(0,0,0,.28)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" transform="translate(.5 .7)"/>
      <path d="${d}" fill="none" stroke="${c1}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${d}" fill="none" stroke="url(#sg${i % SNAKE_COLORS.length})" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${d}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width=".5" stroke-dasharray="1 2.2" stroke-linecap="round"/>
      <g transform="translate(${head.x} ${head.y}) rotate(${ang})">
        <ellipse cx="0" cy="0" rx="3" ry="2.3" fill="${c1}" stroke="rgba(0,0,0,.35)" stroke-width=".3"/>
        <circle cx=".9" cy="-1" r=".65" fill="#fff"/><circle cx="1.05" cy="-1" r=".32" fill="#111"/>
        <circle cx=".9" cy="1" r=".65" fill="#fff"/><circle cx="1.05" cy="1" r=".32" fill="#111"/>
        <path d="M2.9 0 L4.4 0 M4.4 0 L5.1 -.5 M4.4 0 L5.1 .5" stroke="#e53935" stroke-width=".35" stroke-linecap="round"/>
      </g>
    </g>`
  }

  // ---------- tokens & players ----------
  const tokenEls = []
  function renderTokens(slideIdx = -1) {
    const layer = $('tokens')
    S.players.forEach((p, i) => {
      let el = tokenEls[i]
      if (!el) {
        el = document.createElement('div'); el.className = 'token'; layer.appendChild(el); tokenEls[i] = el
      }
      el.style.background = p.color
      el.textContent = (p.name || '?').slice(0, 1)
      el.classList.toggle('slide', i === slideIdx)
      el.classList.toggle('active', i === S.turn && S.winner == null)
      const same = S.players.map((q, j) => [q, j]).filter(([q]) => q.pos === p.pos)
      const k = same.findIndex(([, j]) => j === i)
      let x, y
      if (p.pos === 0) { x = 8 + i * 9; y = 106 } else {
        ({ x, y } = cellXY(p.pos))
        if (same.length > 1) { x += (k % 2 ? 2 : -2); y += (k > 1 ? 2 : -2) }
      }
      el.style.left = x + '%'; el.style.top = y + '%'
    })
    for (let i = S.players.length; i < tokenEls.length; i++) tokenEls[i].remove()
    tokenEls.length = S.players.length
  }
  function renderPlayers() {
    $('players').innerHTML = S.players.map((p, i) =>
      `<div class="pl ${i === S.turn && S.winner == null ? 'turn' : ''}"><span class="dot" style="background:${p.color}"></span><span class="nm">${p.cpu ? '🤖 ' : ''}${escapeHtml(p.name)}</span><span class="ps">${p.pos || '–'}</span></div>`).join('')
  }
  const who = () => escapeHtml(S.players[S.turn].name)
  function say(html) { $('msg').innerHTML = html }

  // ---------- dice ----------
  const FACES = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
  function showDie(n) {
    const d = $('dice')
    if (!d.children.length) for (let i = 0; i < 9; i++) { const p = document.createElement('span'); p.className = 'pip'; d.appendChild(p) }
    ;[...d.children].forEach((p, i) => p.classList.toggle('on', FACES[n].includes(i)))
    d.classList.toggle('six', n === 6)
  }
  async function rollDie() {
    const d = $('dice')
    d.classList.remove('ready'); d.classList.add('rolling')
    for (let i = 0; i < 9; i++) { showDie(1 + Math.floor(Math.random() * 6)); sfx.dice(); await sleep(55 + i * 8) }
    const buf = new Uint32Array(1); crypto.getRandomValues(buf)
    const v = 1 + (buf[0] % 6)
    showDie(v); d.classList.remove('rolling')
    return v
  }
  function nextTurnReady() {
    renderPlayers(); renderTokens()
    const p = S.players[S.turn]
    const d = $('dice')
    d.disabled = p.cpu
    d.classList.toggle('ready', !p.cpu)
    if (p.cpu) setTimeout(play, 1400) // humans: no timer, the game waits for their tap
  }

  // ---------- one turn ----------
  async function play() {
    if (busy || !S || S.winner != null) return
    busy = true
    $('dice').disabled = true
    const p = S.players[S.turn]
    const v = await rollDie()
    let extra = v === 6
    if (v === 6) S.sixes++; else S.sixes = 0

    if (S.sixes === 3) {
      sfx.no(); say(`${who()}: మూడు సార్లు 6! ఈ వంతు పోయింది 😅`)
      S.sixes = 0; extra = false
    } else if (p.pos === 0 && S.needOne && v !== 1) {
      say(`${who()}: ${v} పడింది. మొదలుపెట్టడానికి <b>1</b> పడాలి.`)
      extra = false
    } else if (p.pos + v > 100 && S.exact) {
      sfx.no(); say(`${who()}: ${v} పడింది. వైకుంఠం చేరడానికి సరిగ్గా <b>${100 - p.pos}</b> పడాలి.`)
    } else {
      const target = Math.min(100, p.pos + v)
      say(`${who()}: <b>${v}</b> పడింది!`)
      for (let n = p.pos + 1; n <= target; n++) { p.pos = n; renderTokens(); sfx.step(); await sleep(190) }
      const j = JUMP.get(p.pos)
      if (j) {
        await sleep(250)
        if (j.kind === 'ladder') {
          sfx.ladder(); say(`🪜 <span class="good">${j.te}</span> (${j.en}) – ${who()} ${j.from} నుంచి ${j.to} కి ఎక్కారు!`)
        } else {
          sfx.snake(); say(`🐍 <span class="bad">${j.te}</span> (${j.en}) – అయ్యో! ${who()} ${j.from} నుంచి ${j.to} కి జారారు.`)
        }
        p.pos = j.to
        renderTokens(S.turn)
        await sleep(950)
        renderTokens()
      }
      if (p.pos === 100) {
        S.winner = S.turn
        save(); renderPlayers(); renderTokens()
        busy = false
        return win(p)
      }
    }
    if (extra && S.sixes > 0) {
      await sleep(350)
      say($('msg').innerHTML + ' <b>6 పడింది – మళ్ళీ వేయండి!</b>')
    } else {
      S.turn = (S.turn + 1) % S.players.length
      S.sixes = 0
      await sleep(500)
      if (!S.players[S.turn].cpu) say($('msg').innerHTML + `<br>ఇప్పుడు ${who()} వంతు.`)
    }
    save()
    busy = false
    nextTurnReady()
  }

  // ---------- win ----------
  function win(p) {
    sfx.win()
    $('winText').innerHTML = `${escapeHtml(p.name)} గెలిచారు! 🎉`
    $('win').hidden = false
    confetti()
    try { localStorage.removeItem(SAVE) } catch { /* ignore */ }
  }
  function confetti() {
    const c = $('confetti'), ctx = c.getContext('2d')
    c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio
    const bits = Array.from({ length: 160 }, () => ({
      x: Math.random() * c.width, y: -Math.random() * c.height * 0.5, r: (4 + Math.random() * 6) * devicePixelRatio,
      vx: (Math.random() - 0.5) * 3, vy: (2 + Math.random() * 4) * devicePixelRatio, a: Math.random() * 6, color: ['#f6b800', '#e53935', '#43a047', '#1e88e5', '#ab47bc', '#fff'][Math.floor(Math.random() * 6)],
    }))
    const end = Date.now() + 3500
    ;(function frame() {
      ctx.clearRect(0, 0, c.width, c.height)
      for (const b of bits) { b.x += b.vx; b.y += b.vy; b.a += 0.1; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.fillStyle = b.color; ctx.fillRect(-b.r / 2, -b.r / 4, b.r, b.r / 2); ctx.restore() }
      if (Date.now() < end) requestAnimationFrame(frame); else ctx.clearRect(0, 0, c.width, c.height)
    })()
  }

  // ---------- wiring ----------
  function init() {
    try { const s = JSON.parse(localStorage.getItem('vp_setup')); if (s?.players) setup = { ...setup, ...s } } catch { /* ignore */ }
    buildBoard()
    showDie(1)
    renderSetup()
    $('sound').textContent = soundOn ? '🔊' : '🔇'
    $('count').onclick = (e) => { const n = Number(e.target.dataset?.n); if (n) { setup.n = n; renderSetup() } }
    $('needOne').onchange = (e) => { setup.needOne = e.target.checked }
    $('exact').onchange = (e) => { setup.exact = e.target.checked }
    $('start').onclick = newGame
    $('resume').onclick = () => { const s = loadSaved(); if (s) { S = s; startGame() } }
    $('dice').onclick = () => { if (!S.players[S.turn].cpu) play() }
    $('sound').onclick = () => { soundOn = !soundOn; localStorage.setItem('vp_sound', soundOn ? 'on' : 'off'); $('sound').textContent = soundOn ? '🔊' : '🔇'; if (soundOn) sfx.step() }
    $('menu').onclick = () => { $('menuBox').hidden = false }
    $('help').onclick = () => { $('helpBox').hidden = false }
    $('closeHelp').onclick = () => { $('helpBox').hidden = true }
    // First visit: show the rules open on the setup screen.
    if (!localStorage.getItem('vp_seen_rules')) { $('rulesBox').open = true; localStorage.setItem('vp_seen_rules', '1') }
    $('closeMenu').onclick = () => { $('menuBox').hidden = true }
    $('restart').onclick = () => { $('menuBox').hidden = true; if (confirm('ఆట మళ్ళీ మొదలుపెట్టాలా? · Restart the game?')) { S.players.forEach((p) => { p.pos = 0 }); S.turn = 0; S.sixes = 0; S.winner = null; startGame() } }
    $('toSetup').onclick = () => { $('menuBox').hidden = true; toSetup() }
    $('again').onclick = () => { S.players.forEach((p) => { p.pos = 0 }); S.turn = 0; S.sixes = 0; S.winner = null; startGame() }
    $('newGame').onclick = toSetup
    document.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !$('game').hidden && $('win').hidden && $('menuBox').hidden && $('helpBox').hidden) { e.preventDefault(); if (!S.players[S.turn].cpu) play() } })
  }
  function toSetup() { $('win').hidden = true; $('game').hidden = true; $('setup').hidden = false; renderSetup() }

  // test hook (used only for automated play-testing)
  window.__vp = { get state() { return S }, cellXY, LADDERS, SNAKES }
  init()
})()
