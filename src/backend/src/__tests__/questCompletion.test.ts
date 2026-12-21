import {
  evaluateQuestCompletion,
  evaluateCommandObjective,
} from "../../../shared/lib/questCompletion";
import { Quest } from "../../../shared/types/game";
import { ClusterState } from "../../../shared/types/kubernetes";
import { world1Quests } from "../../../shared/data/world1Data";
import { world2Quests } from "../../../shared/data/world2Data";

function emptyState(): ClusterState {
  return {
    namespaces: [],
    pods: [],
    deployments: [],
    services: [],
    configMaps: [],
    secrets: [],
    pvcs: [],
  };
}

function questById(id: string): Quest {
  const quest =
    world1Quests.find((q) => q.id === id) || world2Quests.find((q) => q.id === id);
  if (!quest) throw new Error(`Missing quest ${id}`);
  return JSON.parse(JSON.stringify(quest));
}

describe("evaluateQuestCompletion", () => {
  it("completes quest1 when lost-pod is Running in forest", () => {
    const state = emptyState();
    state.pods = [
      {
        apiVersion: "v1",
        kind: "Pod",
        metadata: { name: "lost-pod", namespace: "forest" },
        spec: { containers: [{ name: "nginx", image: "nginx:latest" }] },
        status: { phase: "Running" },
      },
    ];

    const result = evaluateQuestCompletion(questById("quest1"), state);
    expect(result.isComplete).toBe(true);
    expect(result.completedObjectiveIds).toEqual(
      expect.arrayContaining(["obj1-3", "obj1-4"])
    );
  });

  it("does not complete quest1 when only the stale Pending pod exists", () => {
    const state = emptyState();
    state.pods = [
      {
        apiVersion: "v1",
        kind: "Pod",
        metadata: { name: "lost-pod", namespace: "wrong-namespace" },
        spec: { containers: [{ name: "nginx", image: "nginx:latest" }] },
        status: { phase: "Pending" },
      },
    ];

    const result = evaluateQuestCompletion(questById("quest1"), state);
    expect(result.isComplete).toBe(false);
  });

  it("completes quest1 even if a stale Pending pod would sort first", () => {
    const state = emptyState();
    state.pods = [
      {
        apiVersion: "v1",
        kind: "Pod",
        metadata: { name: "lost-pod", namespace: "wrong-namespace" },
        spec: { containers: [{ name: "nginx", image: "nginx:latest" }] },
        status: { phase: "Pending" },
      },
      {
        apiVersion: "v1",
        kind: "Pod",
        metadata: { name: "lost-pod", namespace: "forest" },
        spec: { containers: [{ name: "nginx", image: "nginx:latest" }] },
        status: { phase: "Running" },
      },
    ];

    const result = evaluateQuestCompletion(questById("quest1"), state);
    expect(result.isComplete).toBe(true);
  });

  it("completes quest2 when treant-pod is Running", () => {
    const state = emptyState();
    state.pods = [
      {
        apiVersion: "v1",
        kind: "Pod",
        metadata: { name: "treant-pod", namespace: "forest" },
        spec: {
          containers: [
            { name: "app", image: "busybox:latest", command: ["sleep", "3600"] },
          ],
        },
        status: { phase: "Running" },
      },
    ];

    expect(evaluateQuestCompletion(questById("quest2"), state).isComplete).toBe(true);
  });

  it("completes quest3 when labels match", () => {
    const state = emptyState();
    state.pods = [
      {
        apiVersion: "v1",
        kind: "Pod",
        metadata: { name: "web-pod", namespace: "forest", labels: { app: "web" } },
        spec: { containers: [{ name: "nginx", image: "nginx:latest" }] },
        status: { phase: "Running" },
      },
    ];
    state.services = [
      {
        apiVersion: "v1",
        kind: "Service",
        metadata: { name: "web-service", namespace: "forest" },
        spec: {
          type: "ClusterIP",
          selector: { app: "web" },
          ports: [{ port: 80, targetPort: 80 }],
        },
      },
    ];

    expect(evaluateQuestCompletion(questById("quest3"), state).isComplete).toBe(true);
  });

  it("completes boss-battle when image, init command, and limits are fixed", () => {
    const state = emptyState();
    state.pods = [
      {
        apiVersion: "v1",
        kind: "Pod",
        metadata: { name: "crashloop-treant", namespace: "forest" },
        spec: {
          initContainers: [
            {
              name: "root-init",
              image: "busybox:latest",
              command: ["sh", "-c", "echo ok"],
            },
          ],
          containers: [
            {
              name: "treant",
              image: "nginx:latest",
              resources: { limits: { memory: "128Mi", cpu: "100m" } },
            },
          ],
        },
        status: { phase: "Running" },
      },
    ];

    const result = evaluateQuestCompletion(questById("boss-battle"), state);
    expect(result.isComplete).toBe(true);
  });

  it("does not complete boss when resource limits are missing", () => {
    const state = emptyState();
    state.pods = [
      {
        apiVersion: "v1",
        kind: "Pod",
        metadata: { name: "crashloop-treant", namespace: "forest" },
        spec: {
          initContainers: [
            {
              name: "root-init",
              image: "busybox:latest",
              command: ["sh", "-c", "echo ok"],
            },
          ],
          containers: [{ name: "treant", image: "nginx:latest" }],
        },
        status: { phase: "Running" },
      },
    ];

    expect(evaluateQuestCompletion(questById("boss-battle"), state).isComplete).toBe(
      false
    );
  });
});

