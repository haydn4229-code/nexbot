const SOURCES = [
  "https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt",
  "https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/http/data.txt",
  "https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/http.txt"
];
module.exports = async (req, res) => {
  const set = new Set();
  await Promise.all(SOURCES.map(async u => {
    try {
      const t = await (await fetch(u, { signal: AbortSignal.timeout(6000) })).text();
      for (const l of t.split(/\r?\n/)) {
        const m = l.trim().replace(/^https?:\/\//, "");
        if (/^\d{1,3}(\.\d{1,3}){3}:\d{2,5}$/.test(m)) set.add(m);
      }
    } catch (e) {}
  }));
  const arr = [...set].sort(() => Math.random() - 0.5).slice(0, 2500);
  res.setHeader("Cache-Control", "s-maxage=300");
  res.json({ count: arr.length, proxies: arr });
};
