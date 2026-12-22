// api/recommend.js (Vercel Serverless Function)
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');

  const mode = req.query.mode || 'similar';
  const randomSeeds = [
    'funny interview moments',
    'tech explained',
    'stand up comedy clips',
    'mind blowing science facts',
    'movie behind the scenes',
  ];

  const query =
    mode === 'random'
      ? randomSeeds[Math.floor(Math.random() * randomSeeds.length)]
      : (req.query.q || '').trim();

  if (!query) {
    return res.status(400).json({ error: 'Missing query parameter q' });
  }

  try {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en`;
    const response = await fetch(searchUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+667;',
      },
    });

    const html = await response.text();
    const marker = 'var ytInitialData = ';
    const start = html.indexOf(marker);

    if (start !== -1) {
      const jsonStart = start + marker.length;
      const end = html.indexOf(';</script>', jsonStart);

      if (end !== -1) {
        const data = JSON.parse(html.slice(jsonStart, end));
        const sections =
          data?.contents?.twoColumnSearchResultsRenderer?.primaryContents
            ?.sectionListRenderer?.contents || [];

        const videos = [];

        for (const section of sections) {
          for (const item of section?.itemSectionRenderer?.contents || []) {
            const v = item.videoRenderer;
            if (!v?.videoId) continue;

            videos.push({
              id: v.videoId,
              title: v.title?.runs?.map((r) => r.text).join('') || 'Untitled',
              channel: v.ownerText?.runs?.[0]?.text || 'Unknown',
              duration: v.lengthText?.simpleText || '',
              views: v.shortViewCountText?.simpleText || '',
              thumbnail:
                v.thumbnail?.thumbnails?.slice(-1)[0]?.url ||
                `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
            });

            if (videos.length >= 12) break;
          }
          if (videos.length >= 12) break;
        }

        if (videos.length) {
          videos.sort(() => Math.random() - 0.5);
          return res.status(200).json({ videos, source: 'yt-scrape', query });
        }
      }
    }

    // Fallback: Piped public search API if YouTube HTML scrape is blocked
    const pipedRes = await fetch(
      `https://pipedapi.kavin.rocks/search?q=${encodeURIComponent(query)}&filter=videos`
    );

    if (pipedRes.ok) {
      const piped = await pipedRes.json();
      const videos = (piped.items || [])
        .slice(0, 12)
        .map((item) => ({
          id: (item.url || '').split('/watch?v=')[1] || '',
          title: item.title || 'Untitled',
          channel: item.uploaderName || 'Unknown',
          duration: item.duration
            ? `${Math.floor(item.duration / 60)}:${String(item.duration % 60).padStart(2, '0')}`
            : '',
          views: item.views ? `${Number(item.views).toLocaleString('en-IN')} views` : '',
          thumbnail: item.thumbnail || '',
        }))
        .filter((v) => v.id);

      if (videos.length) {
        videos.sort(() => Math.random() - 0.5);
        return res.status(200).json({ videos, source: 'piped-fallback', query });
      }
    }

    return res.status(502).json({ error: 'Both scrape and fallback returned no results' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
