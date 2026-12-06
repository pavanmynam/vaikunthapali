// Vaikunthapali (Paramapadam) – snakes & ladders, the ancient game of virtues and vices.
// Plain JS, no build step. Pass-and-play on one device; any player can be the computer.
(() => {
  'use strict'

  // Ladders: virtues lift you up. Snakes: vices pull you down.
  const LADDERS = [
    { from: 4, to: 25, en: 'Charity' },
    { from: 13, to: 46, en: 'Devotion' },
    { from: 33, to: 49, en: 'Truth' },
    { from: 42, to: 63, en: 'Kindness' },
    { from: 50, to: 69, en: 'Patience' },
    { from: 62, to: 81, en: 'Learning' },
    { from: 74, to: 92, en: 'Righteousness' },
  ]
  const SNAKES = [
    { from: 27, to: 5, en: 'Anger' },
    { from: 40, to: 3, en: 'Envy' },
    { from: 43, to: 18, en: 'Lying' },
    { from: 54, to: 31, en: 'Greed' },
    { from: 66, to: 45, en: 'Pride' },
    { from: 76, to: 58, en: 'Laziness' },
    { from: 89, to: 53, en: 'Cheating' },
    { from: 99, to: 41, en: 'Ego' },
  ]
  const JUMP = new Map([...LADDERS.map((l) => [l.from, { ...l, kind: 'ladder' }]), ...SNAKES.map((s) => [s.from, { ...s, kind: 'snake' }])])
  const COLORS = ['#e53935', '#1e88e5', '#2e9d4f', '#f9a825']
  const TITLES = ['Mr.', 'Mrs.', 'Ms.', 'Miss', 'Master', '']
  const DEFAULT_TITLES = ['Mr.', 'Mrs.', 'Mr.', 'Mrs.']
  // [body, pattern] – python green, brown, krait, coral red, teal, royal purple, sand, deep blue
  const SNAKE_SKIN = [['#2f6b2a', '#a5d66a'], ['#4a3018', '#d9ad6a'], ['#151515', '#f2c230'], ['#8e1b1b', '#ff9a72'], ['#1d5563', '#86e0d3'], ['#4a148c', '#d6a3ec'], ['#6d4c2f', '#ffd28a'], ['#0d3b66', '#93d2f0']]
  const SAVE = 'vaikunthapali_v2'
  const SETUP = 'vp_setup2'
  const $ = (id) => document.getElementById(id)
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  // ---------- board geometry (percent of board) ----------
  function cellXY(n) {
    const row = Math.floor((n - 1) / 10)
    let col = (n - 1) % 10
    if (row % 2 === 1) col = 9 - col
    return { x: col * 10 + 5, y: (9 - row) * 10 + 5 }
  }

  // ---------- sound: everything is synthesised with Web Audio, no files ----------
  let soundOn = localStorage.getItem('vp_sound') !== 'off'
  let ac = null, noiseBuf = null
  function audio() {
    if (!soundOn) return null
    try {
      ac ||= new (window.AudioContext || window.webkitAudioContext)()
      if (ac.state === 'suspended') ac.resume()
      if (!noiseBuf) {
        noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
        const d = noiseBuf.getChannelData(0)
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      }
      return ac
    } catch { return null }
  }
  function out(a, pan) {
    if (!pan || !a.createStereoPanner) return a.destination
    const p = a.createStereoPanner(); p.pan.value = pan; p.connect(a.destination); return p
  }
  function tone(freq, dur = 0.08, type = 'sine', vol = 0.12, when = 0, slideTo = 0, pan = 0) {
    const a = audio(); if (!a) return
    const t = a.currentTime + when
    const o = a.createOscillator(), g = a.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t)
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(out(a, pan)); o.start(t); o.stop(t + dur + 0.03)
  }
  function noise({ dur = 0.1, type = 'bandpass', freq = 800, q = 1, vol = 0.2, when = 0, attack = 0.005, pan = 0, sweepTo = 0 }) {
    const a = audio(); if (!a) return null
    const t = a.currentTime + when
    const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true
    const f = a.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur)
    const g = a.createGain()
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(f).connect(g).connect(out(a, pan))
    s.start(t, Math.random()); s.stop(t + dur + 0.05)
    return g
  }
  let foot = 0
  const sfx = {
    // a person's footstep: soft heel thud + a little scuff, alternating left/right
    step() {
      foot ^= 1
      const pan = foot ? -0.25 : 0.25
      noise({ dur: 0.11, type: 'lowpass', freq: 380 + Math.random() * 120, q: 0.8, vol: 0.55, pan })
      tone(85 + Math.random() * 15, 0.07, 'sine', 0.35, 0, 55, pan)
      noise({ dur: 0.05, type: 'highpass', freq: 2600, vol: 0.05, when: 0.03, pan })
    },
    // the computer's pawn ticks instead of walking
    robot() { tone(940, 0.035, 'square', 0.035); tone(620, 0.04, 'square', 0.03, 0.035) },
    // one rung of a wooden ladder: knock + creak, rising as you climb
    rung(k) {
      tone(240 + k * 22, 0.08, 'triangle', 0.2)
      noise({ dur: 0.05, type: 'bandpass', freq: 1700 + k * 60, q: 4, vol: 0.18 })
      noise({ dur: 0.09, type: 'lowpass', freq: 420, vol: 0.3, when: 0.02 })
    },
    // a wooden ladder being lifted and swung into place
    creak() {
      noise({ dur: 0.9, type: 'bandpass', freq: 500, q: 6, vol: 0.12, attack: 0.1, sweepTo: 1400 })
      tone(180, 0.9, 'sawtooth', 0.02, 0, 260)
    },
    thud() { tone(95, 0.18, 'sine', 0.5, 0, 50); noise({ dur: 0.14, type: 'lowpass', freq: 500, vol: 0.45 }); noise({ dur: 0.06, type: 'bandpass', freq: 1900, q: 3, vol: 0.18, when: 0.02 }) },
    top() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.25, 'sine', 0.12, i * 0.07)) },
    // a snake: hiss + rattle, then the long slide down
    hiss(dur) {
      const a = audio(); if (!a) return
      const g = noise({ dur: 0.65, type: 'bandpass', freq: 5200, q: 0.9, vol: 0.32, attack: 0.04 })
      if (g) { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = 22; lg.gain.value = 0.12; l.connect(lg).connect(g.gain); l.start(); l.stop(a.currentTime + 0.7) }
      noise({ dur: dur / 1000, type: 'bandpass', freq: 3800, q: 0.6, vol: 0.14, when: 0.55, attack: 0.15, sweepTo: 900 })
      tone(520, dur / 1000, 'sawtooth', 0.035, 0.55, 110)
    },
    bite() { noise({ dur: 0.08, type: 'highpass', freq: 1800, vol: 0.4 }); tone(320, 0.18, 'square', 0.06, 0, 140) },
    // swallowed: a big wet gulp, glugs as it goes down, a pop out of the tail
    gulp() {
      tone(280, 0.3, 'sine', 0.5, 0, 70)
      noise({ dur: 0.28, type: 'lowpass', freq: 320, vol: 0.45 })
      tone(150, 0.22, 'sine', 0.35, 0.16, 55)
      noise({ dur: 0.08, type: 'bandpass', freq: 900, q: 5, vol: 0.2, when: 0.05 })
    },
    glug() { tone(110 + Math.random() * 50, 0.16, 'sine', 0.3, 0, 60); noise({ dur: 0.12, type: 'lowpass', freq: 260, vol: 0.22 }) },
    pop() { tone(360, 0.14, 'sine', 0.4, 0, 980); noise({ dur: 0.04, type: 'highpass', freq: 3000, vol: 0.25 }); tone(140, 0.12, 'sine', 0.3, 0.12, 80) },
    rattle() { for (let i = 0; i < 7; i++) noise({ dur: 0.03, type: 'bandpass', freq: 2500 + Math.random() * 2500, q: 2, vol: 0.25, when: i * 0.11 + Math.random() * 0.05 }) },
    land() { tone(140, 0.1, 'sine', 0.35, 0, 80); noise({ dur: 0.05, type: 'bandpass', freq: 2200, q: 3, vol: 0.2 }) },
    win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => { tone(f, 0.3, 'triangle', 0.13, i * 0.13); tone(f * 2, 0.4, 'sine', 0.04, i * 0.13) }) },
    no() { tone(220, 0.16, 'square', 0.05, 0, 150) },
  }

  // ---------- avatars: small flat portraits so everyone can see who is who ----------
  const KINDS = ['man', 'woman', 'boy', 'girl']
  const KIND_FOR_TITLE = { 'Mr.': 'man', 'Mrs.': 'woman', 'Ms.': 'woman', Miss: 'girl', Master: 'boy' }
  const kindOf = (p) => (p.cpu ? 'robot' : p.kind || KIND_FOR_TITLE[p.title] || 'man')
  const SKIN = '#e0a878', SKIN2 = '#c98d5c', HAIR = '#2b1a12', INK = '#2a1a12'
  function avatarSvg(kind, color) {
    const bg = `<rect width="64" height="64" fill="${color}"/><circle cx="20" cy="10" r="38" fill="#fff" opacity=".2"/><circle cx="32" cy="70" r="30" fill="#000" opacity=".12"/>`
    if (kind === 'robot') {
      return `<svg viewBox="0 0 64 64" aria-hidden="true">${bg}
        <path d="M10 64 C12 50 20 46 32 46 C44 46 52 50 54 64Z" fill="#5c6b7a"/>
        <line x1="32" y1="8" x2="32" y2="15" stroke="#9aa7b4" stroke-width="2.5"/><circle cx="32" cy="7" r="3" fill="#ff5252"/>
        <rect x="17" y="15" width="30" height="27" rx="8" fill="#cfd8e0"/><rect x="17" y="15" width="30" height="27" rx="8" fill="none" stroke="#8796a5" stroke-width="1.5"/>
        <rect x="21" y="21" width="22" height="11" rx="5" fill="#22303c"/>
        <circle cx="27" cy="26.5" r="2.6" fill="#4fe3ff"/><circle cx="37" cy="26.5" r="2.6" fill="#4fe3ff"/>
        <rect x="26" y="35" width="12" height="2.4" rx="1.2" fill="#8796a5"/>
        <rect x="13" y="24" width="4" height="9" rx="2" fill="#9aa7b4"/><rect x="47" y="24" width="4" height="9" rx="2" fill="#9aa7b4"/></svg>`
    }
    const kid = kind === 'boy' || kind === 'girl'
    const female = kind === 'woman' || kind === 'girl'
    const shirt = { man: '#24365c', woman: '#9c1f4f', boy: '#16796b', girl: '#d6457f' }[kind]
    const fy = kid ? 31 : 29, fry = kid ? 12.5 : 13.5, frx = kid ? 12.5 : 12
    let back = '', front = '', extra = ''
    if (kind === 'man') {
      front = `<path d="M19.6 27 C18.6 15 25.5 10.5 32.5 10.5 C40.5 10.5 46.2 15.5 44.6 27 C43.4 21 40 18.2 32.5 18.6 C26 18.8 21.8 21.4 19.6 27Z" fill="${HAIR}"/>
        <path d="M26.5 34.2 Q32 31.6 37.5 34.2 Q32 35.6 26.5 34.2Z" fill="${HAIR}"/>
        <path d="M25 25.3 L29.5 24.6 M34.5 24.6 L39 25.3" stroke="${HAIR}" stroke-width="1.4" stroke-linecap="round"/>`
      extra = `<path d="M26 46 L32 53 L38 46" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" opacity=".9"/>`
    } else if (kind === 'woman') {
      back = `<path d="M16.5 31 C15.5 14 24 8.5 32 8.5 C40 8.5 48.5 14 47.5 31 L49 50 C45 52 41 48 41 48 L23 48 C23 48 19 52 15 50Z" fill="${HAIR}"/>`
      front = `<path d="M19.8 27 C20.5 16 27.5 12.5 32.5 12.5 C39 12.5 44.5 16.5 44.4 27 C41 20.5 36 18.6 32 18.6 C27.5 19.4 22.8 21.4 19.8 27Z" fill="${HAIR}"/>
        <circle cx="32" cy="22.6" r="1.2" fill="#d32f2f"/>`
      extra = `<circle cx="19.6" cy="34.5" r="1.7" fill="#f5c542"/><circle cx="44.4" cy="34.5" r="1.7" fill="#f5c542"/>
        <path d="M20 52 Q32 58 44 52" fill="none" stroke="#f5c542" stroke-width="1.6" opacity=".9"/>`
    } else if (kind === 'boy') {
      front = `<path d="M19.5 29 C18 18 24 13 28 14 L30 10.5 L33 13.5 L36.5 10.5 L37.5 14.2 C42.5 14 46.5 19 44.5 29 C43 23.5 39 21 32 21 C25.5 21 21.5 23.5 19.5 29Z" fill="${HAIR}"/>`
    } else {
      back = `<circle cx="16.5" cy="30" r="5.2" fill="${HAIR}"/><circle cx="47.5" cy="30" r="5.2" fill="${HAIR}"/>
        <path d="M14 23.5 l4 2.5 l-4 2.5Z M50 23.5 l-4 2.5 l4 2.5Z" fill="#ff7eb6"/>`
      front = `<path d="M19.6 29 C19.5 17.5 26.5 13.5 32.5 13.5 C39 13.5 45 17.5 44.4 29 C42 23.5 37.5 21.4 35 21.2 C33.5 23 29.5 23.4 27 22 C24 23 21.4 25.4 19.6 29Z" fill="${HAIR}"/>`
    }
    const eyeY = fy + 1, cheeks = female ? `<circle cx="25" cy="${fy + 5}" r="2.4" fill="#ff7b7b" opacity=".35"/><circle cx="39" cy="${fy + 5}" r="2.4" fill="#ff7b7b" opacity=".35"/>` : ''
    const lashes = female ? `<path d="M25.4 ${eyeY - 2.2} l-1 -1 M38.6 ${eyeY - 2.2} l1 -1" stroke="${INK}" stroke-width="1" stroke-linecap="round"/>` : ''
    return `<svg viewBox="0 0 64 64" aria-hidden="true">${bg}${back}
      <path d="M8 64 C10 50 19 45.5 32 45.5 C45 45.5 54 50 56 64Z" fill="${shirt}"/>${extra}
      <rect x="27.5" y="${fy + 8}" width="9" height="${kid ? 8 : 10}" rx="4" fill="${SKIN2}"/>
      <circle cx="${32 - frx}" cy="${fy + 1}" r="3" fill="${SKIN2}"/><circle cx="${32 + frx}" cy="${fy + 1}" r="3" fill="${SKIN2}"/>
      <ellipse cx="32" cy="${fy}" rx="${frx}" ry="${fry}" fill="${SKIN}"/>
      ${cheeks}
      <circle cx="27.4" cy="${eyeY}" r="${kid ? 1.9 : 1.6}" fill="${INK}"/><circle cx="36.6" cy="${eyeY}" r="${kid ? 1.9 : 1.6}" fill="${INK}"/>
      <circle cx="28" cy="${eyeY - 0.6}" r=".55" fill="#fff"/><circle cx="37.2" cy="${eyeY - 0.6}" r=".55" fill="#fff"/>
      ${lashes}
      <path d="M28.4 ${fy + 6.4} Q32 ${fy + 9.4} 35.6 ${fy + 6.4}" stroke="#8a3b2a" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      ${front}</svg>`
  }
  const avatar = (p, cls = '') => `<span class="av ${cls}" style="--ring:${p.color}">${avatarSvg(kindOf(p), p.color)}</span>`

  // ---------- state ----------
  const defaultSetup = () => ({ n: 2, players: DEFAULT_TITLES.map((title) => ({ title, kind: KIND_FOR_TITLE[title], name: '', cpu: false })), needOne: false, exact: true })
  let setup = defaultSetup()
  let S = null // { players:[{title,name,color,cpu,pos}], turn, sixes, needOne, exact, winner }
  let busy = false

  function save() { try { localStorage.setItem(SAVE, JSON.stringify(S)) } catch { /* ignore */ } }
  function loadSaved() { try { const s = JSON.parse(localStorage.getItem(SAVE)); return s && s.players && s.winner == null ? s : null } catch { return null } }
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) }
  function nameOf(p, i) {
    if (p.cpu) return p.name.trim() || 'Computer'
    const full = [p.title, p.name.trim()].filter(Boolean).join(' ')
    return full || `Player ${i + 1}`
  }

  // ---------- setup screen ----------
  function renderSetup() {
    document.querySelectorAll('#count button').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === setup.n))
    const rows = $('playerRows')
    rows.innerHTML = ''
    for (let i = 0; i < setup.n; i++) {
      const p = setup.players[i]
      const row = document.createElement('div')
      row.className = 'prow'
      row.innerHTML = `<button class="av pick" style="--ring:${COLORS[i]}" aria-label="Player ${i + 1} picture, tap to change" ${p.cpu ? 'disabled' : ''}>${avatarSvg(kindOf(p), COLORS[i])}</button>
        <select aria-label="Player ${i + 1} title" ${p.cpu ? 'hidden' : ''}>${TITLES.map((t) => `<option value="${t}" ${t === p.title ? 'selected' : ''}>${t || '—'}</option>`).join('')}</select>
        <input maxlength="16" value="${esc(p.name)}" placeholder="${p.cpu ? 'Computer' : 'Your name'}" aria-label="Player ${i + 1} name" autocomplete="off" />
        <button class="who ${p.cpu ? 'cpu' : ''}">${p.cpu ? '🤖 Computer' : '🙂 Human'}</button>`
      row.querySelector('select').onchange = (e) => { p.title = e.target.value; if (KIND_FOR_TITLE[p.title]) p.kind = KIND_FOR_TITLE[p.title]; renderSetup() }
      row.querySelector('.pick').onclick = () => { p.kind = KINDS[(KINDS.indexOf(kindOf(p)) + 1) % KINDS.length]; renderSetup() }
      row.querySelector('input').oninput = (e) => { p.name = e.target.value }
      row.querySelector('.who').onclick = () => { p.cpu = !p.cpu; renderSetup() }
      rows.appendChild(row)
    }
    $('needOne').checked = setup.needOne
    $('exact').checked = setup.exact
    $('resume').hidden = !loadSaved()
  }

  function newGame() {
    audio() // unlock sound on this tap (mobile browsers need a gesture)
    const players = setup.players.slice(0, setup.n).map((p, i) => ({ title: p.title, kind: p.kind || KIND_FOR_TITLE[p.title] || 'man', name: p.name.trim(), color: COLORS[i], cpu: p.cpu, pos: 0 }))
    if (players.every((p) => p.cpu)) players[0].cpu = false
    S = { players, turn: 0, sixes: 0, needOne: setup.needOne, exact: setup.exact, winner: null }
    try { localStorage.setItem(SETUP, JSON.stringify(setup)) } catch { /* ignore */ }
    startGame()
  }
  function startGame() {
    $('setup').hidden = true
    $('game').hidden = false
    $('win').hidden = true
    busy = false
    fillRules()
    renderPlayers(); renderTokens()
    save()
    nextTurnReady()
  }

  // ---------- board ----------
  const snakePts = new Map() // snake head cell -> body points, head to tail
  const ladderPts = new Map() // ladder foot cell -> rung points, bottom to top
  function buildBoard() {
    const cells = $('cells')
    const vv = new Map()
    LADDERS.forEach((l) => vv.set(l.from, ['good', l.en]))
    SNAKES.forEach((s) => vv.set(s.from, ['bad', s.en]))
    for (let r = 9; r >= 0; r--) {
      for (let c = 0; c < 10; c++) {
        const n = r * 10 + (r % 2 === 0 ? c + 1 : 10 - c)
        const d = document.createElement('div')
        if (n === 100) {
          d.className = 'cell home'
          d.innerHTML = '<span class="om">🛕</span>Vaikuntha'
        } else {
          const band = Math.floor(r / 2) % 2 ? 't' : ''
          d.className = `cell ${band}${(r + c) % 2 ? 'b' : 'a'}`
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

  const SVGNS = 'http://www.w3.org/2000/svg'
  const snakes = [] // live snake models, redrawn every frame so they slither
  const ladders = new Map() // foot cell -> { g, sx, sy, ang }
  function drawArt() {
    const svg = $('art')
    let defs = `<defs>
      <filter id="lift" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx=".5" dy=".9" stdDeviation=".45" flood-color="#000" flood-opacity=".45"/></filter>
      <filter id="liftHigh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="1.6" dy="2.8" stdDeviation="1" flood-color="#000" flood-opacity=".4"/></filter>
      <linearGradient id="wood" x1="0" x2="1"><stop offset="0" stop-color="#6b3f17"/><stop offset=".45" stop-color="#c98a45"/><stop offset="1" stop-color="#7a4818"/></linearGradient>`
    SNAKE_SKIN.forEach(([body, spot], i) => {
      defs += `<pattern id="skin${i}" width="1.5" height="1.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="1.5" height="1.5" fill="${body}"/><rect x=".2" y=".2" width="1.05" height="1.05" rx=".35" fill="${spot}" opacity=".55"/></pattern>`
    })
    let art = defs + '</defs>'
    for (const l of LADDERS) art += ladderSvg(l)
    SNAKES.forEach((s, i) => { art += snakeShell(i) })
    svg.innerHTML = art
    for (const l of LADDERS) ladders.get(l.from).g = svg.querySelector(`[data-ladder="${l.from}"]`)
    SNAKES.forEach((s, i) => buildSnake(s, i, svg))
    drawSnakes(performance.now())
  }

  function ladderSvg(l) {
    const a = cellXY(l.from), b = cellXY(l.to)
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy)
    const nx = -dy / len * 1.8, ny = dx / len * 1.8
    const sx = a.x + dx * 0.03, sy = a.y + dy * 0.03, ex = b.x - dx * 0.03, ey = b.y - dy * 0.03
    const rungs = Math.max(4, Math.round(len / 3.4))
    const pts = []
    let s = `<g data-ladder="${l.from}" filter="url(#lift)">`
    for (let i = 1; i < rungs; i++) {
      const t = i / rungs, x = sx + (ex - sx) * t, y = sy + (ey - sy) * t
      pts.push({ x, y })
      s += `<line x1="${x + nx}" y1="${y + ny}" x2="${x - nx}" y2="${y - ny}" stroke="#8b5523" stroke-width="1" stroke-linecap="round"/>
        <line x1="${x + nx}" y1="${y + ny - 0.22}" x2="${x - nx}" y2="${y - ny - 0.22}" stroke="#e2a965" stroke-width=".35" stroke-linecap="round"/>`
    }
    for (const o of [1, -1]) {
      s += `<line x1="${sx + nx * o}" y1="${sy + ny * o}" x2="${ex + nx * o}" y2="${ey + ny * o}" stroke="url(#wood)" stroke-width="1.25" stroke-linecap="round"/>
        <line x1="${sx + nx * o - 0.25}" y1="${sy + ny * o - 0.2}" x2="${ex + nx * o - 0.25}" y2="${ey + ny * o - 0.2}" stroke="#f3c48a" stroke-width=".3" stroke-linecap="round" opacity=".7"/>`
    }
    ladderPts.set(l.from, pts)
    ladders.set(l.from, { sx, sy, ang: Math.atan2(ey - sy, ex - sx) * 180 / Math.PI })
    return s + '</g>'
  }

  // A ladder is set up: it swings up from its foot, high off the board, then lands with a thud.
  async function raiseLadder(from) {
    const L = ladders.get(from)
    const set = (s, lift) => {
      const k = 1 + lift * 0.06
      L.g.setAttribute('transform', `translate(${L.sx} ${L.sy}) rotate(${L.ang}) scale(${s} ${k}) rotate(${-L.ang}) translate(${-L.sx} ${-L.sy})`)
    }
    if (reduced) return
    L.g.setAttribute('filter', 'url(#liftHigh)')
    sfx.creak()
    const t0 = performance.now(), shrink = 220, grow = 900
    await new Promise((resolve) => {
      (function frame(now) {
        const e = now - t0
        if (e < shrink) set(1 - 0.95 * (e / shrink), 1)
        else {
          const t = Math.min(1, (e - shrink) / grow)
          const back = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2) // ease-out with a small overshoot
          set(0.05 + 0.95 * back, 1 - t)
          if (t >= 1) return resolve()
        }
        requestAnimationFrame(frame)
      })(t0)
    })
    L.g.removeAttribute('transform')
    L.g.setAttribute('filter', 'url(#lift)')
    sfx.thud()
    await sleep(250)
  }

  // ---------- living snakes ----------
  function snakeShell(i) {
    const k = i % SNAKE_SKIN.length, [c1] = SNAKE_SKIN[k]
    return `<g data-snake="${i}">
      <path class="sh" fill="#000" opacity=".28"/>
      <path class="bd" fill="url(#skin${k})" stroke="${c1}" stroke-width=".25" stroke-linejoin="round"/>
      <ellipse class="bg" rx="1.7" ry="1.35" opacity=".75" stroke="rgba(0,0,0,.35)" stroke-width=".2" visibility="hidden"/>
      <path class="dk" fill="none" stroke="#000" stroke-opacity=".3" stroke-width=".45" stroke-linecap="round"/>
      <path class="hi" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width=".35" stroke-linecap="round"/>
      <g class="hd"><g class="hs">
        <path class="tg" d="M2.8 0 L4.7 0 L5.4 -.6 M4.7 0 L5.4 .6" fill="none" stroke="#e0241b" stroke-width=".28" stroke-linecap="round" stroke-linejoin="round"/>
        <ellipse cx="-.2" cy=".55" rx="2.6" ry="1.9" fill="#000" opacity=".25"/>
        <path d="M-1.6 -1.7 Q1.6 -2.4 3 -0.6 Q3.4 0 3 .6 Q1.6 2.4 -1.6 1.7 Z" fill="${c1}" stroke="rgba(0,0,0,.35)" stroke-width=".2"/>
        <path d="M-1 -1.1 Q1.4 -1.6 2.5 -.3" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width=".3"/>
        <g class="mg" transform="scale(1 0)"><ellipse cx="2.5" cy="0" rx="1.15" ry="1.25" fill="#4a0808"/><ellipse cx="2.3" cy="0" rx=".6" ry=".7" fill="#b3261e"/><path d="M1.9 -1.1 l.3 .7 l.25 -.7 Z M1.9 1.1 l.3 -.7 l.25 .7 Z" fill="#fff"/></g>
        <circle cx="1.3" cy="-1.05" r=".55" fill="#ffe14d"/><ellipse cx="1.4" cy="-1.05" rx=".15" ry=".42" fill="#111"/>
        <circle cx="1.3" cy="1.05" r=".55" fill="#ffe14d"/><ellipse cx="1.4" cy="1.05" rx=".15" ry=".42" fill="#111"/>
      </g></g>
    </g>`
  }
  function buildSnake(sn, i, svg) {
    const head = cellXY(sn.from), tail = cellXY(sn.to)
    const dx = tail.x - head.x, dy = tail.y - head.y, len = Math.hypot(dx, dy)
    const g = svg.querySelector(`[data-snake="${i}"]`)
    const m = {
      from: sn.from, head, dx, dy, nx: -dy / len, ny: dx / len,
      waves: Math.max(1.5, len / 14), amp: Math.min(3.4, 1.4 + len / 24), W: Math.min(3.3, 2.2 + len / 60),
      speed: 1.3 + (i % 4) * 0.22, phase0: i * 1.7, tongue0: i * 0.83, strike: 0, mouth: 0, bulge: null,
      el: { sh: g.querySelector('.sh'), bd: g.querySelector('.bd'), dk: g.querySelector('.dk'), hi: g.querySelector('.hi'), hd: g.querySelector('.hd'), bg: g.querySelector('.bg'), mg: g.querySelector('.mg'), hs: g.querySelector('.hs'), tg: g.querySelector('.tg') },
    }
    snakes[i] = m
  }
  const N = 64
  function drawSnake(m, now) {
    const time = now / 1000
    const phase = m.phase0 + time * m.speed
    const pts = []
    for (let k = 0; k <= N; k++) {
      const t = k / N
      const fade = Math.sin(Math.PI * Math.min(1, t * 1.12))
      // a travelling wave runs from head to tail, the way a real snake moves
      const off = Math.sin(t * Math.PI * 2 * m.waves - phase) * m.amp * fade
      pts.push({ x: m.head.x + m.dx * t + m.nx * off, y: m.head.y + m.dy * t + m.ny * off })
    }
    snakePts.set(m.from, pts)
    const L = [], R = [], hi = [], dk = []
    for (let k = 0; k <= N; k++) {
      const p = pts[k], q = pts[Math.min(N, k + 1)], o = pts[Math.max(0, k - 1)]
      let tx = q.x - o.x, ty = q.y - o.y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl
      let w = m.W * (1 - 0.88 * Math.pow(k / N, 1.2)) / 2
      if (m.bulge) w += 1.35 * Math.exp(-Math.pow((k / N - m.bulge.u) / 0.06, 2))
      L.push(`${(p.x - ty * w).toFixed(2)} ${(p.y + tx * w).toFixed(2)}`)
      R.push(`${(p.x + ty * w).toFixed(2)} ${(p.y - tx * w).toFixed(2)}`)
      hi.push(`${(p.x + ty * w * 0.45).toFixed(2)} ${(p.y - tx * w * 0.45).toFixed(2)}`)
      dk.push(`${(p.x - ty * w * 0.6).toFixed(2)} ${(p.y + tx * w * 0.6).toFixed(2)}`)
    }
    const body = 'M' + L.join(' L') + ' L' + R.reverse().join(' L') + 'Z'
    m.el.bd.setAttribute('d', body)
    m.el.sh.setAttribute('d', body)
    m.el.sh.setAttribute('transform', 'translate(.6 1)')
    m.el.hi.setAttribute('d', 'M' + hi.slice(4, N - 8).join(' L'))
    m.el.dk.setAttribute('d', 'M' + dk.slice(4, N - 6).join(' L'))
    if (m.bulge) {
      const kb = Math.max(1, Math.min(N - 1, Math.round(m.bulge.u * N))), p = pts[kb]
      const ba = Math.atan2(pts[kb + 1].y - pts[kb - 1].y, pts[kb + 1].x - pts[kb - 1].x) * 180 / Math.PI
      m.el.bg.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${ba.toFixed(1)})`)
      m.el.bg.setAttribute('fill', m.bulge.color)
      m.el.bg.setAttribute('visibility', 'visible')
    } else m.el.bg.setAttribute('visibility', 'hidden')
    // head: follows the neck, sways a little, rears up when it strikes
    const ang = Math.atan2(pts[0].y - pts[3].y, pts[0].x - pts[3].x) * 180 / Math.PI + Math.sin(time * 1.9 + m.phase0) * 10
    let s = 1, fwd = 0
    if (m.strike) {
      const e = (now - m.strike) / 600
      if (e >= 1) m.strike = 0
      else { const b = Math.sin(Math.PI * e); s = 1 + 0.55 * b; fwd = 1.6 * b }
    }
    if (m.mouth) s = Math.max(s, 1 + 0.4 * m.mouth)
    m.el.mg.setAttribute('transform', `scale(1 ${m.mouth.toFixed(2)})`)
    m.el.hd.setAttribute('transform', `translate(${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}) rotate(${ang.toFixed(1)})`)
    m.el.hs.setAttribute('transform', `translate(${fwd.toFixed(2)} 0) scale(${s.toFixed(3)})`)
    // tongue flicks out every couple of seconds
    const tc = (time + m.tongue0) % 2.4
    const out = !m.mouth && (m.strike || tc < 0.5)
    m.el.tg.setAttribute('visibility', out ? 'visible' : 'hidden')
    if (out) m.el.tg.setAttribute('transform', `scale(${(0.8 + 0.25 * Math.sin(time * 40)).toFixed(2)} 1)`)
  }
  function drawSnakes(now) { for (const m of snakes) drawSnake(m, now) }
  let lastFrame = 0
  function loop(now) {
    requestAnimationFrame(loop)
    if ($('game').hidden || reduced || now - lastFrame < 33) return
    lastFrame = now
    drawSnakes(now)
  }
  function strike(from) { const m = snakes.find((s) => s.from === from); if (m) m.strike = performance.now() }

  // ---------- pawns ----------
  const tkEls = []
  function pawnSvg(color) {
    return `<svg viewBox="0 0 40 56" aria-hidden="true">
      <ellipse cx="20" cy="51" rx="16" ry="5" fill="${color}"/>
      <path d="M6 51 Q6 45 12 43 L15 28 Q11 26 12 22 L28 22 Q29 26 25 28 L28 43 Q34 45 34 51 Z" fill="${color}"/>
      <circle cx="20" cy="13" r="12.5" fill="${color}"/>
      <path d="M6 51 Q6 45 12 43 L15 28 Q11 26 12 22 L28 22 Q29 26 25 28 L28 43 Q34 45 34 51 Z" fill="url(#pawnShade)"/>

      <path d="M6 51 Q6 45 12 43 L15 28 Q11 26 12 22 L28 22 Q29 26 25 28 L28 43 Q34 45 34 51 Z" fill="url(#pawnHi)"/>
      <ellipse cx="20" cy="51" rx="16" ry="5" fill="none" stroke="rgba(0,0,0,.3)" stroke-width="1"/>
    </svg>`
  }
  function tkEl(i) {
    let el = tkEls[i]
    if (!el) {
      el = document.createElement('div'); el.className = 'tk'
      el.innerHTML = '<div class="shadow"></div><div class="pawn"></div>'
      $('tokens').appendChild(el); tkEls[i] = el
    }
    return el
  }
  function place(i, x, y) { const el = tkEl(i); el.style.left = x + '%'; el.style.top = y + '%'; el.style.zIndex = String(3 + Math.round(y)) }
  function homeXY(i, pos) {
    if (pos === 0) return { x: 4 + i * 7, y: 106 }
    const same = S.players.map((q, j) => [q, j]).filter(([q]) => q.pos === pos)
    const k = same.findIndex(([, j]) => j === i)
    let { x, y } = cellXY(pos)
    if (same.length > 1) { x += (k % 2 ? 2.2 : -2.2); y += (k > 1 ? 2.2 : -1.2) }
    return { x, y }
  }
  function renderTokens() {
    S.players.forEach((p, i) => {
      const el = tkEl(i)
      const look = p.color + kindOf(p)
      if (el.dataset.look !== look) {
        el.querySelector('.pawn').innerHTML = pawnSvg(p.color) + `<span class="pface">${avatarSvg(kindOf(p), p.color)}</span>`
        el.dataset.look = look
      }
      el.classList.toggle('active', i === S.turn && S.winner == null && !busy)
      const { x, y } = homeXY(i, p.pos)
      place(i, x, y)
    })
    for (let i = S.players.length; i < tkEls.length; i++) tkEls[i].remove()
    tkEls.length = S.players.length
  }
  function hop(i) { const el = tkEl(i); el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop') }

  function renderPlayers() {
    $('players').innerHTML = S.players.map((p, i) =>
      `<div class="pl ${i === S.turn && S.winner == null ? 'turn' : ''}">${avatar(p)}<span class="nm">${esc(nameOf(p, i))}</span><span class="ps">${p.pos || '–'}</span></div>`).join('')
  }
  const who = () => `<b>${esc(nameOf(S.players[S.turn], S.turn))}</b>`
  function say(html) { $('msg').innerHTML = html }

  // ---------- rules text (one template, shown in three places) ----------
  function fillRules() {
    document.querySelectorAll('.rulesBody').forEach((box) => {
      box.innerHTML = ''
      box.appendChild($('rulesTpl').content.cloneNode(true))
      box.querySelector('.lgGood').textContent = ' ' + LADDERS.map((l) => `${l.en} (${l.from}→${l.to})`).join(', ')
      box.querySelector('.lgBad').textContent = ' ' + SNAKES.map((s) => `${s.en} (${s.from}→${s.to})`).join(', ')
      const exact = S ? S.exact : setup.exact
      box.querySelector('.exactRule').hidden = !exact
    })
  }

  // ---------- 3D dice ----------
  const FACES = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
  const ORIENT = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }
  let spinX = 0, spinY = 0
  function buildDice() {
    for (let v = 1; v <= 6; v++) {
      const f = document.querySelector('.face.f' + v)
      f.innerHTML = Array.from({ length: 9 }, (_, k) => `<i class="${FACES[v].includes(k) ? 'on' : ''}"></i>`).join('')
    }
    showDie(1, false)
  }
  function showDie(v, spin = true) {
    const [x, y] = ORIENT[v]
    if (spin) { spinX += 720 + 360 * Math.floor(Math.random() * 2); spinY += 720 + 360 * Math.floor(Math.random() * 2) }
    $('cube').style.transform = `rotateX(-18deg) rotateY(22deg) rotateX(${spinX + x}deg) rotateY(${spinY + y}deg)`
  }
  async function rollDie() {
    const d = $('dice')
    d.classList.remove('ready')
    const buf = new Uint32Array(1); crypto.getRandomValues(buf)
    const v = 1 + (buf[0] % 6)
    sfx.rattle()
    showDie(v)
    await sleep(reduced ? 300 : 1000)
    sfx.land()
    return v
  }
  function nextTurnReady() {
    renderPlayers(); renderTokens()
    const p = S.players[S.turn]
    $('turnAv').innerHTML = avatar(p, 'lg')
    const d = $('dice')
    d.disabled = p.cpu
    d.classList.toggle('ready', !p.cpu)
    if (p.cpu) {
      say(`🤖 ${who()} is rolling…`)
      setTimeout(play, 1300)
    } else {
      say(S.sixes > 0
        ? `${who()}, you rolled a 6. The round is still yours!<br><small>Tap the dice to roll again 🎲</small>`
        : `${who()}, the round is yours!<br><small>Tap the dice to roll 🎲</small>`)
    }
  }

  // ---------- movement animations ----------
  async function walk(i, from, to) {
    const p = S.players[i]
    for (let n = from + 1; n <= to; n++) {
      const { x, y } = cellXY(n)
      place(i, x, y); hop(i)
      p.cpu ? sfx.robot() : sfx.step()
      await sleep(reduced ? 120 : 300)
    }
  }
  async function climb(i, j) {
    await raiseLadder(j.from)
    const el = tkEl(i)
    el.classList.add('rung')
    const pts = ladderPts.get(j.from)
    for (let k = 0; k < pts.length; k++) {
      place(i, pts[k].x, pts[k].y); hop(i); sfx.rung(k)
      await sleep(reduced ? 80 : 190)
    }
    const top = cellXY(j.to)
    place(i, top.x, top.y); hop(i); sfx.top()
    await sleep(300)
    el.classList.remove('rung')
  }
  function tween(ms, fn) {
    const t0 = performance.now()
    return new Promise((resolve) => {
      (function frame(now) {
        const t = Math.min(1, (now - t0) / ms)
        fn(t, now - t0)
        if (t < 1) requestAnimationFrame(frame); else resolve()
      })(t0)
    })
  }
  function along(pts, u) {
    const f = u * (pts.length - 1), k = Math.floor(f), r = f - k
    const a = pts[k], b = pts[Math.min(pts.length - 1, k + 1)]
    return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r }
  }
  // The snake strikes, opens its mouth, swallows the pawn; a bulge carries it down the body
  // and it pops out of the tail.
  async function slide(i, j) {
    const el = tkEl(i)
    const m = snakes.find((s) => s.from === j.from)
    el.classList.add('instant')
    if (reduced || !m) {
      await tween(500, (t) => { const p = along(snakePts.get(j.from), t); place(i, p.x, p.y) })
      el.classList.remove('instant')
      return
    }
    strike(j.from); sfx.bite(); sfx.hiss(300)
    await tween(380, (t) => { m.mouth = t; drawSnake(m, performance.now()) })
    el.classList.add('swallowed'); sfx.gulp()
    await sleep(500)
    m.bulge = { u: 0.03, color: S.players[i].color }
    let glug = 250
    await tween(2600, (t, ms) => {
      m.mouth = Math.max(0, 1 - t * 5)
      const e = 0.5 - Math.cos(Math.PI * t) / 2
      m.bulge.u = 0.03 + 0.95 * e
      const p = along(snakePts.get(j.from), m.bulge.u); place(i, p.x, p.y)
      if (ms > glug) { sfx.glug(); glug += 340 }
      drawSnake(m, performance.now())
    })
    m.bulge = null; m.mouth = 0
    const end = cellXY(j.to); place(i, end.x, end.y)
    drawSnake(m, performance.now())
    el.classList.remove('swallowed')
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop')
    sfx.pop()
    await sleep(550)
    el.classList.remove('instant', 'pop')
  }

  // ---------- one turn ----------
  async function play() {
    if (busy || !S || S.winner != null) return
    busy = true
    $('dice').disabled = true
    renderTokens()
    const i = S.turn, p = S.players[i]
    say(`${who()} is rolling…`)
    const v = await rollDie()
    let extra = v === 6
    if (v === 6) S.sixes++; else S.sixes = 0

    if (S.sixes === 3) {
      sfx.no(); say(`${who()} rolled a <b>6</b> three times in a row. Turn lost! 😅`)
      S.sixes = 0; extra = false
      await sleep(1300)
    } else if (p.pos === 0 && S.needOne && v !== 1) {
      sfx.no(); say(`${who()} rolled a <b>${v}</b>. You need a <b>1</b> to start.`)
      extra = false
      await sleep(1300)
    } else if (p.pos + v > 100 && S.exact) {
      sfx.no(); say(`${who()} rolled a <b>${v}</b>. You need exactly <b>${100 - p.pos}</b> to reach Vaikuntha.`)
      await sleep(1300)
    } else {
      const from = p.pos, target = Math.min(100, p.pos + v)
      say(`${who()} rolled a <b>${v}</b>!`)
      await walk(i, from, target)
      p.pos = target
      const j = JUMP.get(p.pos)
      if (j) {
        await sleep(200)
        if (j.kind === 'ladder') {
          say(`🪜 <span class="good">${j.en}!</span> ${who()} climbs from ${j.from} to ${j.to}.`)
          await climb(i, j)
        } else {
          say(`🐍 <span class="bad">${j.en}!</span> Swallowed! ${who()} goes down from ${j.from} to ${j.to}.`)
          await slide(i, j)
        }
        p.pos = j.to
      }
      renderPlayers()
      if (p.pos === 100) {
        S.winner = i
        busy = false
        save(); renderPlayers(); renderTokens()
        return win(p, i)
      }
      await sleep(j ? 900 : 500)
    }
    if (!(extra && S.sixes > 0)) {
      S.turn = (S.turn + 1) % S.players.length
      S.sixes = 0
    }
    save()
    busy = false
    nextTurnReady()
  }

  // ---------- win ----------
  function win(p, i) {
    sfx.win()
    $('winAv').innerHTML = avatar(p, 'xl')
    $('winText').textContent = `${nameOf(p, i)} wins! 🎉`
    $('win').hidden = false
    confetti()
    try { localStorage.removeItem(SAVE) } catch { /* ignore */ }
  }
  function confetti() {
    const c = $('confetti'), ctx = c.getContext('2d')
    c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio
    const bits = Array.from({ length: 180 }, () => ({
      x: Math.random() * c.width, y: -Math.random() * c.height * 0.5, r: (4 + Math.random() * 6) * devicePixelRatio,
      vx: (Math.random() - 0.5) * 3, vy: (2 + Math.random() * 4) * devicePixelRatio, a: Math.random() * 6, color: ['#f5c542', '#e53935', '#2e9d4f', '#1e88e5', '#ab47bc', '#fff'][Math.floor(Math.random() * 6)],
    }))
    const end = Date.now() + 3800
    ;(function frame() {
      ctx.clearRect(0, 0, c.width, c.height)
      for (const b of bits) { b.x += b.vx; b.y += b.vy; b.a += 0.1; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.fillStyle = b.color; ctx.fillRect(-b.r / 2, -b.r / 4, b.r, b.r / 2); ctx.restore() }
      if (Date.now() < end) requestAnimationFrame(frame); else ctx.clearRect(0, 0, c.width, c.height)
    })()
  }

  // ---------- wiring ----------
  function setView(flat) {
    document.body.classList.toggle('flat', flat)
    $('view').textContent = flat ? '2D' : '3D'
    localStorage.setItem('vp_view', flat ? 'flat' : '3d')
  }
  function resetGame() { S.players.forEach((p) => { p.pos = 0 }); S.turn = 0; S.sixes = 0; S.winner = null; startGame() }
  function init() {
    try {
      const s = JSON.parse(localStorage.getItem(SETUP))
      if (s?.players?.length === 4) setup = { ...defaultSetup(), ...s }
    } catch { /* ignore */ }
    buildBoard()
    buildDice()
    requestAnimationFrame(loop)
    renderSetup()
    fillRules()
    setView(localStorage.getItem('vp_view') === 'flat')
    $('sound').textContent = soundOn ? '🔊' : '🔇'
    $('count').onclick = (e) => { const n = Number(e.target.dataset?.n); if (n) { setup.n = n; renderSetup() } }
    $('needOne').onchange = (e) => { setup.needOne = e.target.checked }
    $('exact').onchange = (e) => { setup.exact = e.target.checked; fillRules() }
    $('start').onclick = newGame
    $('resume').onclick = () => { const s = loadSaved(); if (s) { audio(); S = s; startGame() } }
    $('dice').onclick = () => { if (S && !S.players[S.turn].cpu) play() }
    $('sound').onclick = () => { soundOn = !soundOn; localStorage.setItem('vp_sound', soundOn ? 'on' : 'off'); $('sound').textContent = soundOn ? '🔊' : '🔇'; if (soundOn) sfx.step() }
    $('view').onclick = () => setView(!document.body.classList.contains('flat'))
    $('menu').onclick = () => { $('menuBox').hidden = false }
    $('help').onclick = () => { $('helpBox').hidden = false }
    $('closeHelp').onclick = () => { $('helpBox').hidden = true }
    $('closeMenu').onclick = () => { $('menuBox').hidden = true }
    $('restart').onclick = () => { $('menuBox').hidden = true; if (!busy && confirm('Restart this game from the start?')) resetGame() }
    $('toSetup').onclick = () => { $('menuBox').hidden = true; toSetup() }
    $('again').onclick = resetGame
    $('newGame').onclick = toSetup
    // First visit: the rules are open so new players can read them.
    if (!localStorage.getItem('vp_seen_rules')) { $('rulesBox').open = true; localStorage.setItem('vp_seen_rules', '1') }
    document.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !$('game').hidden && $('win').hidden && $('menuBox').hidden && $('helpBox').hidden && e.target.tagName !== 'BUTTON') {
        e.preventDefault(); if (!S.players[S.turn].cpu) play()
      }
    })
  }
  function toSetup() { if (busy) return; $('win').hidden = true; $('game').hidden = true; $('setup').hidden = false; renderSetup() }

  // test hook (used only for automated play-testing)
  window.__vp = { get state() { return S }, get busy() { return busy }, cellXY, LADDERS, SNAKES, play }
  init()
})()
