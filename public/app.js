// Utilidades compartidas por todas las páginas.

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

let configPromise = null
export const config = () => (configPromise ||= fetch('/api/config').then((r) => r.json()))

/* ------------------------------------------------------------------ *
 * Huella generativa: una impresión dactilar determinística derivada
 * del SHA-256 de la imagen. Mismo hash, misma huella; un bit distinto,
 * otra huella. Devuelve un <svg> como string.
 * ------------------------------------------------------------------ */
function seedFrom(hex) {
  const clean = /^[0-9a-f]{16,}$/i.test(hex || '') ? hex.toLowerCase() : null
  const words = []
  if (clean) {
    for (let i = 0; i < 8; i++) words.push(parseInt(clean.slice(i * 8, i * 8 + 8).padEnd(8, '0'), 16) >>> 0)
  } else {
    // Texto arbitrario: hash simple (FNV-1a) repetido para obtener 8 palabras.
    let h = 2166136261
    for (let k = 0; k < 8; k++) {
      for (const ch of String(hex || 'huella') + k) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
      words.push(h)
    }
  }
  let a = words.reduce((acc, w, i) => (acc ^ Math.imul(w, 2654435761 + i * 2)) >>> 0, 0x9e3779b9)
  // mulberry32
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function fingerprint(hash, opts = {}) {
  const { gap = 5.4, stroke = 1.5, minutiae = false, animate = false, label = '', className = '' } = opts
  const rnd = seedFrom(hash)
  const r = (lo, hi) => lo + (hi - lo) * rnd()

  // Silueta: yema del dedo (elipse algo más ancha arriba).
  const W = 200, H = 230
  const cx = 100, cy = 118, A = 84, B = 104
  const inside = (x, y) => {
    const dy = (y - cy) / B
    const widen = 1 + 0.08 * Math.max(0, -dy)
    return ((x - cx) / (A * widen)) ** 2 + dy ** 2 <= 1
  }

  // Núcleo y deformaciones globales: todo sale del hash.
  const ox = cx + r(-14, 14)
  const oy = cy + r(-4, 20)
  const tilt = r(-0.35, 0.35)
  const aspect = r(1.12, 1.38)
  const harmonics = [2, 3, 4, 5].map((k) => ({ k, amp: r(0.01, 0.07) / (k - 1), ph: r(0, Math.PI * 2) }))
  const loopPull = r(0.004, 0.012) * (rnd() < 0.5 ? -1 : 1) // empuja los surcos hacia un costado (lazo)
  const sag = r(0.002, 0.008)

  const point = (i, ri, th, wob) => {
    let f = 1
    for (const h of harmonics) f += h.amp * Math.sin(h.k * th + h.ph)
    for (const w of wob) f += w.amp * Math.sin(w.k * th + w.ph)
    const rad = ri * f
    let x = rad * Math.cos(th)
    let y = rad * aspect * Math.sin(th)
    x += i * i * loopPull * Math.max(0, Math.sin(th)) * 1.4
    y += i * i * sag * Math.max(0, Math.sin(th))
    const ct = Math.cos(tilt), st = Math.sin(tilt)
    return [ox + x * ct - y * st, oy + x * st + y * ct]
  }

  const paths = []
  const marks = []
  const n = Math.ceil(150 / gap)
  const step = 0.035
  for (let i = 0; i < n; i++) {
    const ri = gap * 0.9 + i * gap
    const wob = [{ k: Math.floor(r(5, 10)), amp: r(0, 0.012), ph: r(0, 6.28) }]
    // Cortes y bifurcaciones: más frecuentes hacia afuera.
    const nBreaks = Math.floor(r(0, 1.6 + i * 0.12))
    const breaks = Array.from({ length: nBreaks }, () => ({ at: r(0, Math.PI * 2), len: r(0.06, 0.22) * (8 / (8 + i)), fork: rnd() < 0.45 }))
    // Los dos surcos centrales son arcos abiertos (el "núcleo").
    let t0 = 0, t1 = Math.PI * 2
    if (i < 2) { t0 = r(0, 6.28); t1 = t0 + r(Math.PI * 0.9, Math.PI * 1.5) }
    const inGap = (th) => breaks.some((b) => {
      const d = ((th - b.at) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)
      return d < b.len
    })
    let seg = []
    const flush = () => { if (seg.length > 2) paths.push({ d: 'M' + seg.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L'), i }); seg = [] }
    for (let th = t0; th <= t1 + 1e-6; th += step) {
      const p = point(i, ri, th, wob)
      if (!inside(p[0], p[1]) || inGap(th)) { flush(); continue }
      seg.push(p)
    }
    flush()
    for (const b of breaks) {
      if (!b.fork || i >= n - 1) continue
      const p = point(i, ri, b.at, wob)
      const q = point(i + 1, ri + gap, b.at + b.len * 1.6, [])
      if (!inside(p[0], p[1]) || !inside(q[0], q[1])) continue
      const mx = (p[0] + q[0]) / 2 + (q[1] - p[1]) * 0.25
      const my = (p[1] + q[1]) / 2 - (q[0] - p[0]) * 0.25
      paths.push({ d: `M${p[0].toFixed(1)} ${p[1].toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`, i })
      if (i > 2 && i < n - 4 && marks.every((m) => Math.hypot(m[0] - p[0], m[1] - p[1]) > 34)) marks.push(p)
    }
  }

  const draw = animate ? ' fp-anim' : ''
  const body = paths
    .map((p, k) => `<path d="${p.d}" pathLength="1" style="--d:${(p.i * 45 + (k % 7) * 18)}ms"/>`)
    .join('')
  const minu = minutiae
    ? marks.slice(0, 5).map((m, k) =>
        `<g class="fp-minutia"><rect x="${(m[0] - 4.5).toFixed(1)}" y="${(m[1] - 4.5).toFixed(1)}" width="9" height="9"/>` +
        `<text x="${(m[0] + 7).toFixed(1)}" y="${(m[1] - 6).toFixed(1)}">${String(k + 1).padStart(2, '0')}</text></g>`).join('')
    : ''
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'
  return `<svg class="fp${draw} ${className}" viewBox="0 0 ${W} ${H}" ${a11y}>` +
    `<g fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${body}</g>${minu}</svg>`
}

// Marca de la casa: una huella fija.
const BRAND_HASH = '6875656c6c61206d656e646f7a6120323032362063617461c3a16c6f676f2e2e'
export const brandMark = (cls = '') => fingerprint(BRAND_HASH, { gap: 13, stroke: 5, className: cls })

// SHA-256 en grupos de 8 para leerlo como un número de serie.
export const hashGroups = (hex) =>
  String(hex || '').match(/.{1,8}/g)?.map((g) => `<span>${esc(g)}</span>`).join('') || ''

export const pad = (n, len = 3) => String(n ?? '').padStart(len, '0')

/* ------------------------------------------------------------------ */

export async function renderChrome(active) {
  const head = document.createElement('header')
  head.className = 'site-head'
  head.innerHTML = `
    <a class="brand" href="/" aria-label="Huella, inicio">${brandMark('brand-mark')}<span>Huella</span></a>
    <span class="brand-sub">Registro de autenticidad<br>y procedencia de obra</span>
    <nav class="site-nav" aria-label="Principal">
      <a href="/" ${active === 'sala' ? 'aria-current="page"' : ''}>Sala</a>
      <a href="/registrar" ${active === 'registrar' ? 'aria-current="page"' : ''}>Certificar</a>
      <a href="/#verificar">Verificar</a>
    </nav>
    <span class="network" id="network"><i aria-hidden="true"></i><span>Conectando</span></span>`
  document.body.prepend(head)

  const foot = document.createElement('footer')
  foot.className = 'site-foot'
  foot.innerHTML = `
    <div class="foot-mark">${brandMark()}</div>
    <p class="foot-claim">Huella. Certificados de autenticidad y procedencia para obra física, sobre Hedera.</p>
    <dl class="foot-stack">
      <dt>Token</dt><dd>Hedera Token Service</dd>
      <dt>Procedencia</dt><dd>Smart contract Registro de Huellas</dd>
      <dt>Lectura</dt><dd>JSON-RPC y SDK de Hedera</dd>
    </dl>
    <p class="foot-op" id="operator"></p>`
  document.body.append(foot)

  const cfg = await config()
  const net = document.getElementById('network')
  net.querySelector('span').textContent = cfg.network
  net.classList.toggle('live', cfg.mode === 'testnet')
  document.getElementById('operator').innerHTML = cfg.operatorLink
    ? `Cuenta de la plataforma <a href="${cfg.operatorLink}" target="_blank" rel="noopener">${esc(cfg.operatorId)}</a>`
    : `Modo simulado. Las transacciones no salen a la red.`
  return cfg
}

// Llamadas que escriben en la red. Si el servidor tiene ADMIN_PASSWORD, la pide una vez.
export async function send(url, options = {}) {
  const attempt = () =>
    fetch(url, {
      ...options,
      headers: { ...(options.headers || {}), 'x-admin-password': sessionStorage.getItem('huella-pass') || '' }
    })
  let res = await attempt()
  if (res.status === 401) {
    const pass = prompt('Clave de la galería')
    if (!pass) throw new Error('Necesitás la clave de la galería para esta acción')
    sessionStorage.setItem('huella-pass', pass)
    res = await attempt()
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `Error ${res.status}`)
  return body
}

export const EVENT_LABELS = {
  CERTIFICADO_EMITIDO: 'Certificado emitido',
  EXHIBICION: 'Exhibición',
  PRESTAMO: 'Préstamo',
  RESTAURACION: 'Restauración',
  TASACION: 'Tasación',
  VENTA: 'Venta'
}

export function formatConsensus(ts, fallbackIso) {
  const ms = ts ? Number(String(ts).split('.')[0]) * 1000 : Date.parse(fallbackIso)
  if (!ms) return ''
  return new Date(ms).toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' })
}

// Fecha en formato de registro: 2026-11-27 · 14:32
export function formatStamp(ts, fallbackIso) {
  const ms = ts ? Number(String(ts).split('.')[0]) * 1000 : Date.parse(fallbackIso)
  if (!ms) return ''
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} · ${p(d.getHours())}:${p(d.getMinutes())}`
}
