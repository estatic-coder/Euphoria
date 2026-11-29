import fetch from 'isomorphic-unfetch';

const EMBED_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fetchWithTimeout = async (url, options = {}, timeoutMs = 10000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

// ─── Token cache ──────────────────────────────────────────────────────────────
let _tokenCache = null;
let _tokenFetchedAt = 0;
const TOKEN_TTL_MS = 55 * 1000;
const PARTNER_FETCH_PLAYLIST_HASH = '346811f856fb0b7e4f6c59f8ebea78dd081c6e2fb01b77c954b26259d5fc6763';

const getFreshToken = async (playlistId) => {
  const now = Date.now();
  if (_tokenCache && now - _tokenFetchedAt < TOKEN_TTL_MS) {
    return _tokenCache;
  }

  const res = await fetchWithTimeout(
    `https://open.spotify.com/embed/playlist/${playlistId}`,
    { headers: EMBED_HEADERS },
    10000
  );
  if (!res.ok) throw new Error(`Embed page returned ${res.status}`);
  const html = await res.text();

  const tokenMatch = html.match(/"accessToken"\s*:\s*"([^"]{50,})"/);
  if (!tokenMatch) throw new Error('Could not extract access token from Spotify embed page');

  _tokenCache = tokenMatch[1];
  _tokenFetchedAt = now;
  return _tokenCache;
};

// ─── Parse first 100 tracks + meta from embed HTML ───────────────────────────
const getEmbedData = async (playlistId) => {
  const res = await fetchWithTimeout(
    `https://open.spotify.com/embed/playlist/${playlistId}`,
    { headers: EMBED_HEADERS },
    12000
  );
  if (res.status === 404) {
    throw new Error('Playlist not found or is private. Make sure the Spotify playlist is public.');
  }
  if (!res.ok) throw new Error(`Embed page returned ${res.status}`);
  const html = await res.text();

  const tokenMatch = html.match(/"accessToken"\s*:\s*"([^"]{50,})"/);
  if (!tokenMatch) {
    throw new Error('Could not extract access token from Spotify embed page (playlist may be private or restricted).');
  }

  _tokenCache = tokenMatch[1];
  _tokenFetchedAt = Date.now();

  const nextDataMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">(.+?)<\/script>/s);
  let initialTracks = [];
  let playlistMeta = { name: 'Spotify Playlist', coverArt: '' };

  if (nextDataMatch) {
    try {
      const nextData = JSON.parse(nextDataMatch[1]);
      const entity = nextData?.props?.pageProps?.state?.data?.entity;
      if (entity) {
        playlistMeta = {
          name: entity.name || entity.title || 'Spotify Playlist',
          coverArt: entity.images?.[0]?.url || entity.coverArt?.sources?.[0]?.url || '',
        };
        initialTracks = (entity.trackList || []).map((t, idx) => ({
          spotifyId: t.uid || t.id || `${playlistId}-${idx}`,
          title: t.title || 'Unknown Title',
          artist: t.subtitle || 'Unknown Artist',
          album: '',
          albumArt: t.coverArt?.sources?.[0]?.url || t.imageUrl || playlistMeta.coverArt,
          durationMs: t.duration || 0,
        }));
      }
    } catch {
      // ignore JSON parse errors
    }
  }

  // Fast bounded iTunes artwork backfill (max ~4.5s budget so playlist parsing stays snappy)
  const itunesQueue = initialTracks.filter((t) => t.albumArt === playlistMeta.coverArt && t.title);
  const backfillDeadline = Date.now() + 4500;

  for (let i = 0; i < itunesQueue.length && Date.now() < backfillDeadline; i += 20) {
    const chunk = itunesQueue.slice(i, i + 20);
    await Promise.allSettled(
      chunk.map(async (t) => {
        try {
          let query = encodeURIComponent(`${t.title} ${t.artist}`);
          let itunesRes = await fetchWithTimeout(
            `https://itunes.apple.com/search?term=${query}&entity=song&limit=1`,
            {},
            2000
          );
          let data = await itunesRes.json();

          if (data.results?.[0]?.artworkUrl100) {
            t.albumArt = data.results[0].artworkUrl100.replace('100x100bb', '600x600bb');
          } else if (Date.now() < backfillDeadline) {
            query = encodeURIComponent(t.title);
            itunesRes = await fetchWithTimeout(
              `https://itunes.apple.com/search?term=${query}&entity=song&limit=1`,
              {},
              1500
            );
            data = await itunesRes.json();
            if (data.results?.[0]?.artworkUrl100) {
              t.albumArt = data.results[0].artworkUrl100.replace('100x100bb', '600x600bb');
            }
          }
        } catch {
          // ignore timeouts or parsing issues
        }
      })
    );
    if (i + 20 < itunesQueue.length && Date.now() < backfillDeadline) {
      await sleep(80);
    }
  }

  return { token: _tokenCache, initialTracks, playlistMeta };
};

