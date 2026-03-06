import React, { useMemo } from 'react';
import { motion } from 'framer-motion';

interface RadarData {
    category: string;
    value: number; // 0 to 100
    label: string;
}

interface TacticalRadarProps {
    data: RadarData[];
    size?: number;
}

export default function TacticalRadar({ data, size = 300 }: TacticalRadarProps) {
    const center = size / 2;
    const radius = (size / 2) * 0.8;
    const categories = data.length;
    const angleStep = (Math.PI * 2) / categories;

    // Generate background grid levels
    const levels = [0.2, 0.4, 0.6, 0.8, 1.0];

    const getCoordinates = (index: number, value: number) => {
        const angle = index * angleStep - Math.PI / 2;
        const r = (value / 100) * radius;
        return {
            x: center + r * Math.cos(angle),
            y: center + r * Math.sin(angle)
        };
    };

    // Build the polygon points for the data
    const dataPoints = useMemo(() => {
        return data.map((d, i) => {
            const { x, y } = getCoordinates(i, d.value);
            return `${x},${y}`;
        }).join(' ');
    }, [data, radius, center]);

    return (
        <div className="bg-obsidian/40 border border-white/5 rounded-2xl p-6 backdrop-blur-xl relative overflow-hidden group">
            {/* Background Glow */}
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-cyan/5 blur-3xl rounded-full group-hover:bg-cyan/10 transition-colors duration-700" />

            <div className="flex items-center gap-2 mb-6">
                <div className="w-1 h-4 bg-cyan rounded-full animate-pulse" />
                <h3 className="text-[10px] font-bold tracking-[0.3em] text-white/50 uppercase">Tactical_Intelligence_Profile</h3>
            </div>

            <div className="flex justify-center items-center">
                <svg width={size} height={size} className="overflow-visible">
                    {/* Grid Circles/Pentagons */}
                    {levels.map((level, i) => (
                        <motion.polygon
                            key={i}
                            points={data.map((_, idx) => {
                                const { x, y } = getCoordinates(idx, level * 100);
                                return `${x},${y}`;
                            }).join(' ')}
                            fill="none"
                            stroke="white"
                            strokeWidth="0.5"
                            strokeOpacity={0.1 + level * 0.1}
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: i * 0.1 }}
                        />
                    ))}

                    {/* Axes */}
                    {data.map((_, i) => {
                        const { x, y } = getCoordinates(i, 100);
                        return (
                            <line
                                key={i}
                                x1={center}
                                y1={center}
                                x2={x}
                                y2={y}
                                stroke="white"
                                strokeWidth="0.5"
                                strokeOpacity="0.1"
                                strokeDasharray="2,2"
                            />
                        );
                    })}

                    {/* Data Shape */}
                    <motion.polygon
                        points={dataPoints}
                        fill="rgba(0, 240, 255, 0.15)"
                        stroke="#00f0ff"
                        strokeWidth="2"
                        strokeLinejoin="round"
                        initial={{ opacity: 0, scale: 0 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ type: 'spring', damping: 20, stiffness: 100 }}
                    />

                    {/* Data Vertices */}
                    {data.map((d, i) => {
                        const { x, y } = getCoordinates(i, d.value);
                        return (
                            <motion.circle
                                key={i}
                                cx={x}
                                cy={y}
                                r="3"
                                fill="#00f0ff"
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                transition={{ delay: 0.5 + i * 0.1 }}
                                className="filter drop-shadow-[0_0_5px_rgba(0,240,255,1)]"
                            />
                        );
                    })}

                    {/* Labels */}
                    {data.map((d, i) => {
                        const { x, y } = getCoordinates(i, 115);
                        return (
                            <text
                                key={i}
                                x={x}
                                y={y}
                                textAnchor="middle"
                                className="fill-white/40 text-[8px] font-bold uppercase tracking-tighter"
                            >
                                {d.label}
                            </text>
                        );
                    })}
                </svg>
            </div>

            {/* Legend / Stats */}
            <div className="grid grid-cols-2 gap-2 mt-6 border-t border-white/5 pt-4">
                {data.map((d, i) => (
                    <div key={i} className="flex justify-between items-center px-2 py-1 bg-white/5 rounded border border-white/5">
                        <span className="text-[7px] text-white/40 font-bold uppercase">{d.label}</span>
                        <span className="text-[9px] text-cyan font-mono font-bold tracking-tighter">{d.value}%</span>
                    </div>
                ))}
            </div>
        </div>
    );
}
