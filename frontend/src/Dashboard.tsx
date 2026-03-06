import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, Shield, Activity, MapPin, Clock, CheckCircle2, Users, Send, LogOut, ChevronRight, Globe } from 'lucide-react';
import { cn } from './lib/utils';
import LiveMap from './components/LiveMap';
import CCTVAnalyzer from './components/CCTVAnalyzer';
import BiometricEnrollment from './components/BiometricEnrollment';
import WalkieTalkie from './components/WalkieTalkie';
import TacticalRadar from './components/TacticalRadar';
import { useMemo } from 'react';

interface Incident {
  id: string;
  timestamp: string;
  raw_data: {
    text: string;
    location: string;
    source: string;
    reporter_id: string;
  };
  classification: {
    incident_type: string;
    severity: string;
    location_extracted: string;
    entities: string[];
    lat?: number;
    lng?: number;
  };
  playbook: {
    priority: number;
    recommendations: string[];
    teams_to_notify: string[];
  };
  status: string;
  fusion_analysis?: {
    vision: any;
    audio: any;
    motion: any;
    fusion: any;
  };
}

const SEVERITY_COLORS: Record<string, string> = {
  CRITICAL: 'text-crimson border-crimson/50 bg-crimson/10',
  HIGH: 'text-orange-500 border-orange-500/50 bg-orange-500/10',
  MEDIUM: 'text-cyan border-cyan/50 bg-cyan/10',
  LOW: 'text-emerald-500 border-emerald-500/50 bg-emerald-500/10',
};

