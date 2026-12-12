const { ProxyAgent, fetch } = require("undici");
module.exports = async (req, res) => {
  if (req.method === "GET") return res.json({ ok: true });
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const { mode, name, proxy } = req.body || {};
  if (mode !== "invite" && mode !== "user") return res.status(400).json({ error: "bad mode" });
  if (typeof name !== "string" || !/^[a-z0-9_.-]{2,32}$/.test(name)) return res.status(400).json({ error: "bad name" });
  const opts = { signal: AbortSignal.timeout(7000), headers: { "User-Agent": "Mozilla/5.0" } };
  if (proxy) {
    if (!/^(https?:\/\/)?([^\s@\/]+@)?[\w.-]+:\d{2,5}$/.test(proxy)) return res.status(400).json({ error: "bad proxy" });
    opts.dispatcher = new ProxyAgent(proxy.includes("://") ? proxy : "http://" + proxy);
  }
  try {
    let r;
    if (mode === "invite") r = await fetch("https://discord.com/api/v9/invites/" + name, opts);
    else {
      opts.method = "POST";
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify({ username: name });
      r = await fetch("https://discord.com/api/v9/unique-username/username-attempt-unauthed", opts);
    }
    if (r.status === 429) {
      let ra = 5; try { ra = (await r.json()).retry_after || 5 } catch (e) {}
      return res.json({ status: 429, retry_after: ra });
    }
    if (mode === "invite") {
      if (r.status === 404) return res.json({ available: true });
      if (r.ok) return res.json({ available: false });
      return res.json({ error: "HTTP " + r.status });
    }
    const j = await r.json();
    if (typeof j.taken === "boolean") return res.json({ available: !j.taken });
    return res.json({ error: j.message || "HTTP " + r.status });
  } catch (e) {
    return res.json({ error: e.cause?.code || e.message });
  }
};
