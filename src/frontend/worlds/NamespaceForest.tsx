"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useGameStore } from "@/lib/store";
import { api } from "@/lib/api";
import { Button, Badge, Card, CardHeader, CardTitle, CardContent, HelpIcon, TerminalCard } from "@/components/ui";
import { Dialog } from "@/components/dialog";
import { ClusterStateViewer, QuestTracker, SectorSwitcher } from "@/components/game";
import { WORLDS } from "@/shared/constants";
import { NPCCard } from "@/components/npc";
import { TerminalRift } from "@/components/terminal";
import { OnboardingTutorial } from "@/components/tutorial";
import { HelpPanel } from "@/components/help";
import { YAMLEditor, YAMLBuilder } from "@/components/yaml";
import { QuestHints } from "@/components/quest";
import { CommandInput, CommandHistory } from "@/components/command";
import { SettingsPanel } from "@/components/settings";
import { getSettings } from "@/lib/settings";
import { DialogNode, NPC, TerminalRift as TerminalRiftType } from "@/shared/types/game";
import { ClusterState } from "@/shared/types/kubernetes";
import {
  namespaceForestWorld,
  kubeSageDialogTree,
  lostPodDialog,
  treantPodDialog,
  serviceGuardianDialog,
  getKubeSageDialogId,
} from "@/shared/data/world1Data";
import { getAvailableRifts } from "@/shared/data/terminalRiftChallenges";
import {
  evaluateQuestCompletion,
  evaluateCommandObjective,
} from "@/shared/lib/questCompletion";
import { SCENARIO_BY_QUEST, getScenarioToRestore } from "@/shared/lib/questScenarios";
import { formatError } from "@/lib/errorTranslator";

const COMPLETION_DIALOG_BY_QUEST: Record<string, string> = {
  quest1: "quest1-complete",
  quest2: "quest2-complete",
  quest3: "quest3-complete",
  "boss-battle": "boss-complete",
};

const TALK_OBJECTIVE_BY_NPC: Record<string, { questId: string; objectiveId: string }> = {
  "lost-pod": { questId: "quest1", objectiveId: "obj1-1" },
  "treant-pod": { questId: "quest2", objectiveId: "obj2-1" },
  "service-guardian": { questId: "quest3", objectiveId: "obj3-1" },
};

