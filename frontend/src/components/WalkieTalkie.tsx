import { useState, useRef, useEffect, useCallback } from 'react';
import { Radio, Mic, MicOff, Volume2, User, Wifi } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface WalkieTalkieProps {
    username: string;
}

export default function WalkieTalkie({ username }: WalkieTalkieProps) {
    const [connected, setConnected] = useState(false);
    const [isTransmitting, setIsTransmitting] = useState(false);
    const [isReceiving, setIsReceiving] = useState(false);
    const [activeSpeaker, setActiveSpeaker] = useState<string | null>(null);
    const [logs, setLogs] = useState<string[]>([]);

    const socketRef = useRef<WebSocket | null>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);

    // Initialize/Connect
    useEffect(() => {
        const wsUrl = `ws://localhost:8000/ws/walkie-talkie?username=${username}`;
        const ws = new WebSocket(wsUrl);

        ws.onopen = () => {
            setConnected(true);
            addLog(`Connected as ${username}`);
        };

        ws.onmessage = async (event) => {
            const data = JSON.parse(event.data);

            if (data.type === 'info') {
                addLog(`${data.user}: ${data.msg}`);
            } else if (data.type === 'voice') {
                playReceivedAudio(data.audio_b64, data.user);
            }
        };

        ws.onclose = () => {
            setConnected(false);
            addLog('Disconnected from server');
        };

        socketRef.current = ws;
        return () => ws.close();
    }, [username]);

    const addLog = (msg: string) => {
        setLogs(prev => [msg, ...prev].slice(0, 10));
    };

    // Push to Talk Capture
    const startTransmission = async () => {
        if (!connected || isReceiving) return;

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
            mediaRecorderRef.current = mediaRecorder;
            setIsTransmitting(true);

            mediaRecorder.ondataavailable = async (e) => {
                if (e.data.size > 0 && socketRef.current?.readyState === WebSocket.OPEN) {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                        const base64 = reader.result as string;
                        socketRef.current?.send(JSON.stringify({
                            type: 'voice',
                            user: username,
                            audio_b64: base64
                        }));
                    };
                    reader.readAsDataURL(e.data);
                }
            };

            // Capture in small chunks for low latency
            mediaRecorder.start(250);
        } catch (err) {
            console.error("Mic access denied:", err);
        }
    };

    const stopTransmission = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
            mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
        }
        setIsTransmitting(false);
    };

    // Playback handled here
    const playReceivedAudio = async (base64: string, from: string) => {
        setActiveSpeaker(from);
        setIsReceiving(true);

        const binary = atob(base64.split(',')[1]);
        const array = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) array[i] = binary.charCodeAt(i);

        if (!audioContextRef.current) {
            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        }

        try {
            const audioBuffer = await audioContextRef.current.decodeAudioData(array.buffer);
            const source = audioContextRef.current.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(audioContextRef.current.destination);
            source.onended = () => {
                setIsReceiving(false);
                setActiveSpeaker(null);
            };
            source.start();
        } catch (e) {
            console.error("Playback error:", e);
            setIsReceiving(false);
            setActiveSpeaker(null);
        }
    };

    return (
        <div className="bg-obsidian/60 border border-white/10 rounded-2xl p-4 font-mono shadow-2xl relative overflow-hidden backdrop-blur-xl">
            {/* Background Pulse for Active Activity */}
            <AnimatePresence>
                {(isTransmitting || isReceiving) && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className={`absolute inset-0 z-0 ${isTransmitting ? 'bg-cyan/5' : 'bg-emerald-500/5'} blur-3xl`}
                    />
                )}
            </AnimatePresence>

            <div className="relative z-10 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Radio size={16} className={`${connected ? 'text-cyan' : 'text-white/20'}`} />
                        <span className="text-[10px] font-bold tracking-[0.2em] text-white/80">COMMS // VOICE_CHANNEL_1</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className={`text-[8px] font-bold ${connected ? 'text-emerald-500' : 'text-crimson'}`}>
                            {connected ? 'ONLINE' : 'OFFLINE'}
                        </span>
                        <Wifi size={10} className={connected ? 'text-emerald-500' : 'text-crimson'} />
                    </div>
                </div>

                {/* Speaker Monitor */}
                <div className={`h-16 rounded-lg border flex items-center justify-center transition-all ${isReceiving ? 'border-emerald-500/50 bg-emerald-500/10' :
                        isTransmitting ? 'border-cyan/50 bg-cyan/10' : 'border-white/5 bg-black/40'
                    }`}>
                    {isReceiving ? (
                        <div className="flex flex-col items-center">
                            <Volume2 className="text-emerald-500 animate-pulse mb-1" size={16} />
                            <span className="text-[10px] text-emerald-500 font-bold uppercase">RX // {activeSpeaker}</span>
                        </div>
                    ) : isTransmitting ? (
                        <div className="flex flex-col items-center">
                            <Mic className="text-cyan animate-pulse mb-1" size={16} />
                            <span className="text-[10px] text-cyan font-bold uppercase">TX // VOX_ACTIVE</span>
                        </div>
                    ) : (
                        <span className="text-[8px] text-white/20 uppercase tracking-widest">Awaiting Signal...</span>
                    )}
                </div>

                {/* Controls */}
                <div className="flex flex-col items-center gap-4">
                    <motion.button
                        onMouseDown={startTransmission}
                        onMouseUp={stopTransmission}
                        onMouseLeave={stopTransmission}
                        onTouchStart={startTransmission}
                        onTouchEnd={stopTransmission}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        disabled={!connected || isReceiving}
                        className={`w-20 h-20 rounded-full flex items-center justify-center border-2 transition-all shadow-lg ${!connected || isReceiving ? 'opacity-20 cursor-not-allowed border-white/20' :
                                isTransmitting ? 'bg-cyan border-white shadow-[0_0_30px_rgba(0,240,255,0.4)]' :
                                    'bg-black/40 border-cyan hover:border-white'
                            }`}
                    >
                        {isTransmitting ? <Mic size={24} className="text-black" /> : <MicOff size={24} className="text-cyan" />}
                    </motion.button>
                    <span className="text-[8px] text-white/40 font-bold uppercase tracking-[0.2em]">Hold to Talk (PTT)</span>
                </div>

                {/* Comms Log */}
                <div className="space-y-1 max-h-24 overflow-hidden border-t border-white/5 pt-3">
                    {logs.map((log, i) => (
                        <div key={i} className="text-[7px] text-white/30 truncate flex items-center gap-2">
                            <span className="text-cyan opacity-50">[{new Date().toLocaleTimeString([], { hour12: false })}]</span>
                            {log}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
