"use client";

import dynamic from "next/dynamic";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useGameStore } from "@/lib/store";
import { WORLDS } from "@/shared/constants";
import { useEffect, useState } from "react";

const NamespaceForest = dynamic(() => import("@/worlds/NamespaceForest"), {
  ssr: false,
  loading: () => <SectorLoading label="SECTOR_01: NAMESPACE_FOREST" />,
});

const DeploymentHills = dynamic(() => import("@/worlds/DeploymentHills"), {
  ssr: false,
  loading: () => <SectorLoading label="SECTOR_02: DEPLOYMENT_HILLS" accent="purple" />,
});

function SectorLoading({
  label,
  accent = "green",
}: {
  label: string;
  accent?: "green" | "purple";
}) {
  const glow = accent === "purple" ? "text-terminal-purple" : "text-terminal-green";
  const bar =
    accent === "purple"
      ? "bg-gradient-to-r from-terminal-purple to-terminal-cyan"
      : "bg-gradient-to-r from-terminal-green to-terminal-cyan";

  return (
    <div className="min-h-screen bg-terminal-bg flex items-center justify-center scanlines">
      <div className="fixed inset-0 circuit-bg opacity-20 pointer-events-none" />

      <div className="text-center space-y-6 relative z-10">
        <div className="relative">
          <div className="w-24 h-24 mx-auto relative">
            <div className="absolute inset-0 border-2 border-terminal-green/30 rounded-full animate-pulse" />
            <div
              className="absolute inset-2 border-2 border-terminal-cyan/30 rounded-full animate-spin"
              style={{ animationDuration: "3s" }}
            />
            <div
              className="absolute inset-4 border-2 border-terminal-green/50 rounded-full animate-spin"
              style={{ animationDuration: "2s", animationDirection: "reverse" }}
            />
            <div className="absolute inset-8 bg-terminal-green/20 rounded-full animate-pulse" />
            <div className="absolute inset-9 bg-terminal-green rounded-full shadow-glow-green" />
          </div>
        </div>

        <div className="space-y-2">
          <div className={`${glow} text-2xl font-mono font-bold animate-text-glow`}>{label}</div>
          <div className="text-terminal-cyan text-sm font-mono">
            Establishing secure connection...
          </div>
        </div>

        <div className="w-64 mx-auto">
          <div className="h-1 bg-terminal-panel rounded-full overflow-hidden border border-terminal-green/20">
            <div
              className={`h-full ${bar} animate-pulse`}
              style={{
                width: "60%",
                animation: "pulse 1s ease-in-out infinite",
              }}
            />
          </div>
          <div className="text-xs text-terminal-gray font-mono mt-2">
            Loading cluster protocols...
          </div>
        </div>
      </div>
    </div>
  );
}

function GameWorldRouter() {
  const currentWorld = useGameStore((s) => s.player.currentWorld);
  const initializeWorlds = useGameStore((s) => s.initializeWorlds);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    initializeWorlds();
    if (useGameStore.persist.hasHydrated()) {
      setHydrated(true);
      return;
    }
    return useGameStore.persist.onFinishHydration(() => setHydrated(true));
  }, [initializeWorlds]);

  if (!hydrated) {
    return <SectorLoading label="LOADING_PROGRESS..." />;
  }

  if (currentWorld === WORLDS.DEPLOYMENT_HILLS) {
    return <DeploymentHills />;
  }

  return <NamespaceForest />;
}

export default function GamePage() {
  return (
    <ErrorBoundary>
      <GameWorldRouter />
    </ErrorBoundary>
  );
}
