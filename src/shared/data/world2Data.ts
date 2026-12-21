import { World, Quest, NPC, DialogNode, Boss } from "../types/game";

/**
 * World 2 / Sector 02: Deployment Hills
 * Teaches: replicas, labels/selectors, rollout strategies, scaling
 */

export const deployCaptainDialogTree: Record<string, DialogNode> = {
  intro: {
    id: "intro",
    text: "Welcome to Deployment Hills, Guardian! I am the Deploy Captain. Here the ridges are formed by replica sets, and the winds follow label selectors.\n\nOur watchtowers are understaffed, scouts are mislabeled, and rollouts stall on the ridges.",
    speaker: "Deploy Captain",
    choices: [
      {
        text: "What happened to the hills?",
        nextNodeId: "what-happened",
      },
      {
        text: "How can I help?",
        nextNodeId: "how-to-help",
      },
    ],
  },
  "what-happened": {
    id: "what-happened",
    text: "The Replica Hydra awoke beneath the hills. Its many heads confuse replica counts, break selectors, and poison rollout strategies.\n\nUntil it is defeated, Deployments across the hills will not stabilize.",
    speaker: "Deploy Captain",
    nextNodeId: "corruption-details",
  },
  "corruption-details": {
    id: "corruption-details",
    text: "Master scaling, labels, and RollingUpdate strategies. Then face the Hydra and restore Deployment Hills.",
    speaker: "Deploy Captain",
    choices: [
      {
        text: "I'm ready to begin",
        nextNodeId: "dh-quest1-start",
      },
      {
        text: "Tell me about Deployments first",
        nextNodeId: "deployment-lesson",
      },
    ],
  },
  "how-to-help": {
    id: "how-to-help",
    text: "Scale lonely Deployments, repair broken selectors, and unblock stalled rollouts. Each lesson prepares you for the Replica Hydra.",
    speaker: "Deploy Captain",
    nextNodeId: "dh-quest1-start",
  },
  "deployment-lesson": {
    id: "deployment-lesson",
    text: "A Deployment manages identical Pods called replicas. Labels and selectors tell the controller which Pods it owns. Rollout strategies — RollingUpdate or Recreate — control how updates land without downtime... if configured wisely.",
    speaker: "Deploy Captain",
    nextNodeId: "dh-quest1-start",
  },
  "dh-quest1-start": {
    id: "dh-quest1-start",
    text: "The Watchtower Deployment has only 1 replica. The hills need 3 sentries on duty. Scale it to 3 replicas using kubectl scale or by applying YAML.",
    speaker: "Deploy Captain",
    action: {
      type: "start-quest",
      payload: { questId: "dh-quest1" },
    },
  },
  "dh-quest1-complete": {
    id: "dh-quest1-complete",
    text: "Three sentries stand watch! You understand replica scaling. But selectors still wander the ridges...",
    speaker: "Deploy Captain",
    nextNodeId: "dh-quest2-intro",
  },
  "dh-quest2-intro": {
    id: "dh-quest2-intro",
    text: "The Hill Scouts Deployment cannot create Pods — its selector does not match the Pod template labels. Align the labels so the controller can manage its replicas.",
    speaker: "Deploy Captain",
    action: {
      type: "start-quest",
      payload: { questId: "dh-quest2" },
    },
  },
  "dh-quest2-complete": {
    id: "dh-quest2-complete",
    text: "Selectors and template labels agree — the scouts are mustering. One more lesson before the Hydra.",
    speaker: "Deploy Captain",
    nextNodeId: "dh-quest3-intro",
  },
  "dh-quest3-intro": {
    id: "dh-quest3-intro",
    text: "The Signal Beacon's RollingUpdate is stalled. Its container image is corrupted, so new replicas never become Ready. Fix the image and keep a RollingUpdate strategy so the beacon shines again.",
    speaker: "Deploy Captain",
    action: {
      type: "start-quest",
      payload: { questId: "dh-quest3" },
    },
  },
  "dh-quest3-complete": {
    id: "dh-quest3-complete",
    text: "The beacon rolls forward cleanly. You have mastered replicas, selectors, and rollout strategy.\n\nThe Replica Hydra awaits in the high pass!",
    speaker: "Deploy Captain",
    nextNodeId: "dh-boss-intro",
  },
  "dh-boss-intro": {
    id: "dh-boss-intro",
    text: "The Replica Hydra has four heads of chaos: wrong replica count, mismatched labels, Recreate strategy instead of RollingUpdate, and a corrupted image.\n\nFix all four in its Deployment YAML to defeat it.",
    speaker: "Deploy Captain",
    action: {
      type: "start-quest",
      payload: { questId: "dh-boss" },
    },
  },
  "dh-boss-complete": {
    id: "dh-boss-complete",
    text: "The Hydra's heads fall silent. Replica counts hold, selectors match, and RollingUpdates flow across Deployment Hills.\n\nSector 02 complete. You are a true Deploy Captain's peer!",
    speaker: "Deploy Captain",
  },
  "greet-dh-quest2": {
    id: "greet-dh-quest2",
    text: "The Watchtower stands with three sentries. Next we mend the Hill Scouts' broken selector.",
    speaker: "Deploy Captain",
    choices: [
      {
        text: "Continue to the selector challenge",
        nextNodeId: "dh-quest2-intro",
      },
    ],
  },
  "greet-dh-quest3": {
    id: "greet-dh-quest3",
    text: "Scouts are labeled correctly. The Signal Beacon's stalled rollout remains.",
    speaker: "Deploy Captain",
    choices: [
      {
        text: "Continue to the rollout challenge",
        nextNodeId: "dh-quest3-intro",
      },
    ],
  },
  "greet-dh-boss": {
    id: "greet-dh-boss",
    text: "All three ridge trials are complete. The Replica Hydra awaits when you are ready.",
    speaker: "Deploy Captain",
    choices: [
      {
        text: "Face the Replica Hydra",
        nextNodeId: "dh-boss-intro",
      },
    ],
  },
  "greet-complete": {
    id: "greet-complete",
    text: "Deployment Hills are stable thanks to you. Return to Namespace Forest anytime, or rest before future sectors.",
    speaker: "Deploy Captain",
  },
  "active-quest-reminder": {
    id: "active-quest-reminder",
    text: "You already have an active mission on the ridges. Check the mission tracker, inspect Deployments with kubectl, and apply your fix when ready.",
    speaker: "Deploy Captain",
  },
};

