import { useRef, useEffect, useState, useCallback } from 'react';
import { Camera, Shield, AlertTriangle, Activity, Mic, MicOff, Eye, Ear, Flame, Crosshair, ShieldOff } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface AudioResult {
    audio_alert: boolean;
    event_type?: string;
    confidence?: number;
    fusion_features?: {
        scream: number;
        gunshot: number;
        alarm: number;
        explosion: number;
    };
    all_detected_events?: { event: string; confidence: number }[];
}

interface VisionResult {
    person_count?: number;
    vision_features?: {
        weapon_detected: number;
        fire_detected: number;
        smoke_detected: number;
        crowd_panic_visual: number;
        authorized_person_present?: boolean;
        authorized_username?: string;
        description?: string;
    };
}

export default function CCTVAnalyzer() {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [stream, setStream] = useState<MediaStream | null>(null);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [isAudioAnalyzing, setIsAudioAnalyzing] = useState(false);
    const [lastAnalysis, setLastAnalysis] = useState<any>(null);
    const [lastAudioResult, setLastAudioResult] = useState<AudioResult | null>(null);
    const [lastVisionResult, setLastVisionResult] = useState<VisionResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [micActive, setMicActive] = useState(false);
    const [restrictedMode, setRestrictedMode] = useState(true);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);

    // Start camera + microphone
    useEffect(() => {
        async function startMedia() {
            try {
                const s = await navigator.mediaDevices.getUserMedia({
                    video: { width: 640, height: 480 },
                    audio: true
                });
                setStream(s);
                if (videoRef.current) videoRef.current.srcObject = s;
                setMicActive(true);
            } catch (err) {
                // Try video only if audio fails
                try {
                    const s = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
                    setStream(s);
                    if (videoRef.current) videoRef.current.srcObject = s;
                } catch {
                    setError("Camera access denied or unavailable.");
                }
            }
        }
        startMedia();
        return () => stream?.getTracks().forEach(track => track.stop());
    }, []);

    // Capture and analyze video frame
    const captureAndAnalyze = useCallback(async () => {
        if (!videoRef.current || !canvasRef.current || isAnalyzing) return;

        setIsAnalyzing(true);
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        if (context) {
            context.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
            const imageB64 = canvas.toDataURL('image/jpeg', 0.8);

            try {
                const response = await fetch('http://localhost:8000/cctv/analyze', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ image_b64: imageB64, location: restrictedMode ? 'Admin_Restricted_Zone_A' : 'Admin_Zone_A' })
                });
                const data = await response.json();
                setLastAnalysis(data);
                // Extract vision details
                if (data.vision_details) {
                    setLastVisionResult(data.vision_details);
                } else if (data.incident?.fusion_analysis?.vision) {
                    setLastVisionResult(data.incident.fusion_analysis.vision);
                }
            } catch (err) {
                console.error("CCTV Analysis failed:", err);
            }
        }
        setIsAnalyzing(false);
    }, [isAnalyzing, restrictedMode]);

    // Capture and analyze audio
    const captureAndAnalyzeAudio = useCallback(async () => {
        if (!stream || isAudioAnalyzing) return;

        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length === 0) return;

        setIsAudioAnalyzing(true);

        try {
            // Create a new stream with only audio
            const audioStream = new MediaStream(audioTracks);
            const mediaRecorder = new MediaRecorder(audioStream, { mimeType: 'audio/webm' });
            mediaRecorderRef.current = mediaRecorder;
            audioChunksRef.current = [];

            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) audioChunksRef.current.push(e.data);
            };

            mediaRecorder.onstop = async () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });

                // Convert blob to base64
                const reader = new FileReader();
                reader.onloadend = async () => {
                    const base64 = reader.result as string;
                    try {
                        const response = await fetch('http://localhost:8000/audio/analyze', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                audio_b64: base64,
                                location: 'Admin_Restricted_Zone_A'
                            })
                        });
                        const data = await response.json();
                        if (data.audio_details) {
                            setLastAudioResult(data.audio_details);
                        }
                    } catch (err) {
                        console.error("Audio Analysis failed:", err);
                    }
                    setIsAudioAnalyzing(false);
                };
                reader.readAsDataURL(audioBlob);
            };

            // Record for 5 seconds for better sound classification
            mediaRecorder.start();
            setTimeout(() => {
                if (mediaRecorder.state === 'recording') {
                    mediaRecorder.stop();
                }
            }, 5000);

        } catch (err) {
            console.error("Audio capture error:", err);
            setIsAudioAnalyzing(false);
        }
    }, [stream, isAudioAnalyzing]);

    // Auto-analyze video every 10 seconds
    useEffect(() => {
        const interval = setInterval(() => {
            if (stream) captureAndAnalyze();
        }, 30000); // 30 seconds - avoid Gemini rate limits

        return () => clearInterval(interval);
    }, [stream, captureAndAnalyze]);

    // Auto-analyze audio every 8 seconds
    useEffect(() => {
        if (!micActive) return;
        const interval = setInterval(() => {
            if (stream) captureAndAnalyzeAudio();
        }, 8000);
        return () => clearInterval(interval);
    }, [stream, micActive, captureAndAnalyzeAudio]);

    const visionFeatures = lastVisionResult?.vision_features;
    const audioFeatures = lastAudioResult?.fusion_features;

    return (
        <div className="bg-black/40 border border-white/10 rounded-2xl overflow-hidden font-mono">
            {/* Header */}
            <div className="bg-white/5 p-4 border-b border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Camera size={14} className="text-cyan animate-pulse" />
                    <span className="text-[10px] font-bold tracking-[0.2em] text-white/60">LIVE_SENTINEL // CAM_01</span>
                </div>
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => setRestrictedMode(!restrictedMode)}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[8px] font-bold transition-all ${restrictedMode
                            ? 'border-crimson/40 bg-crimson/10 text-crimson hover:bg-crimson/20'
                            : 'border-white/10 bg-white/5 text-white/30 hover:bg-white/10'
                            }`}
                        title={restrictedMode ? 'Click to disable restricted zone monitoring' : 'Click to enable restricted zone monitoring'}
                    >
                        {restrictedMode ? <Shield size={10} /> : <ShieldOff size={10} />}
                        {restrictedMode ? 'ZONE_LOCKED' : 'ZONE_OPEN'}
                    </button>
                    <div className="flex items-center gap-2">
                        {micActive ? (
                            <Mic size={12} className="text-emerald-500 animate-pulse" />
                        ) : (
                            <MicOff size={12} className="text-white/20" />
                        )}
                        <span className="text-[8px] font-bold" style={{ color: micActive ? '#10b981' : '#ffffff33' }}>
                            {micActive ? 'MIC_LIVE' : 'MIC_OFF'}
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                        <span className="text-[8px] text-emerald-500 font-bold">MULTI_SENSOR</span>
                    </div>
                </div>
            </div>

            {/* Video Feed */}
            <div className="relative aspect-video bg-obsidian">
                {error ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center bg-black/60">
                        <AlertTriangle className="text-crimson mb-2" size={32} />
                        <p className="text-[10px] text-white/40 uppercase">{error}</p>
                    </div>
                ) : (
                    <video
                        ref={videoRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                    />
                )}

                {/* Scan Line Animation */}
                <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(transparent,rgba(0,240,255,0.05)_50%,transparent_51%)] bg-[length:100%_4px] animate-scan" />

                {/* Overlay HUD */}
                <div className="absolute top-4 right-4 z-10 flex flex-col gap-2 scale-75 origin-top-right">
                    <div className="bg-black/80 backdrop-blur-md border border-cyan/30 p-2 rounded flex flex-col items-end">
                        <span className="text-[8px] text-cyan font-bold">GPS_LOCK</span>
                        <span className="text-[10px] text-white">12.9716, 77.5946</span>
                    </div>
                    <div className="bg-black/80 backdrop-blur-md border border-white/10 p-2 rounded flex flex-col items-end">
                        <span className="text-[8px] text-white/40 font-bold">BITRATE</span>
                        <span className="text-[10px] text-white">4.2 MBPS</span>
                    </div>
                </div>

                <canvas ref={canvasRef} width={640} height={480} className="hidden" />

                {/* Alert Overlay */}
                <AnimatePresence>
                    {lastAnalysis?.alert && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-x-4 bottom-4 bg-crimson/90 backdrop-blur-xl border border-white/30 p-4 rounded-xl shadow-[0_0_30px_rgba(185,28,28,0.4)]"
                        >
                            <div className="flex items-start gap-4">
                                <div className="bg-white p-2 rounded-lg">
                                    <AlertTriangle className="text-crimson" size={20} />
                                </div>
                                <div>
                                    <h4 className="text-[10px] font-bold text-white uppercase tracking-widest mb-1">AI_THREAT_DETECTION: {lastAnalysis.incident?.classification?.incident_type}</h4>
                                    <p className="text-xs text-white italic font-bold">"{lastAnalysis.incident?.raw_data?.text}"</p>
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Audio Alert Overlay */}
                <AnimatePresence>
                    {lastAudioResult?.audio_alert && (
                        <motion.div
                            initial={{ opacity: 0, y: -20 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -20 }}
                            className="absolute inset-x-4 top-4 bg-orange-500/90 backdrop-blur-xl border border-white/30 p-3 rounded-xl shadow-[0_0_30px_rgba(249,115,22,0.4)] z-20"
                        >
                            <div className="flex items-center gap-3">
                                <Ear size={18} className="text-white" />
                                <div>
                                    <span className="text-[10px] font-bold text-white uppercase tracking-widest">
                                        🔊 AUDIO_ALERT: {lastAudioResult.event_type?.toUpperCase()}
                                    </span>
                                    <span className="text-[9px] text-white/70 ml-2">
                                        ({((lastAudioResult.confidence ?? 0) * 100).toFixed(0)}%)
                                    </span>
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Real-Time Intelligence Panel */}
            <div className="p-4 bg-white/5 border-t border-white/5 space-y-3">
                {/* Vision Intelligence Row */}
                <div className="space-y-2">
                    <div className="flex items-center gap-2 mb-1">
                        <Eye size={10} className="text-cyan" />
                        <span className="text-[8px] text-cyan font-bold uppercase tracking-[0.2em]">VISION_INTEL</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                        <div className="bg-black/40 border border-white/5 rounded-lg p-2 text-center">
                            <div className="text-[7px] text-white/30 uppercase mb-1">People</div>
                            <div className="text-sm font-bold text-white">{lastVisionResult?.person_count ?? '—'}</div>
                        </div>
                        <div className={`bg-black/40 border rounded-lg p-2 text-center ${visionFeatures?.weapon_detected ? 'border-crimson/50 bg-crimson/10' : 'border-white/5'}`}>
                            <div className="text-[7px] text-white/30 uppercase mb-1">
                                <Crosshair size={8} className="inline mr-1" />Weapon
                            </div>
                            <div className={`text-[10px] font-bold ${visionFeatures?.weapon_detected ? 'text-crimson animate-pulse' : 'text-emerald-500'}`}>
                                {visionFeatures?.weapon_detected ? '⚠ DETECTED' : 'CLEAR'}
                            </div>
                        </div>
                        <div className={`bg-black/40 border rounded-lg p-2 text-center ${visionFeatures?.fire_detected || visionFeatures?.smoke_detected ? 'border-orange-500/50 bg-orange-500/10' : 'border-white/5'}`}>
                            <div className="text-[7px] text-white/30 uppercase mb-1">
                                <Flame size={8} className="inline mr-1" />Fire/Smoke
                            </div>
                            <div className={`text-[10px] font-bold ${visionFeatures?.fire_detected || visionFeatures?.smoke_detected ? 'text-orange-500 animate-pulse' : 'text-emerald-500'}`}>
                                {visionFeatures?.fire_detected ? '🔥 FIRE' : visionFeatures?.smoke_detected ? '💨 SMOKE' : 'CLEAR'}
                            </div>
                        </div>
                        <div className={`bg-black/40 border rounded-lg p-2 text-center ${visionFeatures?.authorized_person_present ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-white/5'}`}>
                            <div className="text-[7px] text-white/30 uppercase mb-1">
                                <Shield size={8} className="inline mr-1" />Auth
                            </div>
                            <div className={`text-[10px] font-bold ${visionFeatures?.authorized_person_present ? 'text-emerald-500' : 'text-white/40'}`}>
                                {visionFeatures?.authorized_person_present ? `✓ ${visionFeatures.authorized_username || 'KNOWN'}` : '—'}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Audio Intelligence Row */}
                <div className="space-y-2">
                    <div className="flex items-center gap-2 mb-1">
                        <Ear size={10} className="text-emerald-500" />
                        <span className="text-[8px] text-emerald-500 font-bold uppercase tracking-[0.2em]">AUDIO_INTEL</span>
                        {isAudioAnalyzing && <span className="text-[7px] text-cyan animate-pulse">ANALYZING...</span>}
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                        <div className={`bg-black/40 border rounded-lg p-2 text-center ${audioFeatures?.gunshot ? 'border-crimson/50 bg-crimson/10' : 'border-white/5'}`}>
                            <div className="text-[7px] text-white/30 uppercase mb-1">Gunshot</div>
                            <div className={`text-[10px] font-bold ${audioFeatures?.gunshot ? 'text-crimson animate-pulse' : 'text-emerald-500'}`}>
                                {audioFeatures?.gunshot ? '💥 DETECTED' : 'CLEAR'}
                            </div>
                        </div>
                        <div className={`bg-black/40 border rounded-lg p-2 text-center ${audioFeatures?.scream ? 'border-orange-500/50 bg-orange-500/10' : 'border-white/5'}`}>
                            <div className="text-[7px] text-white/30 uppercase mb-1">Scream</div>
                            <div className={`text-[10px] font-bold ${audioFeatures?.scream ? 'text-orange-500 animate-pulse' : 'text-emerald-500'}`}>
                                {audioFeatures?.scream ? '😱 DETECTED' : 'CLEAR'}
                            </div>
                        </div>
                        <div className={`bg-black/40 border rounded-lg p-2 text-center ${audioFeatures?.alarm ? 'border-cyan/50 bg-cyan/10' : 'border-white/5'}`}>
                            <div className="text-[7px] text-white/30 uppercase mb-1">Alarm</div>
                            <div className={`text-[10px] font-bold ${audioFeatures?.alarm ? 'text-cyan animate-pulse' : 'text-emerald-500'}`}>
                                {audioFeatures?.alarm ? '🚨 DETECTED' : 'CLEAR'}
                            </div>
                        </div>
                        <div className={`bg-black/40 border rounded-lg p-2 text-center ${audioFeatures?.explosion ? 'border-crimson/50 bg-crimson/10' : 'border-white/5'}`}>
                            <div className="text-[7px] text-white/30 uppercase mb-1">Explosion</div>
                            <div className={`text-[10px] font-bold ${audioFeatures?.explosion ? 'text-crimson animate-pulse' : 'text-emerald-500'}`}>
                                {audioFeatures?.explosion ? '💣 DETECTED' : 'CLEAR'}
                            </div>
                        </div>
                    </div>
                    {/* Top detected audio events */}
                    {lastAudioResult?.all_detected_events && lastAudioResult.all_detected_events.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                            {lastAudioResult.all_detected_events.slice(0, 5).map((ev, i) => (
                                <span key={i} className="text-[7px] px-1.5 py-0.5 bg-white/5 border border-white/10 rounded text-white/50">
                                    {ev.event} ({(ev.confidence * 100).toFixed(0)}%)
                                </span>
                            ))}
                        </div>
                    )}
                </div>

                {/* Status Bar */}
                <div className="flex items-center justify-between pt-2 border-t border-white/5">
                    <div className="flex items-center gap-2">
                        <Activity size={12} className={isAnalyzing || isAudioAnalyzing ? "text-cyan animate-spin" : "text-white/20"} />
                        <span className="text-[10px] text-white/60 font-bold">
                            {isAnalyzing ? "VISION_SCAN..." : isAudioAnalyzing ? "AUDIO_SCAN..." : "MONITORING_IDLE"}
                        </span>
                    </div>
                    <span className="text-[10px] text-cyan font-bold italic underline">LEVEL_04_SENTINEL</span>
                </div>
            </div>
        </div>
    );
}
