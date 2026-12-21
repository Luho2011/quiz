// Vercel-Funktion: sucht die 30-Sekunden-Hörprobe zu einem Song.
// POST { isrc, title, artist } -> { url } oder { url: null }
// Es wird bewusst nur die Audio-URL zurückgegeben, kein Titel oder Interpret.

const TIMEOUT_MS = 5000;

// Fassungen, die nur akzeptiert werden, wenn der gesuchte Titel sie selbst nennt
const VARIANTS = [
    'karaoke', 'tribute', 'famous', 'cover', 'instrumental', 'live', 'remix',
    'acoustic', 'sped', 'slowed', 'nightcore', 'medley',
];

const getJson = async (url) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
};

// "Beyoncé & Jay-Z" -> "beyonce and jay z"
const normalize = (s) =>
    (s || '')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/['’`]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();

// Titel ohne Zusätze wie "(Remastered 2011)", "[feat. X]" oder "- Single Version"
const baseTitle = (title) => {
    const base = title
        .replace(/\s*[([][^)\]]*[)\]]/g, ' ')
        .replace(/\s+[-–]\s+.*$/, '')
        .replace(/\s+(feat|ft)\.?\s.*$/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    return normalize(base) ? base : title;
};

const sameArtist = (a, b) => {
    const x = normalize(a).replace(/^the /, '');
    const y = normalize(b).replace(/^the /, '');
    return !!x && !!y && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `));
};

const isMatch = (wanted, title, artist) => {
    if (!sameArtist(wanted.artist, artist)) return false;
    if (normalize(baseTitle(wanted.title)) !== normalize(baseTitle(title))) return false;

    const wantedWords = normalize(`${wanted.title} ${wanted.artist}`).split(' ');
    const foundWords = normalize(`${title} ${artist}`).split(' ');
    return !VARIANTS.some((v) => foundWords.includes(v) && !wantedWords.includes(v));
};

const deezerByIsrc = async ({ isrc }) => {
    if (!isrc) return null;
    const track = await getJson(`https://api.deezer.com/track/isrc:${isrc}`);
    return track.preview || null;
};

const deezerBySearch = async (wanted) => {
    if (!wanted.title || !wanted.artist) return null;
    const clean = (s) => s.replace(/"/g, '');
    const q = `artist:"${clean(wanted.artist)}" track:"${clean(baseTitle(wanted.title))}"`;
    const data = await getJson(
        `https://api.deezer.com/search?limit=25&q=${encodeURIComponent(q)}`
    );
    const tracks = (data.data || []).filter((t) => t.preview);
    const hit =
        tracks.find((t) => wanted.isrc && t.isrc === wanted.isrc) ||
        tracks.find((t) => isMatch(wanted, t.title, t.artist?.name));
    return hit ? hit.preview : null;
};

const itunesBySearch = async (wanted) => {
    if (!wanted.title || !wanted.artist) return null;
    const term = encodeURIComponent(`${wanted.artist} ${baseTitle(wanted.title)}`);
    const data = await getJson(
        `https://itunes.apple.com/search?entity=song&country=DE&limit=25&term=${term}`
    );
    const hit = (data.results || []).find(
        (t) => t.previewUrl && isMatch(wanted, t.trackName || '', t.artistName)
    );
    return hit ? hit.previewUrl : null;
};

const text = (v) => (typeof v === 'string' ? v.slice(0, 300) : '');

module.exports = async (req, res) => {
    res.setHeader('Cache-Control', 'no-store'); // Deezer-Links laufen nach kurzer Zeit ab

    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }

    let body;
    try {
        body = req.body || {}; // Vercel wirft hier bei ungültigem JSON
    } catch {
        res.status(400).json({ error: 'Invalid JSON' });
        return;
    }

    const isrc = text(body.isrc).replace(/-/g, '').toUpperCase();
    const wanted = {
        isrc: /^[A-Z0-9]{12}$/.test(isrc) ? isrc : '',
        title: text(body.title),
        artist: text(body.artist),
    };

    for (const source of [deezerByIsrc, deezerBySearch, itunesBySearch]) {
        try {
            const url = await source(wanted);
            if (url) {
                res.status(200).json({ url });
                return;
            }
        } catch (err) {
            console.warn(`[Risk it] ${source.name} fehlgeschlagen:`, err.message);
        }
    }
    res.status(200).json({ url: null });
};
