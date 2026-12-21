"use client";

import { Button, Badge } from "@/components/ui";
import { useGameStore } from "@/lib/store";
import { WORLDS } from "@/shared/constants";
import { api } from "@/lib/api";

interface SectorSwitcherProps {
  currentWorldId: string;
}

/**
 * Travel between unlocked sectors. Clears the backend cluster when switching
 * so the destination world's scenarios load cleanly.
 */
export function SectorSwitcher({ currentWorldId }: SectorSwitcherProps) {
  const { worlds, setCurrentWorld, setClusterState, setCurrentDialog } = useGameStore();

  const forest = worlds.find((w) => w.id === WORLDS.NAMESPACE_FOREST);
  const hills = worlds.find((w) => w.id === WORLDS.DEPLOYMENT_HILLS);

  const travel = async (worldId: string) => {
    if (worldId === currentWorldId) return;
    const target = worlds.find((w) => w.id === worldId);
    if (!target?.isUnlocked) return;

    setCurrentDialog(undefined);
    setCurrentWorld(worldId);

    try {
      const result = await api.resetCluster();
      setClusterState(result.state);
    } catch (error) {
      console.error("Failed to reset cluster on sector travel:", error);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-mono text-terminal-gray mr-1">SECTORS:</span>
      <Button
        size="sm"
        variant={currentWorldId === WORLDS.NAMESPACE_FOREST ? "primary" : "ghost"}
        onClick={() => travel(WORLDS.NAMESPACE_FOREST)}
        title="Travel to Namespace Forest"
      >
        01_FOREST
      </Button>
      {hills?.isUnlocked ? (
        <Button
          size="sm"
          variant={currentWorldId === WORLDS.DEPLOYMENT_HILLS ? "primary" : "ghost"}
          onClick={() => travel(WORLDS.DEPLOYMENT_HILLS)}
          title="Travel to Deployment Hills"
        >
          02_HILLS
        </Button>
      ) : (
        <span title="Complete World 1 boss to unlock">
          <Badge variant="warning" size="sm">
            02_LOCKED
          </Badge>
        </span>
      )}
      {forest && currentWorldId === WORLDS.DEPLOYMENT_HILLS && (
        <span className="text-xs font-mono text-terminal-cyan/60 hidden md:inline">
          &gt; Return to Forest anytime
        </span>
      )}
    </div>
  );
}
