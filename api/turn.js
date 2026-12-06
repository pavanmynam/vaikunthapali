// Hands out short-lived relay (TURN) logins for voice chat, from Cloudflare's TURN service.
// Set CF_TURN_KEY_ID and CF_TURN_KEY_API_TOKEN on Vercel to switch it on.
// Without them it returns an empty list and the game uses direct (STUN-only) audio.
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  const id = process.env.CF_TURN_KEY_ID
  const token = process.env.CF_TURN_KEY_API_TOKEN
  if (!id || !token) return res.status(200).json({ iceServers: [] })
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 86400 }),
    })
    if (!r.ok) return res.status(200).json({ iceServers: [], error: `relay ${r.status}` })
    const j = await r.json()
    const list = Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : []
    return res.status(200).json({ iceServers: list })
  } catch {
    return res.status(200).json({ iceServers: [] })
  }
}
