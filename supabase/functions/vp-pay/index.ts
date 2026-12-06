// vp-pay: ₹5 = 30 days of unlimited Vaikunthapali games, paid with Razorpay.
// Actions (POST JSON): status {device}, order {device}, verify {device, order_id, payment_id, signature}
// Needs secrets RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET. Without them, payments are "off" and the game stays free.
import { createClient } from 'npm:@supabase/supabase-js@2'

const PRICE = 500 // paise = ₹5
const DAYS = 30
const KEY_ID = Deno.env.get('RAZORPAY_KEY_ID') || ''
const KEY_SECRET = Deno.env.get('RAZORPAY_KEY_SECRET') || ''
const enabled = !!(KEY_ID && KEY_SECRET)
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const rzpAuth = () => 'Basic ' + btoa(`${KEY_ID}:${KEY_SECRET}`)

async function activeUntil(device: string): Promise<string | null> {
  const { data } = await db.from('vp_passes').select('expires_at').eq('device_id', device).order('expires_at', { ascending: false }).limit(1)
  const e = data?.[0]?.expires_at
  return e && new Date(e) > new Date() ? e : null
}

async function hmacHex(msg: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(KEY_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
function safeEq(a: string, b: string) {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  let body: Record<string, string>
  try { body = await req.json() } catch { return json({ error: 'bad json' }, 400) }
  const device = String(body.device || '')
  if (!/^[a-z0-9]{8,40}$/.test(device)) return json({ error: 'bad device' }, 400)

  try {
    if (body.action === 'status') {
      return json({ enabled, price: PRICE / 100, days: DAYS, until: await activeUntil(device) })
    }
    if (!enabled) return json({ error: 'payments not set up' }, 503)

    if (body.action === 'order') {
      const r = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { Authorization: rzpAuth(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: PRICE, currency: 'INR', receipt: 'vp_' + Date.now(), notes: { device, product: `Vaikunthapali ${DAYS}-day pass` } }),
      })
      const o = await r.json()
      if (!r.ok) return json({ error: o?.error?.description || 'order failed' }, 502)
      return json({ order_id: o.id, key_id: KEY_ID, amount: PRICE })
    }

    if (body.action === 'verify') {
      const { order_id, payment_id, signature } = body
      if (!order_id || !payment_id || !signature) return json({ error: 'missing fields' }, 400)
      if (!safeEq(await hmacHex(`${order_id}|${payment_id}`), String(signature))) return json({ error: 'bad signature' }, 400)
      // already counted (e.g. retry after a network drop)? just return the pass
      const { data: dup } = await db.from('vp_passes').select('device_id').eq('payment_id', payment_id).limit(1)
      if (dup?.length) return json({ ok: true, until: await activeUntil(dup[0].device_id) })
      // the order must belong to this device and be for the right amount
      const or = await fetch('https://api.razorpay.com/v1/orders/' + encodeURIComponent(order_id), { headers: { Authorization: rzpAuth() } })
      const o = await or.json()
      if (!or.ok || o.notes?.device !== device || o.amount !== PRICE) return json({ error: 'order mismatch' }, 400)
      let contact: string | null = null
      try {
        const pr = await fetch('https://api.razorpay.com/v1/payments/' + encodeURIComponent(payment_id), { headers: { Authorization: rzpAuth() } })
        if (pr.ok) contact = (await pr.json()).contact || null
      } catch { /* optional */ }
      // paying again before expiry adds 30 days on top
      const cur = await activeUntil(device)
      const start = cur ? new Date(cur) : new Date()
      const until = new Date(start.getTime() + DAYS * 864e5).toISOString()
      const { error } = await db.from('vp_passes').insert({ device_id: device, order_id, payment_id, amount: PRICE, contact, expires_at: until })
      if (error) return json({ error: 'save failed' }, 500)
      return json({ ok: true, until })
    }
    return json({ error: 'unknown action' }, 400)
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500)
  }
})
