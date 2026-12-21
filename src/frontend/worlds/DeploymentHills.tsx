"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useGameStore } from "@/lib/store";
import { api } from "@/lib/api";
import { Button, Badge, Card, CardHeader, CardTitle, CardContent, HelpIcon, TerminalCard } from "@/components/ui";
import { Dialog } from "@/components/dialog";
import { ClusterStateViewer, QuestTracker, SectorSwitcher } from "@/components/game";
import { NPCCard } from "@/components/npc";
import { HelpPanel } from "@/components/help";
import { YAMLEditor, YAMLBuilder } from "@/components/yaml";
import { QuestHints } from "@/components/quest";
import { CommandInput, CommandHistory } from "@/components/command";
import { SettingsPanel } from "@/components/settings";
import { getSettings } from "@/lib/settings";
import { DialogNode, NPC } from "@/shared/types/game";
import { ClusterState } from "@/shared/types/kubernetes";
import {
  deploymentHillsWorld,
  deployCaptainDialogTree,
  watchtowerDialog,
  hillScoutsDialog,
  signalBeaconDialog,
  getDeployCaptainDialogId,
} from "@/shared/data/world2Data";
import {
  evaluateQuestCompletion,
  evaluateCommandObjective,
} from "@/shared/lib/questCompletion";
import { SCENARIO_BY_QUEST, getScenarioToRestore } from "@/shared/lib/questScenarios";
import { formatError } from "@/lib/errorTranslator";
import { WORLDS } from "@/shared/constants";

const COMPLETION_DIALOG_BY_QUEST: Record<string, string> = {
  "dh-quest1": "dh-quest1-complete",
  "dh-quest2": "dh-quest2-complete",
  "dh-quest3": "dh-quest3-complete",
  "dh-boss": "dh-boss-complete",
};

const TALK_OBJECTIVE_BY_NPC: Record<string, { questId: string; objectiveId: string }> = {
  watchtower: { questId: "dh-quest1", objectiveId: "dh-obj1-1" },
  "hill-scouts": { questId: "dh-quest2", objectiveId: "dh-obj2-1" },
  "signal-beacon": { questId: "dh-quest3", objectiveId: "dh-obj3-1" },
};

