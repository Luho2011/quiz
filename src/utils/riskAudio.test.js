import { reverseChunks } from './riskAudio';

const fakeBuffer = (channels, sampleRate) => {
    const data = channels.map((c) => Float32Array.from(c));
    return {
        sampleRate,
        numberOfChannels: data.length,
        getChannelData: (i) => data[i],
    };
};

test('dreht jedes Stück um, behält die Reihenfolge und das kürzere letzte Stück', () => {
    const buffer = reverseChunks(fakeBuffer([[1, 2, 3, 4, 5, 6, 7]], 3), 1, 0);
    expect([...buffer.getChannelData(0)]).toEqual([3, 2, 1, 6, 5, 4, 7]);
});

test('bearbeitet alle Kanäle', () => {
    const buffer = reverseChunks(fakeBuffer([[1, 2, 3, 4], [5, 6, 7, 8]], 1), 2, 0);
    expect([...buffer.getChannelData(0)]).toEqual([2, 1, 4, 3]);
    expect([...buffer.getChannelData(1)]).toEqual([6, 5, 8, 7]);
});

test('blendet an den Schnittstellen auf null', () => {
    const buffer = reverseChunks(fakeBuffer([Array(20).fill(1)], 10), 1, 0.2);
    expect([...buffer.getChannelData(0)]).toEqual(
        [0, 0.5, 1, 1, 1, 1, 1, 1, 0.5, 0, 0, 0.5, 1, 1, 1, 1, 1, 1, 0.5, 0]
    );
});
