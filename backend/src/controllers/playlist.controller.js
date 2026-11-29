import Playlist from '../models/Playlist.model.js';
import Track from '../models/Track.model.js';
import { resolveAndExtractPlaylistId, fetchSpotifyPlaylistTrackCount } from '../services/spotify.service.js';
import { fetchPlaylistViaEmbed } from '../services/spotifyEmbed.service.js';

/**
 * POST /api/parse-playlist
 * Body: { url: "https://open.spotify.com/playlist/..." }
 */
export const parsePlaylist = async (req, res) => {
  try {
    const { url } = req.body;
    if (!url) return res.status(400).json({ error: 'Playlist URL is required' });

    const spotifyId = await resolveAndExtractPlaylistId(url);

    // Check if already cached in DB
    let playlist = await Playlist.findOne({ spotifyId }).populate('tracks');
    if (playlist && playlist.tracks.length > 0) {
      // Validate cached size so old 100-track caches are auto-refreshed.
      const spotifyTrackCount = await fetchSpotifyPlaylistTrackCount(spotifyId);
      const cachedTrackCount = playlist.tracks.length;

      // When Spotify returns null (403 in client credentials mode), keep cache.
      if (spotifyTrackCount === null || cachedTrackCount >= spotifyTrackCount) {
        return res.json({
          message: 'Playlist already parsed',
          playlistId: playlist._id,
          name: playlist.name,
          coverArt: playlist.coverArt,
          owner: playlist.owner,
          totalTracks: playlist.totalTracks,
          tracks: playlist.tracks,
        });
      }

      // Cached playlist is incomplete, so rebuild it.
      await Track.deleteMany({ playlistId: playlist._id });
      await Playlist.findByIdAndDelete(playlist._id);
      playlist = null;
    }

    // If a broken/empty playlist exists in DB, delete it so we can re-fetch cleanly
    if (playlist && playlist.tracks.length === 0) {
      await Track.deleteMany({ playlistId: playlist._id });
      await Playlist.findByIdAndDelete(playlist._id);
      playlist = null;
    }

    // Fetch from Spotify via the embed-based service (no API key required)
    // Returns: { playlistName, coverArt, owner, tracks: [...] }
    const data = await fetchPlaylistViaEmbed(spotifyId);

    // Save playlist — adapt field names from embed service response
    playlist = new Playlist({
      spotifyId,
      name: data.playlistName,
      description: '',
      owner: data.owner || 'Spotify User',
      coverArt: data.coverArt || '',
      totalTracks: data.tracks.length,
    });
    await playlist.save();

    // Save tracks in bulk (insertMany is far more efficient than one-by-one create)
    const trackPayloads = data.tracks.map((t) => ({
      playlistId: playlist._id,
      spotifyId: t.spotifyId,
      title: t.title,
      artist: t.artist,
      album: t.album || '',
      albumArt: t.albumArt || '',
      durationMs: t.durationMs,
    }));

    const inserted = await Track.insertMany(trackPayloads, { ordered: false });

    playlist.tracks = inserted.map((t) => t._id);
    await playlist.save();

    res.json({
      playlistId: playlist._id,
      name: playlist.name,
      coverArt: playlist.coverArt,
      owner: playlist.owner,
      description: playlist.description,
      totalTracks: playlist.totalTracks,
      tracks: inserted,
    });
  } catch (err) {
    console.error('parsePlaylist error:', err.message);
    // Use 400 for user-facing Spotify errors, 500 for internal issues
    const status =
      err.message.includes('private') ||
      err.message.includes('denied') ||
      err.message.includes('not found') ||
      err.message.includes('Invalid Spotify')
        ? 400
        : 500;
    res.status(status).json({ error: err.message });
  }
};

/**
 * GET /api/tracks/:playlistId
 */
