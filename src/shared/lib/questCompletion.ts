import { ClusterState } from "../types/kubernetes";
import { Quest } from "../types/game";

export interface QuestCompletionResult {
  isComplete: boolean;
  completedObjectiveIds: string[];
}

/**
 * Evaluate whether the active quest's success conditions are met by cluster state.
 * Pure function so backend and frontend tests can share the same rules.
 */
export function evaluateQuestCompletion(
  quest: Quest,
  clusterState: ClusterState
): QuestCompletionResult {
  const completedObjectiveIds: string[] = [];

  if (quest.id === "quest1") {
    const pod = clusterState.pods.find(
      (p) =>
        p.metadata.name === "lost-pod" &&
        p.metadata.namespace === "forest" &&
        p.status?.phase === "Running"
    );
    if (pod) {
      completedObjectiveIds.push("obj1-3", "obj1-4");
      return { isComplete: true, completedObjectiveIds };
    }
  }

  if (quest.id === "quest2") {
    const pod = clusterState.pods.find(
      (p) => p.metadata.name === "treant-pod" && p.status?.phase === "Running"
    );
    if (pod) {
      completedObjectiveIds.push("obj2-3", "obj2-4");
      return { isComplete: true, completedObjectiveIds };
    }
  }

  if (quest.id === "quest3") {
    const service = clusterState.services.find((s) => s.metadata.name === "web-service");
    const pod = clusterState.pods.find((p) => p.metadata.name === "web-pod");

    if (service && pod) {
      const podLabels = pod.metadata.labels || {};
      const serviceSelector = service.spec.selector || {};
      const labelsMatch = Object.keys(serviceSelector).every(
        (key) => podLabels[key] === serviceSelector[key]
      );

      if (labelsMatch && pod.status?.phase === "Running") {
        completedObjectiveIds.push("obj3-4");
        return { isComplete: true, completedObjectiveIds };
      }
    }
  }

  if (quest.id === "boss-battle") {
    const pod = clusterState.pods.find(
      (p) =>
        p.metadata.name === "crashloop-treant" && p.metadata.namespace === "forest"
    );

    if (pod && pod.status?.phase === "Running") {
      const main = pod.spec.containers[0];
      const init = pod.spec.initContainers?.[0];
      const imageOk =
        !!main?.image &&
        !main.image.includes("invalid") &&
        !main.image.includes("notfound");
      const initOk =
        !!init &&
        Array.isArray(init.command) &&
        !init.command.includes("invalid-command");
      const limitsOk = !!(
        main?.resources?.limits?.memory && main?.resources?.limits?.cpu
      );

      if (imageOk && initOk && limitsOk) {
        completedObjectiveIds.push("obj-boss-1", "obj-boss-2", "obj-boss-3");
        return { isComplete: true, completedObjectiveIds };
      }

      if (imageOk) completedObjectiveIds.push("obj-boss-1");
      if (initOk) completedObjectiveIds.push("obj-boss-2");
      if (limitsOk) completedObjectiveIds.push("obj-boss-3");
    }
  }

  // --- Sector 02: Deployment Hills ---

  if (quest.id === "dh-quest1") {
    const deploy = clusterState.deployments.find(
      (d) => d.metadata.name === "watchtower" && d.metadata.namespace === "hills"
    );
    if (
      deploy &&
      deploy.spec.replicas === 3 &&
      (deploy.status?.readyReplicas || 0) >= 3
    ) {
      completedObjectiveIds.push("dh-obj1-3", "dh-obj1-4");
      return { isComplete: true, completedObjectiveIds };
    }
  }

  if (quest.id === "dh-quest2") {
    const deploy = clusterState.deployments.find(
      (d) => d.metadata.name === "hill-scouts" && d.metadata.namespace === "hills"
    );
    if (deploy) {
      const selector = deploy.spec.selector?.matchLabels || {};
      const templateLabels = deploy.spec.template?.metadata?.labels || {};
      const labelsOk = Object.keys(selector).every(
        (key) => templateLabels[key] === selector[key]
      );
      const readyOk =
        deploy.spec.replicas >= 2 && (deploy.status?.readyReplicas || 0) >= 2;

      if (labelsOk && readyOk) {
        completedObjectiveIds.push("dh-obj2-3", "dh-obj2-4");
        return { isComplete: true, completedObjectiveIds };
      }
    }
  }

  if (quest.id === "dh-quest3") {
    const deploy = clusterState.deployments.find(
      (d) => d.metadata.name === "signal-beacon" && d.metadata.namespace === "hills"
    );
    if (deploy) {
      const image = deploy.spec.template?.spec?.containers?.[0]?.image || "";
      const imageOk = !!image && !image.includes("invalid") && !image.includes("notfound");
      const strategyOk =
        !deploy.spec.strategy?.type || deploy.spec.strategy.type === "RollingUpdate";
      const readyOk =
        deploy.spec.replicas >= 2 && (deploy.status?.readyReplicas || 0) >= 2;

      if (imageOk && strategyOk && readyOk) {
        completedObjectiveIds.push("dh-obj3-3", "dh-obj3-4");
        return { isComplete: true, completedObjectiveIds };
      }
    }
  }

  if (quest.id === "dh-boss") {
    const deploy = clusterState.deployments.find(
      (d) => d.metadata.name === "replica-hydra" && d.metadata.namespace === "hills"
    );

    if (deploy) {
      const replicasOk = deploy.spec.replicas === 4;
      const selector = deploy.spec.selector?.matchLabels || {};
      const templateLabels = deploy.spec.template?.metadata?.labels || {};
      const labelsOk =
        Object.keys(selector).length > 0 &&
        Object.keys(selector).every((key) => templateLabels[key] === selector[key]);
      const image = deploy.spec.template?.spec?.containers?.[0]?.image || "";
      const imageOk = !!image && !image.includes("invalid") && !image.includes("notfound");
      const strategyOk = deploy.spec.strategy?.type === "RollingUpdate";
      const readyOk = (deploy.status?.readyReplicas || 0) >= 4;

      if (replicasOk) completedObjectiveIds.push("dh-obj-boss-1");
      if (labelsOk) completedObjectiveIds.push("dh-obj-boss-2");
      if (strategyOk && imageOk) completedObjectiveIds.push("dh-obj-boss-3");

      if (replicasOk && labelsOk && strategyOk && imageOk && readyOk) {
        return { isComplete: true, completedObjectiveIds };
      }
    }
  }

  return { isComplete: false, completedObjectiveIds };
}

