// "Risk it": Hörprobe laden und stückweise umdrehen.
// Die Stücke bleiben in normaler Reihenfolge, nur ihr Inhalt läuft rückwärts.

export const CHUNK_SECONDS = 2; // Länge eines umgedrehten Stücks
const FADE_SECONDS = 0.005; // kurze Blende an den Schnittstellen gegen Knackser
const SAMPLE_RATE = 44100;

// Dreht jedes Stück des AudioBuffers direkt im Buffer um
export function reverseChunks(buffer, chunkSeconds = CHUNK_SECONDS, fadeSeconds = FADE_SECONDS) {
    const chunkSize = Math.max(1, Math.round(chunkSeconds * buffer.sampleRate));
    const fadeSize = Math.round(fadeSeconds * buffer.sampleRate);

    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const data = buffer.getChannelData(channel);
        for (let start = 0; start < data.length; start += chunkSize) {
            const chunk = data.subarray(start, start + chunkSize); // letztes Stück ggf. kürzer
            chunk.reverse();

            const fade = Math.min(fadeSize, Math.floor(chunk.length / 2));
            for (let i = 0; i < fade; i++) {
                chunk[i] *= i / fade;
                chunk[chunk.length - 1 - i] *= i / fade;
            }
        }
    }
    return buffer;
}

// Liefert { forward, reverse } (derselbe Ausschnitt vorwärts und stückweise rückwärts)
// oder null, wenn es keine Hörprobe gibt
export async function loadRiskAudio(track, signal) {
    const res = await fetch('/api/risk-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            isrc: track.external_ids?.isrc,
            title: track.name,
            artist: track.artists?.[0]?.name,
        }),
        signal,
    });
    if (!res.ok) throw new Error(`Hörprobe suchen: HTTP ${res.status}`);
    const { url } = await res.json();
    if (!url) return null;

    const audioRes = await fetch(url, { signal });
    if (!audioRes.ok) throw new Error(`Hörprobe laden: HTTP ${audioRes.status}`);
    const bytes = await audioRes.arrayBuffer();

    // OfflineAudioContext darf ohne Klick dekodieren (keine Autoplay-Sperre)
    const decoder = new OfflineAudioContext(2, 1, SAMPLE_RATE);
    const forward = await decoder.decodeAudioData(bytes);

    // Kopie umdrehen, das Original bleibt für die Vorwärtsversion unverändert
    const reverse = new AudioBuffer({
        length: forward.length,
        numberOfChannels: forward.numberOfChannels,
        sampleRate: forward.sampleRate,
    });
    for (let channel = 0; channel < forward.numberOfChannels; channel++) {
        reverse.copyToChannel(forward.getChannelData(channel), channel);
    }
    return { forward, reverse: reverseChunks(reverse) };
}
