import { useState, useEffect, useRef, useCallback } from 'react';
import { loadRiskAudio } from './riskAudio';

// Lädt die Hörprobe der aktuellen Karte vor und steuert die Wiedergabe.
// status: 'loading' | 'ready' | 'unavailable'
// playing: null | 'reverse' | 'forward'
export function useRiskAudio(song) {
    const [status, setStatus] = useState('loading');
    const [riskMode, setRiskMode] = useState(false);
    const [playing, setPlaying] = useState(null);
    const [reverseHeard, setReverseHeard] = useState(false); // erst danach ist "Forward" frei
    const buffersRef = useRef(null); // { forward, reverse }
    const contextRef = useRef(null);
    const sourceRef = useRef(null);
    const directionRef = useRef(null);

    const stop = useCallback(() => {
        const source = sourceRef.current;
        sourceRef.current = null;
        if (source) {
            source.onended = null;
            source.stop();
            source.disconnect();
        }
        if (directionRef.current === 'reverse') setReverseHeard(true);
        directionRef.current = null;
        setPlaying(null);
    }, []);

    // Neue Karte: Modus zurücksetzen und Hörprobe im Hintergrund laden
    useEffect(() => {
        setRiskMode(false);
        setReverseHeard(false);
        setStatus('loading');
        if (!song) return;

        const controller = new AbortController();
        loadRiskAudio(song, controller.signal)
            .then((buffers) => {
                if (controller.signal.aborted) return;
                buffersRef.current = buffers;
                setStatus(buffers ? 'ready' : 'unavailable');
            })
            .catch((err) => {
                if (controller.signal.aborted) return;
                console.warn('[Risk it]', err.message);
                setStatus('unavailable');
            });

        return () => {
            controller.abort();
            stop();
            buffersRef.current = null;
        };
    }, [song, stop]);

    useEffect(() => () => {
        contextRef.current?.close();
        contextRef.current = null;
    }, []);

    // Muss direkt aus einem Klick aufgerufen werden (Autoplay-Regeln der Browser)
    const play = (direction) => {
        const buffer = buffersRef.current?.[direction];
        if (!buffer) return;
        stop();
        if (!contextRef.current) contextRef.current = new AudioContext();
        const context = contextRef.current;
        context.resume();

        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        source.onended = () => {
            sourceRef.current = null;
            if (directionRef.current === 'reverse') setReverseHeard(true);
            directionRef.current = null;
            setPlaying(null);
        };
        source.start();
        sourceRef.current = source;
        directionRef.current = direction;
        setPlaying(direction);
    };

    const startRisk = () => {
        if (!buffersRef.current) return;
        setRiskMode(true);
        play('reverse');
    };

    return { status, riskMode, playing, reverseHeard, startRisk, play, stop };
}