/**
 * Mark command-based objectives only when the command succeeded.
 */
export function evaluateCommandObjective(
  questId: string,
  command: string,
  exitCode: number
): string | null {
  if (exitCode !== 0) return null;

  const normalized = command.toLowerCase();

  if (questId === "quest1") {
    if (normalized.includes("get") && normalized.includes("pod")) {
      return "obj1-2";
    }
  }

  if (questId === "quest2") {
    if (normalized.includes("logs")) {
      return "obj2-2";
    }
  }

  if (questId === "quest3") {
    if (normalized.includes("describe") && normalized.includes("service")) {
      return "obj3-2";
    }
    if (normalized.includes("describe") && normalized.includes("pod")) {
      return "obj3-3";
    }
  }

  if (questId === "boss-battle") {
    if (
      (normalized.includes("describe") && normalized.includes("pod")) ||
      (normalized.includes("get") && normalized.includes("pod")) ||
      normalized.includes("logs")
    ) {
      return "obj-boss-investigate";
    }
  }

  if (questId === "dh-quest1") {
    if (
      (normalized.includes("describe") && normalized.includes("deploy")) ||
      (normalized.includes("get") && normalized.includes("deploy"))
    ) {
      return "dh-obj1-2";
    }
  }

  if (questId === "dh-quest2") {
    if (normalized.includes("describe") && normalized.includes("deploy")) {
      return "dh-obj2-2";
    }
  }

  if (questId === "dh-quest3") {
    if (
      (normalized.includes("describe") && normalized.includes("deploy")) ||
      (normalized.includes("get") && normalized.includes("deploy"))
    ) {
      return "dh-obj3-2";
    }
  }

  if (questId === "dh-boss") {
    if (
      (normalized.includes("describe") && normalized.includes("deploy")) ||
      (normalized.includes("get") && normalized.includes("deploy"))
    ) {
      return "dh-obj-boss-investigate";
    }
  }

  return null;
}