// ─── Fetch ONE page of tracks via Web API ────────────────────────────────────
const fetchTracksPage = async (playlistId, offset, maxRetries = 2) => {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const token = await getFreshToken(playlistId);
      const tracksRes = await fetchWithTimeout(
        `https://api.spotify.com/v1/playlists/${playlistId}/tracks?offset=${offset}&limit=100&fields=total,items(track(id,name,artists,album,duration_ms))`,
        { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } },
        10000
      );

      if (tracksRes.status === 429) {
        console.log(`  ⚠ Rate limited (offset=${offset}) — immediately falling back to Partner API.`);
        _tokenCache = null;
        return { rateLimited: true, data: null };
      }

      if (!tracksRes.ok) {
        console.log(`  ⚠ Tracks API returned ${tracksRes.status} at offset ${offset} — falling back`);
        return { rateLimited: false, data: null };
      }

      const data = await tracksRes.json();
      if (data.error) {
        console.log(`  ⚠ Tracks API error at offset ${offset}: ${data.error.message}`);
        if (data.error.status === 403 || data.error.status === 401) {
          return { rateLimited: false, data: null };
        }
        _tokenCache = null;
        await sleep(1000);
        continue;
      }

      return { rateLimited: false, data };
    } catch (err) {
      console.warn(`  ⚠ Tracks API fetch error at offset ${offset} (attempt ${attempt + 1}/${maxRetries}): ${err.message}`);
      _tokenCache = null;
      await sleep(500);
    }
  }

  return { rateLimited: false, data: null };
};

const fetchTracksPageViaPartner = async (playlistId, offset, maxRetries = 4) => {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const token = await getFreshToken(playlistId);
      const body = {
        operationName: 'fetchPlaylist',
        variables: {
          uri: `spotify:playlist:${playlistId}`,
          offset,
          limit: 100,
          enableWatchFeedEntrypoint: false,
        },
        extensions: {
          persistedQuery: {
            version: 1,
            sha256Hash: PARTNER_FETCH_PLAYLIST_HASH,
          },
        },
      };

      const res = await fetchWithTimeout(
        'https://api-partner.spotify.com/pathfinder/v1/query',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        },
        12000
      );

      if (res.status === 429) {
        _tokenCache = null;
        const retryAfter = Math.min(parseInt(res.headers.get('retry-after') || '3', 10), 10);
        console.log(`  🔁 Partner API rate limited (offset=${offset}) — retrying in ${retryAfter}s... (attempt ${attempt + 1}/${maxRetries})`);
        await sleep(retryAfter * 1000 + 500);
        continue;
      }

      if (!res.ok) {
        console.log(`  ⚠ Partner API returned ${res.status} at offset ${offset}`);
        if (res.status === 401) {
          _tokenCache = null;
          await sleep(500);
          continue;
        }
        return null;
      }

      const payload = await res.json();
      if (payload.errors?.length) {
        console.log(`  ⚠ Partner API error at offset ${offset}: ${payload.errors[0]?.message || 'unknown error'}`);
        _tokenCache = null;
        await sleep(1500);
        continue;
      }

      const content = payload?.data?.playlistV2?.content;
      const items = content?.items || [];
      const tracks = [];

      for (const item of items) {
        const t = item?.itemV2?.data;
        if (!t?.uri) continue;
        const spotifyId = t.uri.split(':').pop();
        if (!spotifyId) continue;

        const artists = t.artists?.items || [];
        tracks.push({
          spotifyId,
          title: t.name || 'Unknown Title',
          artist: artists.map((a) => a?.profile?.name).filter(Boolean).join(', ') || 'Unknown Artist',
          album: t.albumOfTrack?.name || '',
          albumArt: t.albumOfTrack?.coverArt?.sources?.[0]?.url || '',
          durationMs: t.trackDuration?.totalMilliseconds || 0,
        });
      }

      return {
        total: content?.totalCount ?? null,
        tracks,
      };
    } catch (err) {
      console.warn(`  ⚠ Partner API network error (offset=${offset}, attempt ${attempt + 1}/${maxRetries}): ${err.message}`);
      _tokenCache = null;
      await sleep(1000 * (attempt + 1));
    }
  }

  console.log(`  ❌ Partner API failed at offset ${offset} after ${maxRetries} attempts`);
  return null;
};