describe("evaluateCommandObjective", () => {
  it("ignores failed commands", () => {
    expect(
      evaluateCommandObjective("quest1", "kubectl get pods -n forest", 1)
    ).toBeNull();
  });

  it("marks quest1 examine objective on successful get pods", () => {
    expect(
      evaluateCommandObjective("quest1", "kubectl get pods -n forest", 0)
    ).toBe("obj1-2");
  });

  it("marks quest2 logs objective", () => {
    expect(
      evaluateCommandObjective("quest2", "kubectl logs treant-pod -n forest", 0)
    ).toBe("obj2-2");
  });

  it("marks quest3 describe objectives", () => {
    expect(
      evaluateCommandObjective(
        "quest3",
        "kubectl describe service web-service -n forest",
        0
      )
    ).toBe("obj3-2");
    expect(
      evaluateCommandObjective("quest3", "kubectl describe pod web-pod -n forest", 0)
    ).toBe("obj3-3");
  });

  it("marks Sector 02 inspect objectives on deployment commands", () => {
    expect(
      evaluateCommandObjective(
        "dh-quest1",
        "kubectl describe deployment watchtower -n hills",
        0
      )
    ).toBe("dh-obj1-2");
    expect(
      evaluateCommandObjective(
        "dh-quest2",
        "kubectl describe deployment hill-scouts -n hills",
        0
      )
    ).toBe("dh-obj2-2");
  });
});

describe("evaluateQuestCompletion Sector 02", () => {
  it("completes dh-quest1 when watchtower has 3 ready replicas", () => {
    const state = emptyState();
    state.deployments = [
      {
        apiVersion: "apps/v1",
        kind: "Deployment",
        metadata: { name: "watchtower", namespace: "hills" },
        spec: {
          replicas: 3,
          selector: { matchLabels: { app: "watchtower" } },
          template: {
            metadata: { labels: { app: "watchtower" } },
            spec: { containers: [{ name: "sentry", image: "nginx:latest" }] },
          },
        },
        status: { readyReplicas: 3, availableReplicas: 3, replicas: 3 },
      },
    ];

    const result = evaluateQuestCompletion(questById("dh-quest1"), state);
    expect(result.isComplete).toBe(true);
    expect(result.completedObjectiveIds).toEqual(
      expect.arrayContaining(["dh-obj1-3", "dh-obj1-4"])
    );
  });

  it("completes dh-quest2 when selector matches template and ready", () => {
    const state = emptyState();
    state.deployments = [
      {
        apiVersion: "apps/v1",
        kind: "Deployment",
        metadata: { name: "hill-scouts", namespace: "hills" },
        spec: {
          replicas: 2,
          selector: { matchLabels: { app: "scout" } },
          template: {
            metadata: { labels: { app: "scout" } },
            spec: {
              containers: [
                {
                  name: "scout",
                  image: "busybox:latest",
                  command: ["sh", "-c", "sleep 3600"],
                },
              ],
            },
          },
        },
        status: { readyReplicas: 2 },
      },
    ];

    expect(evaluateQuestCompletion(questById("dh-quest2"), state).isComplete).toBe(
      true
    );
  });

  it("completes dh-quest3 when image fixed and RollingUpdate ready", () => {
    const state = emptyState();
    state.deployments = [
      {
        apiVersion: "apps/v1",
        kind: "Deployment",
        metadata: { name: "signal-beacon", namespace: "hills" },
        spec: {
          replicas: 2,
          selector: { matchLabels: { app: "beacon" } },
          strategy: { type: "RollingUpdate" },
          template: {
            metadata: { labels: { app: "beacon" } },
            spec: { containers: [{ name: "beacon", image: "nginx:latest" }] },
          },
        },
        status: { readyReplicas: 2 },
      },
    ];

    expect(evaluateQuestCompletion(questById("dh-quest3"), state).isComplete).toBe(
      true
    );
  });

  it("completes dh-boss when all hydra conditions are met", () => {
    const state = emptyState();
    state.deployments = [
      {
        apiVersion: "apps/v1",
        kind: "Deployment",
        metadata: { name: "replica-hydra", namespace: "hills" },
        spec: {
          replicas: 4,
          selector: { matchLabels: { app: "hydra" } },
          strategy: { type: "RollingUpdate" },
          template: {
            metadata: { labels: { app: "hydra" } },
            spec: { containers: [{ name: "hydra", image: "nginx:latest" }] },
          },
        },
        status: { readyReplicas: 4 },
      },
    ];

    const result = evaluateQuestCompletion(questById("dh-boss"), state);
    expect(result.isComplete).toBe(true);
    expect(result.completedObjectiveIds).toEqual(
      expect.arrayContaining([
        "dh-obj-boss-1",
        "dh-obj-boss-2",
        "dh-obj-boss-3",
      ])
    );
  });

  it("does not complete dh-boss with Recreate strategy", () => {
    const state = emptyState();
    state.deployments = [
      {
        apiVersion: "apps/v1",
        kind: "Deployment",
        metadata: { name: "replica-hydra", namespace: "hills" },
        spec: {
          replicas: 4,
          selector: { matchLabels: { app: "hydra" } },
          strategy: { type: "Recreate" },
          template: {
            metadata: { labels: { app: "hydra" } },
            spec: { containers: [{ name: "hydra", image: "nginx:latest" }] },
          },
        },
        status: { readyReplicas: 4 },
      },
    ];

    expect(evaluateQuestCompletion(questById("dh-boss"), state).isComplete).toBe(
      false
    );
  });
});