/**
 * Pick the right Deploy Captain greeting based on completed Sector 02 quests.
 */
export function getDeployCaptainDialogId(
  completedQuests: string[],
  activeQuestId?: string
): string {
  if (activeQuestId) {
    return "active-quest-reminder";
  }
  if (completedQuests.includes("dh-boss")) {
    return "greet-complete";
  }
  if (completedQuests.includes("dh-quest3")) {
    return "greet-dh-boss";
  }
  if (completedQuests.includes("dh-quest2")) {
    return "greet-dh-quest3";
  }
  if (completedQuests.includes("dh-quest1")) {
    return "greet-dh-quest2";
  }
  return "intro";
}

export const watchtowerDialog: Record<string, DialogNode> = {
  initial: {
    id: "initial",
    text: "*lonely beacon flicker* I am the Watchtower... but only one sentry stands here. The hills need three!",
    speaker: "Watchtower",
    choices: [
      {
        text: "How many replicas do you have?",
        nextNodeId: "replica-hint",
      },
      {
        text: "How do I scale you?",
        nextNodeId: "scale-hint",
      },
    ],
  },
  "replica-hint": {
    id: "replica-hint",
    text: "My Deployment spec says replicas: 1. Describe me with kubectl and you will see Ready 1/1.",
    speaker: "Watchtower",
    nextNodeId: "help-request",
  },
  "scale-hint": {
    id: "scale-hint",
    text: "Use `kubectl scale deployment watchtower --replicas=3 -n hills` or apply YAML with replicas: 3.",
    speaker: "Watchtower",
    nextNodeId: "help-request",
  },
  "help-request": {
    id: "help-request",
    text: "Please scale me to 3 replicas so the ridges are guarded!",
    speaker: "Watchtower",
  },
  fixed: {
    id: "fixed",
    text: "*three beacons blaze* Three sentries! The Watchtower stands strong. Thank you, Guardian!",
    speaker: "Watchtower",
  },
};

export const hillScoutsDialog: Record<string, DialogNode> = {
  initial: {
    id: "initial",
    text: "We are the Hill Scouts Deployment... but our controller cannot find us. Selector and template labels disagree!",
    speaker: "Hill Scouts",
    choices: [
      {
        text: "What labels are wrong?",
        nextNodeId: "label-hint",
      },
      {
        text: "How do I inspect this?",
        nextNodeId: "describe-hint",
      },
    ],
  },
  "label-hint": {
    id: "label-hint",
    text: "The selector looks for app: scout, but the Pod template has app: hillside. They must match.",
    speaker: "Hill Scouts",
    nextNodeId: "solution",
  },
  "describe-hint": {
    id: "describe-hint",
    text: "Run kubectl describe deployment hill-scouts -n hills and compare Selector with Pod Template Labels.",
    speaker: "Hill Scouts",
    nextNodeId: "solution",
  },
  solution: {
    id: "solution",
    text: "Make selector.matchLabels and template.metadata.labels agree (both app: scout works), then apply the YAML.",
    speaker: "Hill Scouts",
  },
  fixed: {
    id: "fixed",
    text: "*scouts assemble* Labels aligned! Replicas rise on the ridge. Well done!",
    speaker: "Hill Scouts",
  },
};