/**
 * Fetch ALL tracks from a public Spotify playlist using the embed page token.
 */
export const fetchPlaylistViaEmbed = async (playlistId) => {
  _tokenCache = null;

  // Step 1: Scrape the embed page — gets token + first 100 tracks
  const { token, initialTracks, playlistMeta } = await getEmbedData(playlistId);
  console.log(`  📄 Embed HTML: scraped ${initialTracks.length} tracks`);

  // Step 2: Use the embed token to fetch playlist metadata
  let total = initialTracks.length;
  let playlistName = playlistMeta.name;
  let coverArt = playlistMeta.coverArt;
  let owner = 'Spotify User';
  let webApiRateLimited = false;

  try {
    await sleep(400);
    const metaRes = await fetchWithTimeout(
      `https://api.spotify.com/v1/playlists/${playlistId}?fields=name,description,owner,images,tracks.total`,
      { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } },
      8000
    );

    if (metaRes.status === 429) {
      webApiRateLimited = true;
      console.log(`  🔁 Metadata rate limited — assuming more tracks if page was full.`);
      if (initialTracks.length >= 100) total = 9999;
    } else if (metaRes.ok) {
      const meta = await metaRes.json();
      if (!meta.error) {
        total = meta.tracks?.total ?? total;
        playlistName = meta.name || playlistName;
        coverArt = meta.images?.[0]?.url || coverArt;
        owner = meta.owner?.display_name || owner;
        console.log(`  📊 Metadata: total=${total}, name="${playlistName}"`);
      }
    } else {
      console.log(`  ⚠ Metadata returned ${metaRes.status} — using embed HTML data`);
      if (initialTracks.length >= 100) total = 9999;
    }
  } catch (err) {
    console.log(`  ⚠ Metadata error: ${err.message}`);
    if (initialTracks.length >= 100) total = 9999;
  }

  // Step 3: Return early if playlist fits in first page
  if (total <= initialTracks.length) {
    return { playlistName, coverArt, owner, tracks: initialTracks };
  }

  // Step 4: Paginate the remaining tracks
  const allTracks = [...initialTracks];
  let offset = 100;

  while (offset < total) {
    await sleep(600);
    console.log(`  ⏳ Fetching tracks ${offset + 1}–${Math.min(offset + 100, total)} of ${total}...`);

    let tracksData = null;
    if (!webApiRateLimited) {
      _tokenCache = null;
      const result = await fetchTracksPage(playlistId, offset);
      if (result.rateLimited) {
        webApiRateLimited = true;
      } else {
        tracksData = result.data;
      }
    }

    if (tracksData && tracksData.items?.length) {
      if (tracksData.total && tracksData.total !== total && total === 9999) {
        total = tracksData.total;
        console.log(`  📊 Updated total from tracks response: ${total}`);
      }

      for (const item of tracksData.items) {
        if (!item?.track?.id) continue;
        allTracks.push({
          spotifyId: item.track.id,
          title: item.track.name || 'Unknown Title',
          artist: item.track.artists?.map((a) => a.name).join(', ') || 'Unknown Artist',
          album: item.track.album?.name || '',
          albumArt: item.track.album?.images?.[0]?.url || '',
          durationMs: item.track.duration_ms || 0,
        });
      }
    } else {
      const partnerData = await fetchTracksPageViaPartner(playlistId, offset);
      if (!partnerData || !partnerData.tracks.length) {
        console.log(`  🏁 End of playlist reached or pagination unavailable at offset ${offset}.`);
        break;
      }
      if (partnerData.total && partnerData.total !== total && total === 9999) {
        total = partnerData.total;
        console.log(`  📊 Updated total from partner response: ${total}`);
      }
      allTracks.push(...partnerData.tracks);
    }

    offset += 100;
    console.log(`  📦 Embed: fetched ${allTracks.length} / ${total} tracks`);
  }

  console.log(`  ✅ Total tracks loaded: ${allTracks.length}`);
  return { playlistName, coverArt, owner, tracks: allTracks };
};