export const getTracks = async (req, res) => {
  try {
    const playlist = await Playlist.findById(req.params.playlistId).populate('tracks');
    if (!playlist) return res.status(404).json({ error: 'Playlist not found' });
    res.json({ playlist, tracks: playlist.tracks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const FALLBACK_COVERS = [
  { title: 'Random Access Memories', artist: 'Daft Punk', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/e8/43/5f/e8435ffa-b6b9-b171-40ab-4ff3959ab661/886443919266.jpg/400x400bb.jpg' },
  { title: 'DAMN.', artist: 'Kendrick Lamar', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/ab/16/ef/ab16efe9-e7f1-66ec-021c-5592a23f0f9e/17UMGIM88793.rgb.jpg/400x400bb.jpg' },
  { title: 'Graduation', artist: 'Kanye West', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music128/v4/39/25/2d/39252d65-2d50-b991-0962-f7a98a761271/00602517483507.rgb.jpg/400x400bb.jpg' },
  { title: 'In Rainbows', artist: 'Radiohead', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/dd/50/c7/dd50c790-99ac-d3d0-5ab8-e3891fb8fd52/634904032463.png/400x400bb.jpg' },
  { title: 'AM', artist: 'Arctic Monkeys', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/69/9c/b5/699cb5d6-115c-ff73-9d26-e57ea4350d72/887828031795.png/400x400bb.jpg' },
  { title: 'HIT ME HARD AND SOFT', artist: 'Billie Eilish', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/400x400bb.jpg' },
  { title: 'ASTROWORLD', artist: 'Travis Scott', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/e7/49/8f/e7498f65-df8f-bead-d6e3-2a8d4d642a79/886447235317.jpg/400x400bb.jpg' },
  { title: 'SOS', artist: 'SZA', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/62/93/13/6293132e-20ff-67ab-3d1f-96bb6797a6ba/196589564955.jpg/400x400bb.jpg' },
  { title: 'Demon Days', artist: 'Gorillaz', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/1c/0f/81/1c0f818a-e458-dd84-6f1b-ccbdf5fe14d6/825646291045.jpg/400x400bb.jpg' },
  { title: 'Blinding Lights', artist: 'The Weeknd', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/61/e7/3f/61e73f94-018d-5f50-50ec-8521952bc72e/20UM1IM11629.rgb.jpg/400x400bb.jpg' },
  { title: 'Currents', artist: 'Tame Impala', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/64/48/5c/64485cc9-968c-68cc-764e-9a7c71733def/00602567155454.rgb.jpg/400x400bb.jpg' },
  { title: 'Future Nostalgia', artist: 'Dua Lipa', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/e9/c5/a8/e9c5a8a0-d698-137b-2e85-cf3a8d9548f8/190295303372.jpg/400x400bb.jpg' },
  { title: 'Swim Good', artist: 'Frank Ocean', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/a2/5b/fb/a25bfb51-6377-a2c4-debf-9f1bcfee1151/00602527815084.rgb.jpg/400x400bb.jpg' },
  { title: 'TYLA', artist: 'Tyla', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/6f/e3/09/6fe30938-89fb-e4ae-d67a-648746c26db1/196871668248.jpg/400x400bb.jpg' },
];

/**
 * GET /api/album-art
 * Returns unique album covers from local tracks, padded with curated covers if DB is empty.
 */
export const getLandingAlbumArt = async (req, res) => {
  try {
    const dbTracks = await Track.find({ albumArt: { $exists: true, $ne: '' } })
      .sort({ updatedAt: -1 })
      .limit(80)
      .select('title artist albumArt');

    const seen = new Set();
    const covers = [];

    for (const t of dbTracks) {
      if (!t.albumArt || seen.has(t.albumArt)) continue;
      seen.add(t.albumArt);
      covers.push({ title: t.title, artist: t.artist, albumArt: t.albumArt });
      if (covers.length >= 16) break;
    }

    for (const item of FALLBACK_COVERS) {
      if (covers.length >= 16) break;
      if (!seen.has(item.albumArt)) {
        seen.add(item.albumArt);
        covers.push(item);
      }
    }

    res.json(covers);
  } catch {
    res.json(FALLBACK_COVERS);
  }
};