export const signalBeaconDialog: Record<string, DialogNode> = {
  initial: {
    id: "initial",
    text: "*static* RollingUpdate... stalled... ImagePullBackOff... the Signal Beacon cannot finish its rollout.",
    speaker: "Signal Beacon",
    choices: [
      {
        text: "What image are you using?",
        nextNodeId: "image-hint",
      },
      {
        text: "What strategy should I keep?",
        nextNodeId: "strategy-hint",
      },
    ],
  },
  "image-hint": {
    id: "image-hint",
    text: "My template uses invalid-beacon:corrupted. Replace it with a valid image like nginx:latest.",
    speaker: "Signal Beacon",
    nextNodeId: "solution",
  },
  "strategy-hint": {
    id: "strategy-hint",
    text: "Keep strategy.type: RollingUpdate so updates roll forward without tearing down every Pod at once.",
    speaker: "Signal Beacon",
    nextNodeId: "solution",
  },
  solution: {
    id: "solution",
    text: "Fix the image, keep RollingUpdate, apply the Deployment, and verify Ready replicas match desired.",
    speaker: "Signal Beacon",
  },
  fixed: {
    id: "fixed",
    text: "*beacon flares cleanly* Rollout complete! The signal reaches every ridge!",
    speaker: "Signal Beacon",
  },
};

export const world2Quests: Quest[] = [
  {
    id: "dh-quest1",
    title: "The Lonely Watchtower",
    description:
      "The Watchtower Deployment has only 1 replica. Scale it to 3 so the hills are guarded.",
    worldId: "deployment-hills",
    objectives: [
      {
        id: "dh-obj1-1",
        description: "Talk to the Watchtower",
        type: "talk-to-npc",
        target: "watchtower",
        isCompleted: false,
      },
      {
        id: "dh-obj1-2",
        description: "Inspect the Watchtower Deployment",
        type: "scale-deployment",
        target: "watchtower",
        isCompleted: false,
      },
      {
        id: "dh-obj1-3",
        description: "Scale the Watchtower to 3 replicas",
        type: "scale-deployment",
        target: "watchtower",
        isCompleted: false,
      },
      {
        id: "dh-obj1-4",
        description: "Verify 3 Ready replicas",
        type: "scale-deployment",
        target: "watchtower",
        isCompleted: false,
      },
    ],
    rewards: {
      xp: 120,
      title: "Replica Ranger",
    },
    isCompleted: false,
    isActive: false,
  },
  {
    id: "dh-quest2",
    title: "The Broken Selector",
    description:
      "The Hill Scouts Deployment selector does not match its Pod template labels. Align them.",
    worldId: "deployment-hills",
    objectives: [
      {
        id: "dh-obj2-1",
        description: "Talk to the Hill Scouts",
        type: "talk-to-npc",
        target: "hill-scouts",
        isCompleted: false,
      },
      {
        id: "dh-obj2-2",
        description: "Describe the Hill Scouts Deployment",
        type: "fix-pod",
        target: "hill-scouts",
        isCompleted: false,
      },
      {
        id: "dh-obj2-3",
        description: "Fix selector and template labels to match",
        type: "fix-pod",
        target: "hill-scouts",
        isCompleted: false,
      },
      {
        id: "dh-obj2-4",
        description: "Apply the fix and verify Ready replicas",
        type: "fix-pod",
        target: "hill-scouts",
        isCompleted: false,
      },
    ],
    rewards: {
      xp: 150,
      title: "Selector Scout",
    },
    isCompleted: false,
    isActive: false,
  },
  {
    id: "dh-quest3",
    title: "The Stalled Rollout",
    description:
      "The Signal Beacon RollingUpdate is stuck on a bad image. Fix the image and keep RollingUpdate.",
    worldId: "deployment-hills",
    objectives: [
      {
        id: "dh-obj3-1",
        description: "Talk to the Signal Beacon",
        type: "talk-to-npc",
        target: "signal-beacon",
        isCompleted: false,
      },
      {
        id: "dh-obj3-2",
        description: "Inspect the stalled Deployment",
        type: "fix-pod",
        target: "signal-beacon",
        isCompleted: false,
      },
      {
        id: "dh-obj3-3",
        description: "Fix the image and keep RollingUpdate strategy",
        type: "fix-pod",
        target: "signal-beacon",
        isCompleted: false,
      },
      {
        id: "dh-obj3-4",
        description: "Verify the rollout is Available",
        type: "fix-pod",
        target: "signal-beacon",
        isCompleted: false,
      },
    ],
    rewards: {
      xp: 150,
      title: "Rollout Rider",
    },
    isCompleted: false,
    isActive: false,
  },
  {
    id: "dh-boss",
    title: "Replica Hydra",
    description:
      "Defeat the Replica Hydra: set replicas to 4, fix labels, use RollingUpdate, and repair the image.",
    worldId: "deployment-hills",
    prerequisites: ["dh-quest1", "dh-quest2", "dh-quest3"],
    objectives: [
      {
        id: "dh-obj-boss-investigate",
        description: "Inspect the Replica Hydra Deployment",
        type: "fix-pod",
        target: "replica-hydra",
        isCompleted: false,
      },
      {
        id: "dh-obj-boss-1",
        description: "Set replicas to 4",
        type: "scale-deployment",
        target: "replica-hydra",
        isCompleted: false,
      },
      {
        id: "dh-obj-boss-2",
        description: "Align selector and template labels",
        type: "fix-pod",
        target: "replica-hydra",
        isCompleted: false,
      },
      {
        id: "dh-obj-boss-3",
        description: "Use RollingUpdate strategy with a valid image",
        type: "fix-pod",
        target: "replica-hydra",
        isCompleted: false,
      },
    ],
    rewards: {
      xp: 350,
      title: "Hydra Handler",
    },
    isCompleted: false,
    isActive: false,
  },
];

