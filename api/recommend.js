// api/recommend.js (Vercel Serverless Function)
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const query = req.query.q;

  if (!query) {
    return res.status(400).json({ error: 'Missing query parameter q' });
  }

  try {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    const response = await fetch(searchUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    const html = await response.text();

    // Extract the ytInitialData JSON block embedded by YouTube
    const match = html.match(/var ytInitialData = ({.*?});<\/script>/s);
    if (!match || !match[1]) {
      return res.status(500).json({ error: 'Could not parse YouTube data' });
    }

    const data = JSON.parse(match[1]);
    const contents =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents
        ?.sectionListRenderer?.contents || [];

    const videos = [];

    for (const section of contents) {
      const items = section?.itemSectionRenderer?.contents || [];
      for (const item of items) {
        const v = item.videoRenderer;
        if (!v || !v.videoId) continue;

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

    return res.status(200).json({ videos });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
