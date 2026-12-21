import * as yaml from "js-yaml";
import { v4 as uuidv4 } from "uuid";
import {
  ClusterState,
  Pod,
  Deployment,
  Service,
  Namespace,
  KubernetesResource,
} from "../../../shared/types/kubernetes";

/**
 * ClusterSimulator - Simulates a Kubernetes cluster for the game
 */
export class ClusterSimulator {
  private state: ClusterState;
  private scenarios: Map<string, () => void>;

  constructor() {
    this.state = this.createInitialState();
    this.scenarios = new Map();
    this.registerScenarios();
  }

  private createInitialState(): ClusterState {
    return {
      namespaces: [
        {
          apiVersion: "v1",
          kind: "Namespace",
          metadata: {
            name: "default",
          },
          status: {
            phase: "Active",
          },
        },
        {
          apiVersion: "v1",
          kind: "Namespace",
          metadata: {
            name: "forest",
          },
          status: {
            phase: "Active",
          },
        },
        {
          apiVersion: "v1",
          kind: "Namespace",
          metadata: {
            name: "hills",
          },
          status: {
            phase: "Active",
          },
        },
      ],
      pods: [],
      deployments: [],
      services: [],
      configMaps: [],
      secrets: [],
      pvcs: [],
    };
  }

  private registerScenarios(): void {
    // World 1 Quest 1: Pod is Pending due to wrong namespace
    this.scenarios.set("world1-quest1", () => {
      this.state.pods = [
        {
          apiVersion: "v1",
          kind: "Pod",
          metadata: {
            name: "lost-pod",
            namespace: "wrong-namespace",
            labels: {
              app: "web",
            },
          },
          spec: {
            containers: [
              {
                name: "nginx",
                image: "nginx:latest",
                ports: [{ containerPort: 80 }],
              },
            ],
          },
          status: {
            phase: "Pending",
            reason: "NamespaceNotFound",
            message: "Namespace 'wrong-namespace' does not exist",
          },
        },
      ];
    });

    // World 1 Quest 2: CrashLoop due to bad command
    this.scenarios.set("world1-quest2", () => {
      this.state.pods = [
        {
          apiVersion: "v1",
          kind: "Pod",
          metadata: {
            name: "treant-pod",
            namespace: "forest",
            labels: {
              app: "treant",
            },
          },
          spec: {
            containers: [
              {
                name: "app",
                image: "busybox:latest",
                command: ["invalid-command"],
              },
            ],
          },
          status: {
            phase: "CrashLoopBackOff",
            reason: "CrashLoopBackOff",
            message: "Back-off restarting failed container",
            containerStatuses: [
              {
                name: "app",
                ready: false,
                restartCount: 5,
                state: {
                  waiting: {
                    reason: "CrashLoopBackOff",
                    message: "Error: command not found: invalid-command",
                  },
                },
              },
            ],
          },
        },
      ];
    });

    // World 1 Quest 3: Service can't find pod (label mismatch)
    this.scenarios.set("world1-quest3", () => {
      this.state.pods = [
        {
          apiVersion: "v1",
          kind: "Pod",
          metadata: {
            name: "web-pod",
            namespace: "forest",
            labels: {
              app: "webapp", // Wrong label!
            },
          },
          spec: {
            containers: [
              {
                name: "nginx",
                image: "nginx:latest",
                ports: [{ containerPort: 80 }],
              },
            ],
          },
          status: {
            phase: "Running",
          },
        },
      ];

      this.state.services = [
        {
          apiVersion: "v1",
          kind: "Service",
          metadata: {
            name: "web-service",
            namespace: "forest",
          },
          spec: {
            type: "ClusterIP",
            selector: {
              app: "web", // Looking for app: web
            },
            ports: [
              {
                port: 80,
                targetPort: 80,
              },
            ],
          },
        },
      ];
    });

    // World 1 Boss: CrashLoop Treant — invalid image, bad init command, missing limits
    this.scenarios.set("world1-boss", () => {
      this.state.pods = [
        {
          apiVersion: "v1",
          kind: "Pod",
          metadata: {
            name: "crashloop-treant",
            namespace: "forest",
            labels: {
              app: "treant-boss",
            },
          },
          spec: {
            initContainers: [
              {
                name: "root-init",
                image: "busybox:latest",
                command: ["invalid-command"],
              },
            ],
            containers: [
              {
                name: "treant",
                image: "invalid-treant:corrupted",
                ports: [{ containerPort: 80 }],
              },
            ],
          },
          status: {
            phase: "ImagePullBackOff",
            reason: "ImagePullBackOff",
            message: "Failed to pull image \"invalid-treant:corrupted\"",
            containerStatuses: [
              {
                name: "treant",
                ready: false,
                restartCount: 0,
                state: {
                  waiting: {
                    reason: "ImagePullBackOff",
                    message: 'Failed to pull image "invalid-treant:corrupted"',
                  },
                },
              },
            ],
          },
        },
      ];
    });

    // World 2 Quest 1: Lonely Watchtower — needs scaling from 1 to 3
    this.scenarios.set("world2-quest1", () => {
      this.applyDeployment({
        apiVersion: "apps/v1",
        kind: "Deployment",
        metadata: {
          name: "watchtower",
          namespace: "hills",
          labels: { app: "watchtower" },
        },
        spec: {
          replicas: 1,
          selector: { matchLabels: { app: "watchtower" } },
          strategy: { type: "RollingUpdate" },
          template: {
            metadata: { labels: { app: "watchtower" } },
            spec: {
              containers: [
                {
                  name: "sentry",
                  image: "nginx:latest",
                  ports: [{ containerPort: 80 }],
                },
              ],
            },
          },
        },
      });
    });

    // World 2 Quest 2: Selector mismatch between Deployment selector and pod template
    this.scenarios.set("world2-quest2", () => {
      this.applyDeployment({
        apiVersion: "apps/v1",
        kind: "Deployment",
        metadata: {
          name: "hill-scouts",
          namespace: "hills",
          labels: { app: "scouts" },
        },
        spec: {
          replicas: 2,
          selector: { matchLabels: { app: "scout" } },
          strategy: { type: "RollingUpdate" },
          template: {
            metadata: { labels: { app: "hillside" } }, // mismatch!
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
      });
    });

    // World 2 Quest 3: Stalled RollingUpdate due to invalid image
    this.scenarios.set("world2-quest3", () => {
      this.applyDeployment({
        apiVersion: "apps/v1",
        kind: "Deployment",
        metadata: {
          name: "signal-beacon",
          namespace: "hills",
          labels: { app: "beacon" },
        },
        spec: {
          replicas: 2,
          selector: { matchLabels: { app: "beacon" } },
          strategy: {
            type: "RollingUpdate",
            rollingUpdate: { maxUnavailable: 1, maxSurge: 1 },
          },
          template: {
            metadata: { labels: { app: "beacon" } },
            spec: {
              containers: [
                {
                  name: "beacon",
                  image: "invalid-beacon:corrupted",
                  ports: [{ containerPort: 8080 }],
                },
              ],
            },
          },
        },
      });
    });

    // World 2 Boss: Replica Hydra — replicas, labels, strategy, and image all broken
    this.scenarios.set("world2-boss", () => {
      this.applyDeployment({
        apiVersion: "apps/v1",
        kind: "Deployment",
        metadata: {
          name: "replica-hydra",
          namespace: "hills",
          labels: { app: "hydra" },
        },
        spec: {
          replicas: 1,
          selector: { matchLabels: { app: "hydra" } },
          strategy: { type: "Recreate" },
          template: {
            metadata: { labels: { app: "serpent" } }, // mismatch
            spec: {
              containers: [
                {
                  name: "hydra",
                  image: "invalid-hydra:many-heads",
                  ports: [{ containerPort: 80 }],
                },
              ],
            },
          },
        },
      });
    });
  }

  /**
   * Get current cluster state
   */
  public getState(): ClusterState {
    return JSON.parse(JSON.stringify(this.state)); // Deep clone
  }

  /**
   * Reset cluster to initial state
   */
  public reset(): void {
    this.state = this.createInitialState();
  }

  /**
   * Load a scenario (quest setup)
   */
  public loadScenario(scenarioId: string): void {
    const scenario = this.scenarios.get(scenarioId);
    if (!scenario) {
      throw new Error(`Scenario "${scenarioId}" not found`);
    }
    this.reset();
    scenario();
  }

  /**
   * Apply YAML configuration
   */
  public applyYAML(yamlContent: string): { message: string; resource: any } {
    try {
      const parsed = yaml.load(yamlContent) as KubernetesResource;

      if (!parsed || !parsed.kind) {
        throw new Error("Invalid YAML: missing 'kind' field");
      }

      switch (parsed.kind) {
        case "Pod":
          return this.applyPod(parsed as Pod);
        case "Deployment":
          return this.applyDeployment(parsed as Deployment);
        case "Service":
          return this.applyService(parsed as Service);
        case "Namespace":
          return this.applyNamespace(parsed as Namespace);
        default:
          throw new Error(`Unsupported resource kind: ${parsed.kind}`);
      }
    } catch (error) {
      throw new Error(
        `Failed to parse YAML: ${error instanceof Error ? error.message : "Unknown error"}`
      );
    }
  }

  private applyPod(pod: Pod): { message: string; resource: Pod } {
    // Validate namespace exists
    const namespaceExists = this.state.namespaces.some(
      (ns) => ns.metadata.name === pod.metadata.namespace
    );

    if (!namespaceExists) {
      pod.status = {
        phase: "Pending",
        reason: "NamespaceNotFound",
        message: `Namespace '${pod.metadata.namespace}' does not exist`,
      };
    } else {
      // Simulate pod creation
      pod.status = this.determinePodStatus(pod);
    }

    // When the same pod name is applied in a new namespace (quest 1 intended fix),
    // remove the stale copy so the player is not left with a duplicate Pending pod.
    this.state.pods = this.state.pods.filter(
      (p) =>
        !(
          p.metadata.name === pod.metadata.name &&
          p.metadata.namespace !== pod.metadata.namespace
        )
    );

    // Update or create pod
    const existingIndex = this.state.pods.findIndex(
      (p) =>
        p.metadata.name === pod.metadata.name &&
        p.metadata.namespace === pod.metadata.namespace
    );

    if (existingIndex >= 0) {
      this.state.pods[existingIndex] = pod;
      return {
        message: `pod/${pod.metadata.name} configured`,
        resource: pod,
      };
    } else {
      this.state.pods.push(pod);
      return {
        message: `pod/${pod.metadata.name} created`,
        resource: pod,
      };
    }
  }

  private determinePodStatus(pod: Pod): Pod["status"] {
    const allContainers = [
      ...(pod.spec.initContainers || []),
      ...pod.spec.containers,
    ];

    // Check for bad commands
    for (const container of allContainers) {
      if (container.command && container.command.includes("invalid-command")) {
        return {
          phase: "CrashLoopBackOff",
          reason: "CrashLoopBackOff",
          message: "Back-off restarting failed container",
          containerStatuses: [
            {
              name: container.name,
              ready: false,
              restartCount: 0,
              state: {
                waiting: {
                  reason: "CrashLoopBackOff",
                  message: `Error: command not found: ${container.command[0]}`,
                },
              },
            },
          ],
        };
      }

      // Check for invalid images
      if (container.image.includes("invalid") || container.image.includes("notfound")) {
        return {
          phase: "ImagePullBackOff",
          reason: "ImagePullBackOff",
          message: "Failed to pull image",
          containerStatuses: [
            {
              name: container.name,
              ready: false,
              restartCount: 0,
              state: {
                waiting: {
                  reason: "ImagePullBackOff",
                  message: `Failed to pull image "${container.image}"`,
                },
              },
            },
          ],
        };
      }
    }

    // Default: Running
    return {
      phase: "Running",
      containerStatuses: pod.spec.containers.map((c) => ({
        name: c.name,
        ready: true,
        restartCount: 0,
        state: {
          running: {
            startedAt: new Date().toISOString(),
          },
        },
      })),
    };
  }

  private labelsMatch(required: Record<string, string>, actual: Record<string, string> = {}): boolean {
    return Object.keys(required).every((key) => actual[key] === required[key]);
  }

  private selectorMatchesTemplate(deployment: Deployment): boolean {
    const matchLabels = deployment.spec.selector?.matchLabels || {};
    const templateLabels = deployment.spec.template?.metadata?.labels || {};
    return this.labelsMatch(matchLabels, templateLabels);
  }

  private removeManagedPods(deploymentName: string, namespace: string): void {
    this.state.pods = this.state.pods.filter(
      (p) =>
        !(
          p.metadata.namespace === namespace &&
          p.metadata.labels?.["app.kubernetes.io/managed-by"] === "deployment" &&
          p.metadata.labels?.["app.kubernetes.io/instance"] === deploymentName
        )
    );
  }

  private syncDeploymentPods(deployment: Deployment): void {
    const name = deployment.metadata.name;
    const namespace = deployment.metadata.namespace || "default";
    const replicas = Math.max(0, deployment.spec.replicas ?? 0);

    this.removeManagedPods(name, namespace);

    if (!this.selectorMatchesTemplate(deployment)) {
      deployment.status = {
        replicas: 0,
        readyReplicas: 0,
        availableReplicas: 0,
        updatedReplicas: 0,
        message:
          "selector does not match template labels — Deployment cannot create pods",
        conditions: [
          {
            type: "Progressing",
            status: "False",
            reason: "SelectorMismatch",
            message: "spec.selector does not match spec.template.metadata.labels",
          },
        ],
      };
      return;
    }

    const pods: Pod[] = [];
    for (let i = 0; i < replicas; i++) {
      const pod: Pod = {
        apiVersion: "v1",
        kind: "Pod",
        metadata: {
          name: `${name}-${i}`,
          namespace,
          labels: {
            ...deployment.spec.template.metadata.labels,
            "app.kubernetes.io/managed-by": "deployment",
            "app.kubernetes.io/instance": name,
          },
        },
        spec: {
          containers: deployment.spec.template.spec.containers.map((c) => ({ ...c })),
        },
      };
      pod.status = this.determinePodStatus(pod);
      pods.push(pod);
    }

    this.state.pods.push(...pods);

    const readyCount = pods.filter((p) => p.status?.phase === "Running").length;
    deployment.status = {
      replicas,
      readyReplicas: readyCount,
      availableReplicas: readyCount,
      updatedReplicas: readyCount,
      conditions: [
        {
          type: "Available",
          status: readyCount === replicas && replicas > 0 ? "True" : "False",
          reason: readyCount === replicas ? "MinimumReplicasAvailable" : "MinimumReplicasUnavailable",
        },
      ],
    };
  }

  private applyDeployment(deployment: Deployment): { message: string; resource: Deployment } {
    if (!deployment.metadata.namespace) {
      deployment.metadata.namespace = "default";
    }
    if (typeof deployment.spec.replicas !== "number") {
      deployment.spec.replicas = 1;
    }
    if (!deployment.spec.strategy) {
      deployment.spec.strategy = { type: "RollingUpdate" };
    }

    this.syncDeploymentPods(deployment);

    const existingIndex = this.state.deployments.findIndex(
      (d) =>
        d.metadata.name === deployment.metadata.name &&
        d.metadata.namespace === deployment.metadata.namespace
    );

    if (existingIndex >= 0) {
      this.state.deployments[existingIndex] = deployment;
      return {
        message: `deployment/${deployment.metadata.name} configured`,
        resource: deployment,
      };
    }

    this.state.deployments.push(deployment);
    return {
      message: `deployment/${deployment.metadata.name} created`,
      resource: deployment,
    };
  }

  /**
   * Scale a Deployment's replicas and resync managed pods.
   */
  public scaleDeployment(
    name: string,
    replicas: number,
    namespace: string = "default"
  ): Deployment {
    const deployment = this.state.deployments.find(
      (d) => d.metadata.name === name && d.metadata.namespace === namespace
    );

    if (!deployment) {
      throw new Error(
        `Error from server (NotFound): deployments.apps "${name}" not found`
      );
    }

    if (!Number.isFinite(replicas) || replicas < 0) {
      throw new Error('Invalid replicas value — must be a non-negative number');
    }

    deployment.spec.replicas = replicas;
    this.syncDeploymentPods(deployment);
    return deployment;
  }

  private applyService(service: Service): { message: string; resource: Service } {
    const existingIndex = this.state.services.findIndex(
      (s) =>
        s.metadata.name === service.metadata.name &&
        s.metadata.namespace === service.metadata.namespace
    );

    if (existingIndex >= 0) {
      this.state.services[existingIndex] = service;
      return {
        message: `service/${service.metadata.name} configured`,
        resource: service,
      };
    } else {
      this.state.services.push(service);
      return {
        message: `service/${service.metadata.name} created`,
        resource: service,
      };
    }
  }

  private applyNamespace(namespace: Namespace): { message: string; resource: Namespace } {
    const existingIndex = this.state.namespaces.findIndex(
      (ns) => ns.metadata.name === namespace.metadata.name
    );

    namespace.status = { phase: "Active" };

    if (existingIndex >= 0) {
      this.state.namespaces[existingIndex] = namespace;
      return {
        message: `namespace/${namespace.metadata.name} configured`,
        resource: namespace,
      };
    } else {
      this.state.namespaces.push(namespace);
      return {
        message: `namespace/${namespace.metadata.name} created`,
        resource: namespace,
      };
    }
  }

  /**
   * Get resource by type and name
   */
  public getResource(
    kind: string,
    name: string,
    namespace: string = "default"
  ): KubernetesResource | null {
    switch (kind.toLowerCase()) {
      case "pod":
      case "pods":
      case "po":
        return (
          this.state.pods.find(
            (p) => p.metadata.name === name && p.metadata.namespace === namespace
          ) || null
        );
      case "deployment":
      case "deployments":
      case "deploy":
        return (
          this.state.deployments.find(
            (d) => d.metadata.name === name && d.metadata.namespace === namespace
          ) || null
        );
      case "service":
      case "services":
      case "svc":
        return (
          this.state.services.find(
            (s) => s.metadata.name === name && s.metadata.namespace === namespace
          ) || null
        );
      case "namespace":
      case "namespaces":
      case "ns":
        return this.state.namespaces.find((ns) => ns.metadata.name === name) || null;
      default:
        return null;
    }
  }

  /**
   * Delete resource
   */
  public deleteResource(kind: string, name: string, namespace: string = "default"): boolean {
    switch (kind.toLowerCase()) {
      case "pod":
      case "pods":
      case "po":
        const podIndex = this.state.pods.findIndex(
          (p) => p.metadata.name === name && p.metadata.namespace === namespace
        );
        if (podIndex >= 0) {
          this.state.pods.splice(podIndex, 1);
          return true;
        }
        break;
      case "deployment":
      case "deployments":
      case "deploy":
        const deployIndex = this.state.deployments.findIndex(
          (d) => d.metadata.name === name && d.metadata.namespace === namespace
        );
        if (deployIndex >= 0) {
          this.removeManagedPods(name, namespace);
          this.state.deployments.splice(deployIndex, 1);
          return true;
        }
        break;
      case "service":
      case "services":
      case "svc":
        const svcIndex = this.state.services.findIndex(
          (s) => s.metadata.name === name && s.metadata.namespace === namespace
        );
        if (svcIndex >= 0) {
          this.state.services.splice(svcIndex, 1);
          return true;
        }
        break;
    }
    return false;
  }
}