export default function Dashboard() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [role, setRole] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [reportText, setReportText] = useState('');
  const [reportLocation, setReportLocation] = useState('');
  const [isReporting, setIsReporting] = useState(false);
  const [userLocation, setUserLocation] = useState<{ lat: number, lng: number } | null>(null);
  const [dispatchIncident, setDispatchIncident] = useState<Incident | null>(null);
  const [username, setUsername] = useState<string>('Anonymous');
  const navigate = useNavigate();

  const radarMetrics = useMemo(() => {
    const active = incidents.filter(i => i.status === 'ACTIVE');
    const critical = active.filter(i => i.classification.severity === 'CRITICAL').length;

    // Vision: % of incidents with vision alerts (default 95 if none)
    const visionVal = active.length ? (active.filter(i => i.fusion_analysis?.vision?.detected).length / active.length) * 100 : 95;

    // Audio: % of incidents with audio alerts (default 88 if none)
    const audioVal = active.length ? (active.filter(i => i.fusion_analysis?.audio?.audio_alert).length / active.length) * 100 : 88;

    // Security Score: starts at 100, drops per critical incident
    const securityVal = Math.max(10, 100 - (critical * 20));

    // Personnel: availability based on incident load
    const personnelVal = Math.max(25, 92 - (active.length * 8));

    // Infra: pseudo health
    const infraVal = 99;

    return [
      { category: 'vision', label: 'Vision', value: Math.round(visionVal) },
      { category: 'audio', label: 'Audio', value: Math.round(audioVal) },
      { category: 'security', label: 'Security', value: Math.round(securityVal) },
      { category: 'personnel', label: 'Personnel', value: Math.round(personnelVal) },
      { category: 'infra', label: 'Infra', value: Math.round(infraVal) },
    ];
  }, [incidents]);

  useEffect(() => {
    // 1. Get Live User Location
    if ("geolocation" in navigator) {
      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          setUserLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          });
        },
        (err) => console.error("Geolocation error:", err),
        { enableHighAccuracy: true }
      );
      return () => navigator.geolocation.clearWatch(watchId);
    }
  }, []);

  useEffect(() => {
    const userRole = localStorage.getItem('user_role');
    if (!userRole) {
      navigate('/login');
      return;
    }
    setRole(userRole);
    setUsername(localStorage.getItem('username') || 'Responder');

    // Initial Fetch
    fetch('http://localhost:8000/incidents')
      .then(res => res.json())
      .then(data => setIncidents(data))
      .catch(err => console.error("Fetch error:", err));

    // SSE Stream
    const eventSource = new EventSource('http://localhost:8000/incidents/stream');
    eventSource.onopen = () => setIsConnected(true);
    eventSource.onerror = () => setIsConnected(false);
    eventSource.onmessage = (event) => {
      const newIncident = JSON.parse(event.data);
      setIncidents(prev => [newIncident, ...prev]);
      if (['CRITICAL', 'HIGH'].includes(newIncident.classification.severity)) {
        new Audio('https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3').play().catch(() => { });
      }
    };

    return () => eventSource.close();
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem('user_role');
    navigate('/login');
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportText) return;
    setIsReporting(true);
    try {
      await fetch('http://localhost:8000/incidents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: reportText,
          location: reportLocation || (userLocation ? `${userLocation.lat}, ${userLocation.lng}` : "Unknown"),
          reporter_id: `student_${role}`,
          source: 'user',
          lat: userLocation?.lat,
          lng: userLocation?.lng
        })
      });
      setReportText('');
      setReportLocation('');
      alert("INCIDENT_REPORTED: System is processing your request.");
    } catch (err) {
      console.error(err);
    } finally {
      setIsReporting(false);
    }
  };

  const updateStatus = async (incidentId: string, newStatus: string) => {
    try {
      const response = await fetch(`http://localhost:8000/incidents/${incidentId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (response.ok) {
        // Update local state immediately
        setIncidents(prev => prev.map(inc =>
          inc.id === incidentId ? { ...inc, status: newStatus } : inc
        ));

        // Trigger Dispatch HUD if status is RESOLVING
        if (newStatus === 'RESOLVING') {
          const inc = incidents.find(i => i.id === incidentId);
          if (inc) setDispatchIncident(inc);
        }
      }
    } catch (err) {
      console.error("Status update failed:", err);
    }
  };

  if (!role) return null;

  return (
    <div className="min-h-screen bg-obsidian text-white font-mono selection:bg-cyan selection:text-black">
      {/* Full Screen Dispatch HUD */}
      {dispatchIncident && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 z-[100] bg-obsidian flex flex-col"
        >
          <div className="absolute top-8 left-8 z-[110] flex flex-col gap-4">
            <button
              onClick={() => setDispatchIncident(null)}
              className="bg-black/60 backdrop-blur-md border border-white/10 px-4 py-2 rounded text-[10px] font-bold text-white/60 hover:text-white transition-colors flex items-center gap-2"
            >
              <ChevronRight className="rotate-180" size={14} /> ABORT_DISPATCH
            </button>

            <div className="bg-black/80 backdrop-blur-xl border border-cyan/30 p-6 rounded-2xl max-w-sm shadow-2xl">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-2 h-2 rounded-full bg-cyan animate-ping" />
                <span className="text-[10px] text-cyan font-bold tracking-[0.3em]">MISSION_ACTIVE: DISPATCHING_UNIT</span>
              </div>
              <h2 className="text-xl font-bold italic mb-2">{dispatchIncident.classification.incident_type}</h2>
              <p className="text-xs text-white/40 mb-4">{dispatchIncident.classification.location_extracted}</p>
              <div className="space-y-4 pt-4 border-t border-white/10">
                {dispatchIncident.playbook.recommendations.map((rec, i) => (
                  <div key={i} className="flex gap-2 text-[10px] text-white/80 italic">
                    <span className="text-cyan">â€¢</span> {rec}
                  </div>
                ))}
              </div>
              <button
                onClick={() => {
                  updateStatus(dispatchIncident.id, 'RESOLVED');
                  setDispatchIncident(null);
                }}
                className="w-full mt-6 bg-cyan text-black py-3 rounded-lg font-bold text-xs hover:bg-white transition-colors"
              >
                COMPLETE_INTERVENTION
              </button>
            </div>
          </div>

          <div className="flex-1 relative">
            <LiveMap incidents={[dispatchIncident]} userLocation={userLocation} />
          </div>
        </motion.div>
      )}

      {/* Dashboard Header */}
      <header className="fixed top-0 left-0 w-full h-16 border-b border-white/10 bg-black/50 backdrop-blur-xl z-50 flex items-center justify-between px-8">
        <div className="flex items-center gap-4">
          <div className="text-xl font-bold tracking-tighter text-cyan">SENTINEL_{role.toUpperCase()}</div>
          <div className="hidden md:flex items-center gap-6 px-3 py-1 bg-white/5 rounded-full border border-white/10">
            <div className="flex items-center gap-2">
              <div className={cn("w-2 h-2 rounded-full animate-pulse", isConnected ? "bg-emerald-500" : "bg-crimson")} />
              <span className="text-[10px] uppercase tracking-widest text-white/40">{isConnected ? "Link Active" : "Link Lost"}</span>
            </div>
            {userLocation && (
              <div className="flex items-center gap-2 border-l border-white/10 pl-6">
                <Globe size={12} className="text-cyan animate-pulse" />
                <span className="text-[10px] uppercase tracking-widest text-cyan/70">GPS_LOCKED: {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button onClick={handleLogout} className="p-2 text-white/40 hover:text-white transition-colors">
            <LogOut size={18} />
          </button>
          <div className="h-8 w-[1px] bg-white/10" />
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block leading-none">
              <div className="text-[10px] text-white/40 uppercase tracking-widest mb-1">Session_Active</div>
              <div className="text-xs font-bold text-white italic">{role.toUpperCase()}_MODE</div>
            </div>
            <div className="w-8 h-8 rounded-full bg-cyan/20 border border-cyan/40 flex items-center justify-center">
              <Shield size={16} className="text-cyan" />
            </div>
          </div>
        </div>
      </header>

      <main className="pt-24 pb-12 px-4 md:px-8 max-w-[1600px] mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

          {/* LEFT SIDEBAR: TACTICAL & COMMS (ADMIN/VOLUNTEER ONLY) */}
          {(role === 'admin' || role === 'volunteer') && (
            <div className="lg:col-span-3 space-y-6">
              <div className="space-y-4">
                <h3 className="text-[10px] font-bold tracking-[0.3em] text-cyan/60 uppercase px-1 flex items-center gap-2">
                  <div className="w-1 h-1 bg-cyan rounded-full animate-ping" /> Tactical_Communications
                </h3>
                <WalkieTalkie username={username} />
              </div>

              {role === 'admin' && (
                <div className="space-y-4">
                  <h3 className="text-[10px] font-bold tracking-[0.3em] text-cyan/60 uppercase px-1 flex items-center gap-2">
                    <div className="w-1 h-1 bg-cyan rounded-full" /> Surveillance_Analytics
                  </h3>
                  <TacticalRadar data={radarMetrics} />
                </div>
              )}

              <div className="border border-white/10 bg-black/60 rounded-xl p-5 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-cyan/5 blur-2xl -z-10" />
                <h3 className="text-[9px] font-bold mb-4 flex items-center gap-2 uppercase tracking-[0.2em] text-white/40">
                  <Activity size={12} className="text-cyan" /> SYSTEM_VITALITY
                </h3>
                <div className="space-y-4">
                  {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map(sev => {
                    const count = incidents.filter(i => i.classification.severity === sev).length;
                    const total = incidents.length || 1;
                    return (
                      <div key={sev}>
                        <div className="flex justify-between text-[9px] mb-1">
                          <span className="text-white/40">{sev}</span>
                          <span className="font-bold text-white/60">{count}</span>
                        </div>
                        <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                          <motion.div initial={{ width: 0 }} animate={{ width: `${(count / total) * 100}%` }} className={cn(
                            "h-full",
                            sev === 'CRITICAL' ? 'bg-crimson' : sev === 'HIGH' ? 'bg-orange-500' : sev === 'MEDIUM' ? 'bg-cyan' : 'bg-emerald-500'
                          )} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* MAIN CENTER WORKSPACE */}
          <div className={cn(
            "space-y-6",
            role === 'student' ? "lg:col-span-12 max-w-4xl mx-auto w-full" : "lg:col-span-6"
          )}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="h-[400px] w-full rounded-2xl overflow-hidden border border-white/10 shadow-2xl"
            >
              <LiveMap incidents={incidents} userLocation={userLocation} />
            </motion.div>

            {role === 'student' && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
                <div className="bg-crimson/5 border border-crimson/20 p-8 rounded-2xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-crimson/10 blur-3xl rounded-full -translate-y-1/2 translate-x-1/2" />
                  <div className="relative z-10">
                    <h2 className="text-3xl font-bold tracking-tighter mb-2 italic uppercase">Initiate_Alert</h2>
                    <p className="text-white/40 text-sm mb-8 tracking-tighter uppercase font-bold">Secure_Uplink_Active // {username}</p>

                    <form onSubmit={submitReport} className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <input
                          value={reportLocation}
                          onChange={(e) => setReportLocation(e.target.value)}
                          placeholder="LOCATION (e.g. Science Block)"
                          className="bg-black/60 border border-white/10 rounded-lg p-3 text-sm focus:border-cyan/50 focus:outline-none font-mono"
                        />
                        <div className="bg-black/40 border border-white/5 rounded-lg p-3 text-[10px] text-white/40 flex items-center italic">
                          GPS_MODE: {userLocation ? `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}` : "LOCKED"}
                        </div>
                      </div>
                      <textarea
                        value={reportText}
                        onChange={(e) => setReportText(e.target.value)}
                        placeholder="DESCRIBE_SITUATION..."
                        rows={4}
                        className="w-full bg-black/60 border border-white/10 rounded-lg p-4 text-sm focus:border-cyan/50 focus:outline-none italic font-mono"
                      />
                      <button
                        disabled={isReporting || !reportText}
                        className="w-full bg-crimson hover:bg-black hover:text-crimson hover:border-crimson border border-transparent py-4 rounded-xl font-bold flex items-center justify-center gap-3 transition-all uppercase tracking-widest"
                      >
                        {isReporting ? "Transmitting..." : "Send_Emergency_Signal"}
                        <Send size={18} />
                      </button>
                    </form>
                  </div>
                </div>
              </motion.div>
            )}

            {(role === 'volunteer' || role === 'admin') && (
              <div className="space-y-6">
                <div className="flex items-center justify-between mb-4 px-2">
                  <h2 className="text-sm font-bold flex items-center gap-3 italic tracking-widest text-white/60">
                    <Activity className="text-cyan animate-pulse" size={16} />
                    {role === 'admin' ? 'SYSTEM_INTELLIGENCE_STREAM' : 'SECTOR_RESPONSE_FEED'}
                  </h2>
                </div>

                <AnimatePresence initial={false}>
                  {incidents.length === 0 ? (
                    <div className="h-48 border border-dashed border-white/10 rounded-xl flex items-center justify-center text-white/20 italic text-xs">
                      Establishing link to tactical core...
                    </div>
                  ) : (
                    incidents.map((incident) => (
                      <motion.div
                        key={incident.id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="group border border-white/10 bg-black/40 rounded-2xl overflow-hidden hover:border-cyan/40 transition-all duration-300 shadow-xl mb-6"
                      >
                        <div className="p-5">
                          <div className="flex justify-between items-start mb-4">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className={cn("px-2 py-0.5 rounded text-[8px] font-black border", SEVERITY_COLORS[incident.classification.severity] || SEVERITY_COLORS.MEDIUM)}>
                                  {incident.classification.severity}
                                </span>
                                <span className="text-white/20 text-[8px] font-mono">ID_{incident.id.slice(0, 6)}</span>
                              </div>
                              <h3 className="text-lg font-bold text-white group-hover:text-cyan transition-colors italic leading-tight">
                                {incident.classification.incident_type} // {incident.classification.location_extracted}
                              </h3>
                            </div>
                            <div className="text-[9px] text-white/30 italic font-mono uppercase">
                              {new Date(incident.timestamp).toLocaleTimeString()}
                            </div>
                          </div>

                          <p className="text-xs text-white/70 bg-white/5 p-4 rounded-lg border border-white/5 mb-6 italic border-l-2 border-l-cyan">
                            "{incident.raw_data.text}"
                          </p>

                          {incident.fusion_analysis && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                              <div className="p-3 bg-white/2 border border-white/5 rounded-lg">
                                <span className="text-[8px] block text-cyan/60 font-bold mb-2 uppercase tracking-widest">Vision</span>
                                <div className="text-[10px] space-y-1">
                                  <div className="flex justify-between"><span className="text-white/20">Entity:</span> <span className="text-white font-bold">{incident.fusion_analysis.vision?.person_count ?? 0}</span></div>
                                  <div className="flex justify-between"><span className="text-white/20">Status:</span> <span className={incident.fusion_analysis.vision?.vision_features?.weapon_detected ? "text-crimson font-bold" : "text-emerald-500 font-bold"}>{incident.fusion_analysis.vision?.vision_features?.weapon_detected ? "ARMED" : "CLEAR"}</span></div>
                                </div>
                              </div>
                              <div className="p-3 bg-white/2 border border-white/5 rounded-lg">
                                <span className="text-[8px] block text-emerald-500/60 font-bold mb-2 uppercase tracking-widest">Audio</span>
                                <div className="text-[10px] space-y-1">
                                  <div className="flex justify-between"><span className="text-white/20">Type:</span> <span className="text-white truncate">{incident.fusion_analysis.audio?.event_type || "None"}</span></div>
                                  <div className="flex justify-between"><span className="text-white/20">Conf:</span> <span className="text-white">{(incident.fusion_analysis.audio?.confidence * 100).toFixed(0)}%</span></div>
                                </div>
                              </div>
                              <div className="p-3 bg-white/2 border border-white/5 rounded-lg">
                                <span className="text-[8px] block text-orange-500/60 font-bold mb-2 uppercase tracking-widest">Motion</span>
                                <div className="text-[10px] space-y-1">
                                  <div className="flex justify-between"><span className="text-white/20">Event:</span> <span className="text-white truncate">{incident.fusion_analysis.motion?.motion_event || "Idle"}</span></div>
                                  <div className="flex justify-between"><span className="text-white/20">State:</span> <span className="text-white">ACTIVE</span></div>
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="flex justify-end gap-3 pt-4 border-t border-white/5">
                            {role === 'admin' && incident.status === 'ACTIVE' && (
                              <button onClick={() => updateStatus(incident.id, 'ABORTED')} className="text-[9px] font-bold text-crimson/50 hover:text-crimson transition-colors uppercase tracking-widest">Abort_Mission</button>
                            )}
                            {incident.status === 'ACTIVE' ? (
                              <button onClick={() => updateStatus(incident.id, 'RESOLVING')} className="px-6 py-2 bg-white text-black text-[9px] font-black rounded uppercase hover:bg-cyan transition-colors">Respond_to_Sector</button>
                            ) : (
                              <span className="text-[9px] font-bold text-white/20 uppercase px-3 py-1 bg-white/5 rounded border border-white/5">{incident.status}</span>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    ))
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* RIGHT SIDEBAR: SENSORS & NETWORK (ADMIN/VOLUNTEER ONLY) */}
          {(role === 'admin' || role === 'volunteer') && (
            <div className="lg:col-span-3 space-y-6">
              {role === 'admin' && (
                <div className="space-y-4">
                  <h3 className="text-[10px] font-bold tracking-[0.3em] text-cyan/60 uppercase px-1 flex items-center gap-2">
                    <div className="w-1 h-1 bg-cyan rounded-full" /> Active_Sensors
                  </h3>
                  <div className="space-y-6">
                    <CCTVAnalyzer />
                    <BiometricEnrollment username={localStorage.getItem('username') || 'admin'} />
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <h3 className="text-[10px] font-bold tracking-[0.3em] text-cyan/60 uppercase px-1 flex items-center gap-2">
                  <div className="w-1 h-1 bg-cyan rounded-full" /> Deployment_Topology
                </h3>
                <div className="border border-white/10 bg-black/60 rounded-xl p-5">
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div className="p-3 bg-white/5 rounded-lg border border-white/5">
                      <div className="text-[8px] text-white/30 mb-1 uppercase tracking-widest">Volunteers</div>
                      <div className="text-xl font-bold text-cyan font-mono">42</div>
                    </div>
                    <div className="p-3 bg-white/5 rounded-lg border border-white/5">
                      <div className="text-[8px] text-white/30 mb-1 uppercase tracking-widest">Nodes</div>
                      <div className="text-xl font-bold text-white font-mono">1.2K</div>
                    </div>
                  </div>
                  <div className="p-3 bg-cyan/5 border border-cyan/20 rounded-lg">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-[8px] text-cyan font-bold">CORE_LINK</span>
                      <span className="text-[8px] text-cyan font-bold italic">98.2%</span>
                    </div>
                    <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-cyan w-[98%] animate-pulse" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="border border-white/10 bg-black/60 rounded-xl p-5">
                <h3 className="text-[9px] font-bold mb-4 uppercase tracking-[0.2em] text-white/40">Resource_States</h3>
                <div className="space-y-2">
                  {[
                    { label: "Fire_Logic_Grid", status: "NOMINAL", color: "text-emerald-500" },
                    { label: "Med_Units_Sec_B", status: "DEPLOYED", color: "text-orange-500" },
                    { label: "CCTV_AI_Uplink", status: "STABLE", color: "text-cyan" }
                  ].map((res, i) => (
                    <div key={i} className="flex justify-between items-center text-[10px] p-2 bg-white/2 rounded border border-white/5">
                      <span className="text-white/40 uppercase tracking-tighter">{res.label}</span>
                      <span className={cn("font-bold italic text-[8px]", res.color)}>{res.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
