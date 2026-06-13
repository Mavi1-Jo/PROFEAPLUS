"use client";

import React, { useEffect, useState } from "react";

export function AnimatedBackground() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none -z-10">
      {/* Ambient gradient blobs */}
      <div 
        className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] md:w-[700px] md:h-[700px] rounded-full bg-indigo-500/20 dark:bg-indigo-600/20 blur-[100px] md:blur-[140px] animate-pulse mix-blend-multiply dark:mix-blend-screen opacity-70" 
        style={{ animationDuration: '8s' }} 
      />
      <div 
        className="absolute top-[20%] right-[-10%] w-[600px] h-[600px] md:w-[800px] md:h-[800px] rounded-full bg-violet-500/20 dark:bg-violet-600/20 blur-[120px] md:blur-[160px] animate-pulse mix-blend-multiply dark:mix-blend-screen opacity-50" 
        style={{ animationDuration: '12s', animationDelay: '2s' }} 
      />
      <div 
        className="absolute bottom-[-20%] left-[20%] w-[700px] h-[700px] md:w-[900px] md:h-[900px] rounded-full bg-purple-500/20 dark:bg-purple-600/20 blur-[150px] md:blur-[180px] animate-pulse mix-blend-multiply dark:mix-blend-screen opacity-60" 
        style={{ animationDuration: '10s', animationDelay: '1s' }} 
      />
      {/* Light noise overlay for texture */}
      <div className="absolute inset-0 opacity-[0.015] dark:opacity-[0.03] mix-blend-overlay" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22noiseFilter%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.65%22 numOctaves=%223%22 stitchTiles=%22stitch%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23noiseFilter)%22/%3E%3C/svg%3E")' }}></div>
    </div>
  );
}
