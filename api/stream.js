// api/stream.js
const INVIDIOUS_INSTANCES = [
  'https://inv.nadeko.net',
  'https://yewtu.be',
  'https://invidious.nerdvpn.de',
  'https://iv.melmac.space',
  'https://invidious.privacyredirect.com',
];

async function fetchPlayer(id, clientName, clientVersion, extra = {}) {
  const body = {
    context: {
      client: {
        clientName,
        clientVersion,
        hl: 'en',
        gl: 'US',
        ...extra,
      },
    },
    videoId: id,
  };

  const res = await fetch(
    'https://www.youtube.com/youtubei/v1/player?key=AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      body: JSON.stringify(body),
    }
  );
  return res.json();
}

function pickProgressive(formats) {
  // itag 18 = 360p mp4 with audio, itag 22 = 720p mp4 with audio
  return (
    formats.find((f) => f.itag === 18 && f.url) ||
    formats.find((f) => f.itag === 22 && f.url) ||
    formats.find((f) => f.url)
  );
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');

  const id = req.query.id;
  if (!id) return res.status(400).json({ error: 'Missing id' });

  let title = '';
  let author = '';
  let directUrl = null;

  const clients = [
    {
      name: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
      version: '2.0',
      extra: { thirdParty: { embedUrl: 'https://www.youtube.com/' } },
    },
    { name: 'ANDROID', version: '19.09.37', extra: { androidSdkVersion: 30 } },
    { name: 'IOS', version: '19.09.37', extra: { deviceModel: 'iPhone14,3' } },
    { name: 'WEB', version: '2.20240101.00.00', extra: {} },
  ];

  for (const c of clients) {
    try {
      const data = await fetchPlayer(id, c.name, c.version, c.extra);
      if (data?.videoDetails) {
        title = title || data.videoDetails.title || '';
        author = author || data.videoDetails.author || '';
      }
      const formats = data?.streamingData?.formats || [];
      const prog = pickProgressive(formats);
      if (prog?.url) {
        directUrl = prog.url;
        break;
      }
    } catch {
      // try next client
    }
  }

  // Fallback metadata from Invidious
  if (!title) {
    for (const inst of INVIDIOUS_INSTANCES) {
      try {
        const r = await fetch(`${inst}/api/v1/videos/${id}?fields=title,author`);
        if (r.ok) {
          const j = await r.json();
          title = j.title || '';
          author = j.author || '';
          if (title) break;
        }
      } catch {
        // ignore
      }
    }
  }

  // Proxied URLs that always work for playback
  const proxyUrls = INVIDIOUS_INSTANCES.map(
    (inst) => `${inst}/latest_version?id=${id}&itag=18&local=true`
  );

  return res.status(200).json({
    url: directUrl,
    proxyUrls,
    title: title || '',
    author: author || '',
  });
}