export default function NamespaceForest() {
  const {
    player,
    clusterState,
    setClusterState,
    activeQuest,
    setActiveQuest,
    currentDialog,
    setCurrentDialog,
    gainXP,
    updateQuestObjective,
    completeQuest,
    initializeWorlds,
  } = useGameStore();

  const [npcs] = useState(namespaceForestWorld.npcs);
  const [quests] = useState(namespaceForestWorld.quests);
  const [activeNPC, setActiveNPC] = useState<NPC | null>(null);
  const [showYAMLEditor, setShowYAMLEditor] = useState(false);
  const [showYAMLBuilder, setShowYAMLBuilder] = useState(false);
  const [commandOutput, setCommandOutput] = useState("");
  const [errorDetails, setErrorDetails] = useState<ReturnType<typeof formatError> | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [availableRifts, setAvailableRifts] = useState<TerminalRiftType[]>([]);
  const [activeRift, setActiveRift] = useState<TerminalRiftType | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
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

  // Ensure worlds are initialized (needed after persist rehydrate edge cases)
  useEffect(() => {
    initializeWorlds();
  }, [initializeWorlds]);

  // After persisted progress hydrates, restore the active quest's scenario so a
  // new tab, reload, or backend restart shows matching pods — not an empty cluster.
  useEffect(() => {
    let cancelled = false;

    const restoreClusterForSavedProgress = async () => {
      initializeWorlds();
      const quest = useGameStore.getState().activeQuest;
      // Only restore World 1 scenarios while in Namespace Forest
      const isWorld1Quest = quest?.id && !quest.id.startsWith("dh-");
      const scenarioId = isWorld1Quest ? getScenarioToRestore(quest?.id) : null;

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
        console.error("Failed to restore cluster for saved progress:", error);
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

  // Update available rifts when quests complete
  useEffect(() => {
    const rifts = getAvailableRifts(player.completedQuests);
    setAvailableRifts(rifts);
  }, [player.completedQuests]);

  // Check if tutorial should be shown and load settings
  useEffect(() => {
    if (typeof window === "undefined") return;

    const settings = getSettings();
    setEasyMode(settings.easyMode);

    const tutorialCompleted = localStorage.getItem("cluster-guardians-tutorial-completed");
    if (!tutorialCompleted && settings.showTutorials) {
      setShowTutorial(true);
    }
  }, [showSettings]);

  const handleDialogAction = useCallback(
    (action: { type: string; payload?: any }) => {
      switch (action.type) {
        case "start-quest": {
          const questId = action.payload?.questId as string | undefined;
          if (!questId) return;

          // Never restart a completed quest or reload an already-active quest
          if (player.completedQuests.includes(questId)) {
            return;
          }
          if (activeQuest?.id === questId) {
            return;
          }

          const quest = quests.find((q) => q.id === questId);
          if (!quest) return;

          // Fresh copy of objectives for the active tracker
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

  const showKubeSageDialog = useCallback(
    (nodeId: string) => {
      const sage = npcs.find((n) => n.id === "kube-sage");
      const dialog = kubeSageDialogTree[nodeId];
      if (!sage || !dialog) return;
      setActiveNPC(sage);
      setCurrentDialog(dialog);
      if (dialog.action) {
        handleDialogAction(dialog.action);
      }
    },
    [npcs, setCurrentDialog, handleDialogAction]
  );

  // Handle NPC interaction
  const handleNPCClick = (npc: NPC) => {
    setActiveNPC(npc);

    if (npc.id === "kube-sage") {
      const dialogId = getKubeSageDialogId(player.completedQuests, activeQuest?.id);
      const dialog = kubeSageDialogTree[dialogId] || npc.dialogTree;
      setCurrentDialog(dialog);
      return;
    }

    setCurrentDialog(npc.dialogTree);

    // Mark talk-to-npc objectives
    const talkObjective = TALK_OBJECTIVE_BY_NPC[npc.id];
    if (
      talkObjective &&
      activeQuest?.id === talkObjective.questId &&
      !player.completedQuests.includes(talkObjective.questId)
    ) {
      updateQuestObjective(talkObjective.questId, talkObjective.objectiveId, true);
    }
  };

  // Handle dialog choices
  const handleDialogChoice = useCallback(
    (nextNodeId: string) => {
      if (!activeNPC) return;

      let dialogTree: Record<string, DialogNode> = {};
      switch (activeNPC.id) {
        case "kube-sage":
          dialogTree = kubeSageDialogTree;
          break;
        case "lost-pod":
          dialogTree = lostPodDialog;
          break;
        case "treant-pod":
          dialogTree = treantPodDialog;
          break;
        case "service-guardian":
          dialogTree = serviceGuardianDialog;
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
        // Directly open the completion node — avoid the handleNPCClick + choice race
        // that previously reopened the Sage intro and restarted quest 1.
        setTimeout(() => showKubeSageDialog(completionDialogId), 300);
      }
    },
    [completeQuest, showKubeSageDialog, updateQuestObjective]
  );

  // Execute kubectl command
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

  // Apply YAML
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

      // Use the freshly loaded state — do not rely on a stale closure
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
      {/* Background pattern */}
      <div className="fixed inset-0 circuit-bg opacity-20 pointer-events-none" />
      <div className="fixed inset-0 hex-bg opacity-10 pointer-events-none" />

      {/* Vignette effect */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse at center, transparent 0%, rgba(0,0,0,0.3) 100%)',
        }}
      />

      <div className="max-w-7xl mx-auto space-y-4 relative z-10">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-terminal-green animate-pulse shadow-glow-green" />
              <h1 className="text-3xl font-bold text-terminal-green font-mono tracking-wide">
                SECTOR_01: NAMESPACE_FOREST
              </h1>
            </div>
            <p className="text-terminal-cyan/70 mt-1 font-mono text-sm ml-6">
              &gt; Master namespace isolation, pod lifecycle, and service discovery protocols
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SectorSwitcher currentWorldId={WORLDS.NAMESPACE_FOREST} />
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
            <Badge variant="info">
              LVL_{player.level}
            </Badge>
            <div className="text-sm text-terminal-cyan font-mono">
              XP: {player.xp}
            </div>
          </div>
        </div>

        {/* Main Game Area */}
        <div className="grid lg:grid-cols-3 gap-4">
          {/* Left Column: NPCs and Interactions */}
          <div className="lg:col-span-2 space-y-4">
            {/* NPCs */}
            <TerminalCard title="cluster_entities.sh">
              <div className="flex items-center space-x-2 mb-4">
                <CardTitle className="text-lg">CLUSTER ENTITIES</CardTitle>
                <HelpIcon content="Interact with cluster entities to receive missions and gather intel about system anomalies." />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {npcs.map((npc) => (
                  <NPCCard
                    key={npc.id}
                    npc={npc}
                    onInteract={() => handleNPCClick(npc)}
                    hasQuestIndicator={
                      npc.id === "kube-sage" &&
                      !activeQuest &&
                      !player.completedQuests.includes("boss-battle")
                    }
                  />
                ))}
              </div>
            </TerminalCard>

            {/* Command Interface */}
            <TerminalCard title="kubectl_interface.sh">
              <div className="flex items-center space-x-2 mb-4">
                <CardTitle className="text-lg">COMMAND INTERFACE</CardTitle>
                <HelpIcon content="Execute kubectl commands to interact with the cluster. Use quick actions or type custom commands." />
              </div>
              <div className="space-y-3">
                {/* Quick action buttons */}
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => executeCommand("kubectl get pods -n forest")}
                    disabled={isLoading}
                    title="kubectl get pods -n forest"
                  >
                    GET_PODS
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => executeCommand("kubectl get services -n forest")}
                    disabled={isLoading}
                    title="kubectl get services -n forest"
                  >
                    GET_SERVICES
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
                    title="Visual YAML builder - no coding required!"
                  >
                    {showYAMLBuilder ? "CLOSE_BUILDER" : "YAML_BUILDER"}
                  </Button>
                </div>

                {/* Enhanced Command Input */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-xs text-terminal-gray font-mono">
                      &gt; Enter kubectl command (autocomplete enabled):
                    </div>
                    <CommandHistory
                      history={commandHistory}
                      onSelectCommand={executeCommand}
                    />
                  </div>
                  <CommandInput
                    onExecute={executeCommand}
                    isLoading={isLoading}
                    placeholder="kubectl get pods -n forest"
                  />
                </div>

                {showYAMLBuilder && (
                  <YAMLBuilder
                    onGenerate={(yaml) => {
                      setShowYAMLBuilder(false);
                      setShowYAMLEditor(true);
                      setCommandOutput(`[INFO] YAML generated. Review and apply in editor.\n\n${yaml}`);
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

                {/* Command Output */}
                {commandOutput && (
                  <div className="space-y-2">
                    <div className="bg-terminal-black p-3 rounded border border-terminal-green/20 font-mono text-sm text-terminal-green/90 whitespace-pre-wrap max-h-48 overflow-y-auto terminal-scrollbar">
                      <span className="text-terminal-gray">&gt; </span>
                      {commandOutput}
                    </div>

                    {/* Friendly error display */}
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

                            {errorDetails.friendly.exampleYaml && (
                              <div>
                                <div className="text-xs font-semibold text-terminal-amber mb-1 font-mono">
                                  EXAMPLE_YAML:
                                </div>
                                <pre className="bg-terminal-black p-2 rounded font-mono text-xs text-terminal-white/70 border border-terminal-green/20 overflow-x-auto">
                                  {errorDetails.friendly.exampleYaml}
                                </pre>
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

            {/* Cluster State Viewer */}
            <div>
              <div className="mb-2 flex items-center space-x-2">
                <HelpIcon content="Click on any resource to run 'kubectl describe' and view detailed information." />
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

          {/* Right Column: Quest Tracker and Rifts */}
          <div className="space-y-4">
            <QuestTracker quest={activeQuest} />

            {/* Quest Hints */}
            {activeQuest && (
              <TerminalCard title="quest_hints.log">
                <CardTitle className="text-lg mb-3">MISSION INTEL</CardTitle>
                <div className="space-y-3">
                  {activeQuest.objectives.map((objective) => (
                    <div key={objective.id}>
                      <div className="text-sm font-mono text-terminal-white/80 mb-1">
                        {objective.isCompleted ? (
                          <span className="line-through text-terminal-gray">
                            <span className="text-terminal-green">[DONE]</span> {objective.description}
                          </span>
                        ) : (
                          <span>
                            <span className="text-terminal-amber">[PEND]</span> {objective.description}
                          </span>
                        )}
                      </div>
                      {!objective.isCompleted && (
                        <QuestHints
                          objective={objective}
                          onShowHint={() => {}}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </TerminalCard>
            )}

            {/* Terminal Rifts */}
            {availableRifts.some((r) => r.isUnlocked) && (
              <TerminalCard title="terminal_rifts.exe">
                <CardTitle className="text-lg mb-3">TERMINAL RIFTS</CardTitle>
                <div className="space-y-2">
                  {availableRifts.map((rift) => (
                    <button
                      key={rift.id}
                      onClick={() => rift.isUnlocked && setActiveRift(rift)}
                      disabled={!rift.isUnlocked}
                      className={`w-full text-left p-3 rounded border transition-all font-mono ${
                        rift.isUnlocked
                          ? "border-terminal-cyan/30 hover:border-terminal-cyan hover:bg-terminal-cyan/10 cursor-pointer"
                          : "border-terminal-border opacity-50 cursor-not-allowed"
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="font-semibold text-sm text-terminal-white">
                            {rift.name}
                          </div>
                          <div className="text-xs text-terminal-gray mt-1">
                            {rift.description}
                          </div>
                        </div>
                        {rift.isCompleted && (
                          <Badge variant="success" size="sm">
                            CLEAR
                          </Badge>
                        )}
                        {!rift.isUnlocked && (
                          <Badge variant="warning" size="sm">
                            LOCKED
                          </Badge>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </TerminalCard>
            )}
          </div>
        </div>

        {/* Dialog Overlay */}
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

        {/* Terminal Rift Overlay */}
        {activeRift && (
          <TerminalRift
            challenge={activeRift.challenge}
            onComplete={(score) => {
              gainXP(score);
              setAvailableRifts(
                availableRifts.map((r) =>
                  r.id === activeRift.id ? { ...r, isCompleted: true } : r
                )
              );
              setActiveRift(null);
            }}
            onExit={() => setActiveRift(null)}
          />
        )}

        {/* Onboarding Tutorial */}
        {showTutorial && (
          <OnboardingTutorial
            onComplete={() => setShowTutorial(false)}
            onSkip={() => setShowTutorial(false)}
          />
        )}

        {/* Help Panel */}
        <HelpPanel isOpen={showHelp} onClose={() => setShowHelp(false)} />

        {/* Settings Panel */}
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