export default function DeploymentHills() {
  const {
    player,
    clusterState,
    setClusterState,
    activeQuest,
    setActiveQuest,
    currentDialog,
    setCurrentDialog,
    updateQuestObjective,
    completeQuest,
    initializeWorlds,
  } = useGameStore();

  const [npcs] = useState(deploymentHillsWorld.npcs);
  const [quests] = useState(deploymentHillsWorld.quests);
  const [activeNPC, setActiveNPC] = useState<NPC | null>(null);
  const [showYAMLEditor, setShowYAMLEditor] = useState(false);
  const [showYAMLBuilder, setShowYAMLBuilder] = useState(false);
  const [commandOutput, setCommandOutput] = useState("");
  const [errorDetails, setErrorDetails] = useState<ReturnType<typeof formatError> | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [easyMode, setEasyMode] = useState(false);
  const completingQuestRef = useRef<string | null>(null);

  const loadClusterState = async (): Promise<ClusterState | null> => {
    try {
      const state = await api.getClusterState();
      setClusterState(state);
      return state;
    } catch (error) {
      console.error("Failed to load cluster state:", error);
      return null;
    }
  };

  const loadScenario = async (scenarioId: string): Promise<ClusterState | null> => {
    try {
      const response = await api.loadScenario(scenarioId);
      setClusterState(response.state);
      return response.state;
    } catch (error) {
      console.error("Failed to load scenario:", error);
      return null;
    }
  };

  useEffect(() => {
    initializeWorlds();
  }, [initializeWorlds]);

  // Restore active Sector 02 quest scenario on mount/reload/backend restart.
  // Same restore-start-scenario behavior as World 1 (mid-quest edits reset).
  useEffect(() => {
    let cancelled = false;

    const restoreClusterForSavedProgress = async () => {
      initializeWorlds();
      const quest = useGameStore.getState().activeQuest;
      // Only restore Sector 02 scenarios while in this world
      const isWorld2Quest = quest?.id?.startsWith("dh-");
      const scenarioId = isWorld2Quest ? getScenarioToRestore(quest?.id) : null;

      try {
        if (scenarioId) {
          const response = await api.loadScenario(scenarioId);
          if (!cancelled) {
            setClusterState(response.state);
          }
        } else {
          const state = await api.getClusterState();
          if (!cancelled) {
            setClusterState(state);
          }
        }
      } catch (error) {
        console.error("Failed to restore cluster for Sector 02 progress:", error);
      }
    };

    const run = () => {
      if (cancelled) return;
      void restoreClusterForSavedProgress();
    };

    if (useGameStore.persist.hasHydrated()) {
      run();
      return () => {
        cancelled = true;
      };
    }

    const unsub = useGameStore.persist.onFinishHydration(run);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [initializeWorlds, setClusterState]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const settings = getSettings();
    setEasyMode(settings.easyMode);
  }, [showSettings]);

  const handleDialogAction = useCallback(
    (action: { type: string; payload?: any }) => {
      switch (action.type) {
        case "start-quest": {
          const questId = action.payload?.questId as string | undefined;
          if (!questId) return;

          if (player.completedQuests.includes(questId)) {
            return;
          }
          if (activeQuest?.id === questId) {
            return;
          }

          const quest = quests.find((q) => q.id === questId);
          if (!quest) return;

          setActiveQuest({
            ...quest,
            isActive: true,
            isCompleted: false,
            objectives: quest.objectives.map((o) => ({ ...o, isCompleted: false })),
          });
          completingQuestRef.current = null;

          const scenarioId = SCENARIO_BY_QUEST[questId];
          if (scenarioId) {
            loadScenario(scenarioId);
          }
          break;
        }
      }
    },
    [activeQuest?.id, player.completedQuests, quests, setActiveQuest]
  );

  const showDeployCaptainDialog = useCallback(
    (nodeId: string) => {
      const captain = npcs.find((n) => n.id === "deploy-captain");
      const dialog = deployCaptainDialogTree[nodeId];
      if (!captain || !dialog) return;
      setActiveNPC(captain);
      setCurrentDialog(dialog);
      if (dialog.action) {
        handleDialogAction(dialog.action);
      }
    },
    [npcs, setCurrentDialog, handleDialogAction]
  );

  const handleNPCClick = (npc: NPC) => {
    setActiveNPC(npc);

    if (npc.id === "deploy-captain") {
      const dialogId = getDeployCaptainDialogId(player.completedQuests, activeQuest?.id);
      const dialog = deployCaptainDialogTree[dialogId] || npc.dialogTree;
      setCurrentDialog(dialog);
      return;
    }

    setCurrentDialog(npc.dialogTree);

    const talkObjective = TALK_OBJECTIVE_BY_NPC[npc.id];
    if (
      talkObjective &&
      activeQuest?.id === talkObjective.questId &&
      !player.completedQuests.includes(talkObjective.questId)
    ) {
      updateQuestObjective(talkObjective.questId, talkObjective.objectiveId, true);
    }
  };

  const handleDialogChoice = useCallback(
    (nextNodeId: string) => {
      if (!activeNPC) return;

      let dialogTree: Record<string, DialogNode> = {};
      switch (activeNPC.id) {
        case "deploy-captain":
          dialogTree = deployCaptainDialogTree;
          break;
        case "watchtower":
          dialogTree = watchtowerDialog;
          break;
        case "hill-scouts":
          dialogTree = hillScoutsDialog;
          break;
        case "signal-beacon":
          dialogTree = signalBeaconDialog;
          break;
      }

      const nextDialog = dialogTree[nextNodeId];
      if (nextDialog) {
        if (nextDialog.action) {
          handleDialogAction(nextDialog.action);
        }
        setCurrentDialog(nextDialog);
      } else {
        setCurrentDialog(undefined);
        setActiveNPC(null);
      }
    },
    [activeNPC, handleDialogAction, setCurrentDialog]
  );

  const finishQuestIfComplete = useCallback(
    (state: ClusterState | null) => {
      const quest = useGameStore.getState().activeQuest;
      if (!quest || !state) return;
      if (completingQuestRef.current === quest.id) return;
      if (useGameStore.getState().player.completedQuests.includes(quest.id)) return;

      const result = evaluateQuestCompletion(quest, state);
      for (const objectiveId of result.completedObjectiveIds) {
        updateQuestObjective(quest.id, objectiveId, true);
      }

      if (!result.isComplete) return;

      completingQuestRef.current = quest.id;
      completeQuest(quest.id);
      setCommandOutput(`[SUCCESS] Quest Complete! +${quest.rewards.xp} XP`);

      const completionDialogId = COMPLETION_DIALOG_BY_QUEST[quest.id];
      if (completionDialogId) {
        setTimeout(() => showDeployCaptainDialog(completionDialogId), 300);
      }
    },
    [completeQuest, showDeployCaptainDialog, updateQuestObjective]
  );

  const executeCommand = async (command: string) => {
    setCommandHistory((prev) => {
      const newHistory = [...prev, command];
      return newHistory.slice(-50);
    });

    setIsLoading(true);
    setErrorDetails(null);
    try {
      const result = await api.executeKubectl(command);

      if (result.exitCode !== 0) {
        const formatted = formatError(result.output);
        setErrorDetails(formatted);
        setCommandOutput(result.output);
      } else {
        setCommandOutput(result.output);
        setErrorDetails(null);
      }

      const quest = useGameStore.getState().activeQuest;
      if (quest) {
        const objectiveId = evaluateCommandObjective(quest.id, command, result.exitCode);
        if (objectiveId) {
          updateQuestObjective(quest.id, objectiveId, true);
        }
      }

      const state = await loadClusterState();
      finishQuestIfComplete(state);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const formatted = formatError(errorMessage);
      setErrorDetails(formatted);
      setCommandOutput(`Error: ${errorMessage}`);
    } finally {
      setIsLoading(false);
    }
  };

  const applyYAML = async (yaml: string) => {
    if (!yaml.trim()) {
      setCommandOutput("Error: No YAML provided");
      return;
    }

    setIsLoading(true);
    setErrorDetails(null);
    try {
      const result = await api.applyYAML(yaml);
      setCommandOutput(result.message);
      setShowYAMLEditor(false);
      setErrorDetails(null);

      const state = await loadClusterState();
      finishQuestIfComplete(state);
    } catch (error: any) {
      const errorMessage = error.message || String(error);
      const formatted = formatError(errorMessage);
      setErrorDetails(formatted);
      setCommandOutput(`Error: ${errorMessage}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-terminal-bg p-4 relative scanlines">
      <div className="fixed inset-0 circuit-bg opacity-20 pointer-events-none" />
      <div className="fixed inset-0 hex-bg opacity-10 pointer-events-none" />

      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background: "radial-gradient(ellipse at center, transparent 0%, rgba(0,0,0,0.3) 100%)",
        }}
      />

      <div className="max-w-7xl mx-auto space-y-4 relative z-10">
        <div className="flex flex-col gap-3 lg:flex-row lg:justify-between lg:items-center">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-terminal-purple animate-pulse" />
              <h1 className="text-3xl font-bold text-terminal-purple font-mono tracking-wide">
                SECTOR_02: DEPLOYMENT_HILLS
              </h1>
            </div>
            <p className="text-terminal-cyan/70 mt-1 font-mono text-sm ml-6">
              &gt; Master replicas, labels/selectors, and rollout strategies
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SectorSwitcher currentWorldId={WORLDS.DEPLOYMENT_HILLS} />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowHelp(true)}
              title="Open Help Panel"
            >
              [?] HELP
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowSettings(true)}
              title="Open Settings"
            >
              [*] CONFIG
            </Button>
            {easyMode && (
              <Badge variant="success" size="sm">
                EASY_MODE
              </Badge>
            )}
            <Badge variant="purple">LVL_{player.level}</Badge>
            <div className="text-sm text-terminal-cyan font-mono">XP: {player.xp}</div>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-4">
            <TerminalCard title="cluster_entities.sh">
              <div className="flex items-center space-x-2 mb-4">
                <CardTitle className="text-lg">CLUSTER ENTITIES</CardTitle>
                <HelpIcon content="Interact with cluster entities to receive missions about Deployments, replicas, and rollouts." />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {npcs.map((npc) => (
                  <NPCCard
                    key={npc.id}
                    npc={npc}
                    onInteract={() => handleNPCClick(npc)}
                    hasQuestIndicator={
                      npc.id === "deploy-captain" &&
                      !activeQuest &&
                      !player.completedQuests.includes("dh-boss")
                    }
                  />
                ))}
              </div>
            </TerminalCard>

            <TerminalCard title="kubectl_interface.sh">
              <div className="flex items-center space-x-2 mb-4">
                <CardTitle className="text-lg">COMMAND INTERFACE</CardTitle>
                <HelpIcon content="Execute kubectl commands. Use scale, get deployments, and describe to manage the hills." />
              </div>
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => executeCommand("kubectl get deployments -n hills")}
                    disabled={isLoading}
                    title="kubectl get deployments -n hills"
                  >
                    GET_DEPLOYS
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => executeCommand("kubectl get pods -n hills")}
                    disabled={isLoading}
                    title="kubectl get pods -n hills"
                  >
                    GET_PODS
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => executeCommand("kubectl get namespaces")}
                    disabled={isLoading}
                    title="kubectl get namespaces"
                  >
                    GET_NAMESPACES
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowYAMLEditor(!showYAMLEditor)}
                  >
                    {showYAMLEditor ? "CLOSE_EDITOR" : "YAML_EDITOR"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowYAMLBuilder(!showYAMLBuilder)}
                    title="Visual YAML builder"
                  >
                    {showYAMLBuilder ? "CLOSE_BUILDER" : "YAML_BUILDER"}
                  </Button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-xs text-terminal-gray font-mono">
                      &gt; Enter kubectl command (scale, get, describe supported):
                    </div>
                    <CommandHistory history={commandHistory} onSelectCommand={executeCommand} />
                  </div>
                  <CommandInput
                    onExecute={executeCommand}
                    isLoading={isLoading}
                    placeholder="kubectl get deployments -n hills"
                  />
                </div>

                {showYAMLBuilder && (
                  <YAMLBuilder
                    onGenerate={(yaml) => {
                      setShowYAMLBuilder(false);
                      setShowYAMLEditor(true);
                      setCommandOutput(
                        `[INFO] YAML generated. Review and apply in editor.\n\n${yaml}`
                      );
                    }}
                    onCancel={() => setShowYAMLBuilder(false)}
                  />
                )}

                {showYAMLEditor && (
                  <YAMLEditor
                    questId={activeQuest?.id}
                    onApply={applyYAML}
                    onCancel={() => setShowYAMLEditor(false)}
                    isLoading={isLoading}
                  />
                )}

                {commandOutput && (
                  <div className="space-y-2">
                    <div className="bg-terminal-black p-3 rounded border border-terminal-purple/20 font-mono text-sm text-terminal-green/90 whitespace-pre-wrap max-h-48 overflow-y-auto terminal-scrollbar">
                      <span className="text-terminal-gray">&gt; </span>
                      {commandOutput}
                    </div>

                    {errorDetails?.friendly && (
                      <Card variant="bordered" className="border-terminal-red/30 bg-terminal-red/5">
                        <CardHeader>
                          <CardTitle className="text-lg text-terminal-red">
                            [ERROR] {errorDetails.friendly.title}
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            <p className="text-sm text-terminal-white/80">
                              {errorDetails.friendly.message}
                            </p>
                            {errorDetails.friendly.suggestions.length > 0 && (
                              <div>
                                <div className="text-xs font-semibold text-terminal-amber mb-2 font-mono">
                                  SUGGESTED_ACTIONS:
                                </div>
                                <ul className="list-none space-y-1 text-sm text-terminal-white/70">
                                  {errorDetails.friendly.suggestions.map((suggestion, index) => (
                                    <li key={index} className="font-mono">
                                      <span className="text-terminal-cyan">&gt;</span> {suggestion}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {errorDetails.friendly.exampleCommand && (
                              <div>
                                <div className="text-xs font-semibold text-terminal-amber mb-1 font-mono">
                                  EXAMPLE_COMMAND:
                                </div>
                                <div className="bg-terminal-black p-2 rounded font-mono text-xs text-terminal-cyan border border-terminal-cyan/30">
                                  {errorDetails.friendly.exampleCommand}
                                </div>
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                )}
              </div>
            </TerminalCard>

            <div>
              <div className="mb-2 flex items-center space-x-2">
                <HelpIcon content="Click on any resource to run kubectl describe." />
                <span className="text-xs text-terminal-gray font-mono">Click resources to inspect</span>
              </div>
              <ClusterStateViewer
                clusterState={clusterState}
                onResourceClick={(type, name, namespace) => {
                  executeCommand(`kubectl describe ${type} ${name} -n ${namespace}`);
                }}
              />
            </div>
          </div>

          <div className="space-y-4">
            <QuestTracker quest={activeQuest} />

            {activeQuest && (
              <TerminalCard title="quest_hints.log">
                <CardTitle className="text-lg mb-3">MISSION INTEL</CardTitle>
                <div className="space-y-3">
                  {activeQuest.objectives.map((objective) => (
                    <div key={objective.id}>
                      <div className="text-sm font-mono text-terminal-white/80 mb-1">
                        {objective.isCompleted ? (
                          <span className="line-through text-terminal-gray">
                            <span className="text-terminal-green">[DONE]</span>{" "}
                            {objective.description}
                          </span>
                        ) : (
                          <span>
                            <span className="text-terminal-amber">[PEND]</span>{" "}
                            {objective.description}
                          </span>
                        )}
                      </div>
                      {!objective.isCompleted && (
                        <QuestHints objective={objective} onShowHint={() => {}} />
                      )}
                    </div>
                  ))}
                </div>
              </TerminalCard>
            )}
          </div>
        </div>

        {currentDialog && (
          <Dialog
            dialog={currentDialog}
            onChoice={handleDialogChoice}
            onClose={() => {
              setCurrentDialog(undefined);
              setActiveNPC(null);
            }}
            npcName={activeNPC?.name}
          />
        )}

        <HelpPanel isOpen={showHelp} onClose={() => setShowHelp(false)} />

        <SettingsPanel
          isOpen={showSettings}
          onClose={() => {
            setShowSettings(false);
            setEasyMode(getSettings().easyMode);
          }}
        />
      </div>
    </div>
  );
}
