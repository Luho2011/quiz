import { useState, useEffect, useRef, useCallback } from 'react';
import { loadRiskAudio } from './riskAudio';

// Lädt die Hörprobe der aktuellen Karte vor und steuert die Wiedergabe.
// status: 'loading' | 'ready' | 'unavailable'
export function useRiskAudio(song) {
    const [status, setStatus] = useState('loading');
    const [riskMode, setRiskMode] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const bufferRef = useRef(null);
    const contextRef = useRef(null);
    const sourceRef = useRef(null);

    const stop = useCallback(() => {
        const source = sourceRef.current;
        sourceRef.current = null;
        if (source) {
            source.onended = null;
            source.stop();
            source.disconnect();
        }
        setIsPlaying(false);
    }, []);

    // Neue Karte: Modus zurücksetzen und Hörprobe im Hintergrund laden
    useEffect(() => {
        setRiskMode(false);
        setStatus('loading');
        if (!song) return;

        const controller = new AbortController();
        loadRiskAudio(song, controller.signal)
            .then((buffer) => {
                if (controller.signal.aborted) return;
                bufferRef.current = buffer;
                setStatus(buffer ? 'ready' : 'unavailable');
            })
            .catch((err) => {
                if (controller.signal.aborted) return;
                console.warn('[Risk it]', err.message);
                setStatus('unavailable');
            });

        return () => {
            controller.abort();
            stop();
            bufferRef.current = null;
        };
    }, [song, stop]);

    useEffect(() => () => {
        contextRef.current?.close();
        contextRef.current = null;
    }, []);

    // Muss direkt aus einem Klick aufgerufen werden (Autoplay-Regeln der Browser)
    const play = () => {
        if (!bufferRef.current) return;
        stop();
        if (!contextRef.current) contextRef.current = new AudioContext();
        const context = contextRef.current;
        context.resume();

        const source = context.createBufferSource();
        source.buffer = bufferRef.current;
        source.connect(context.destination);
        source.onended = () => {
            sourceRef.current = null;
            setIsPlaying(false);
        };
        source.start();
        sourceRef.current = source;
        setIsPlaying(true);
    };

    const startRisk = () => {
        if (!bufferRef.current) return;
        setRiskMode(true);
        play();
    };

    return { status, riskMode, isPlaying, startRisk, play, stop };
}