export const world2NPCs: NPC[] = [
  {
    id: "deploy-captain",
    name: "Deploy Captain",
    type: "controller",
    description: "Commander of Deployment Hills who teaches replicas and rollouts",
    dialogTree: deployCaptainDialogTree.intro,
    k8sRepresents: "Deployment Controller",
  },
  {
    id: "watchtower",
    name: "Watchtower",
    type: "deployment",
    description: "A lonely Deployment that needs more replicas",
    dialogTree: watchtowerDialog.initial,
    k8sRepresents: "Deployment with under-scaled replicas",
  },
  {
    id: "hill-scouts",
    name: "Hill Scouts",
    type: "deployment",
    description: "A Deployment blocked by selector/template label mismatch",
    dialogTree: hillScoutsDialog.initial,
    k8sRepresents: "Deployment with selector mismatch",
  },
  {
    id: "signal-beacon",
    name: "Signal Beacon",
    type: "deployment",
    description: "A Deployment stuck mid-RollingUpdate on a bad image",
    dialogTree: signalBeaconDialog.initial,
    k8sRepresents: "Deployment with stalled RollingUpdate",
  },
];

export const replicaHydra: Boss = {
  id: "replica-hydra",
  name: "Replica Hydra",
  description:
    "A multi-headed beast that corrupts replica counts, labels, strategies, and images across Deployment Hills",
  represents: "Broken Deployment — replicas, selectors, strategy, and image",
  health: 100,
  maxHealth: 100,
  currentPhase: 0,
  isDefeated: false,
  phases: [
    {
      id: "phase1",
      name: "Wrong Count",
      description: "The Hydra shows only one head when four are needed",
      puzzle: {
        type: "fix-yaml",
        challenge: "Set replicas to 4",
        hint: "spec.replicas should be 4",
        solution: { replicas: 4 },
      },
    },
    {
      id: "phase2",
      name: "Twisted Labels",
      description: "Selector and template labels diverge",
      puzzle: {
        type: "match-labels",
        challenge: "Make selector and template labels match",
        hint: "Use the same app label on both",
        solution: { app: "hydra" },
      },
    },
    {
      id: "phase3",
      name: "Poisoned Strategy",
      description: "Recreate strategy and a corrupted image stall the hills",
      puzzle: {
        type: "multi-step",
        challenge: "Switch to RollingUpdate and fix the image",
        hint: "strategy.type: RollingUpdate and a valid nginx image",
        solution: {
          strategy: { type: "RollingUpdate" },
          image: "nginx:latest",
        },
      },
    },
  ],
};

export const deploymentHillsWorld: World = {
  id: "deployment-hills",
  name: "Deployment Hills",
  description:
    "Rolling ridges of replica sets where Deployments scale, select, and roll out across the hills.",
  theme: "Windy highland ridges etched with replica tracks and purple Deployment beacons",
  npcs: world2NPCs,
  quests: world2Quests,
  boss: replicaHydra,
  isUnlocked: false,
  requiredLevel: 1,
};

/** Quest IDs that belong to Sector 02 */
export const WORLD2_QUEST_IDS = ["dh-quest1", "dh-quest2", "dh-quest3", "dh-boss"] as const;
