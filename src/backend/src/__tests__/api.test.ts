import request from "supertest";
import { createApp } from "../app";
import { SessionManager } from "../simulator/sessionManager";

describe("API Endpoints", () => {
  let app: ReturnType<typeof createApp>;
  let sessionManager: SessionManager;

  beforeEach(() => {
    sessionManager = new SessionManager();
    app = createApp(sessionManager);
  });

  describe("GET /api/health", () => {
    it("should return health status", async () => {
      const response = await request(app).get("/api/health");

      expect(response.status).toBe(200);
      expect(response.body.status).toBe("ok");
      expect(response.body.version).toBe("0.1.0");
      expect(response.body.timestamp).toBeDefined();
    });
  });

  describe("GET /api/cluster/state", () => {
    it("should return initial cluster state", async () => {
      const response = await request(app).get("/api/cluster/state");

      expect(response.status).toBe(200);
      expect(response.body.namespaces).toHaveLength(3);
      expect(response.body.pods).toHaveLength(0);
      expect(response.body.services).toHaveLength(0);
      expect(response.body.deployments).toHaveLength(0);
      expect(response.headers["x-session-id"]).toBeDefined();
    });
  });

  describe("POST /api/cluster/reset", () => {
    it("should reset cluster state", async () => {
      const sessionId = "reset-session";

      await request(app)
        .post("/api/kubectl/apply")
        .set("X-Session-Id", sessionId)
        .send({
          yaml: `
apiVersion: v1
kind: Pod
metadata:
  name: test-pod
  namespace: default
spec:
  containers:
    - name: nginx
      image: nginx:latest
`,
        });

      let state = await request(app)
        .get("/api/cluster/state")
        .set("X-Session-Id", sessionId);
      expect(state.body.pods).toHaveLength(1);

      const response = await request(app)
        .post("/api/cluster/reset")
        .set("X-Session-Id", sessionId);

      expect(response.status).toBe(200);
      expect(response.body.message).toBe("Cluster reset to initial state");
      expect(response.body.state.pods).toHaveLength(0);
    });
  });

  describe("POST /api/kubectl", () => {
    it("should execute get namespaces command", async () => {
      const response = await request(app)
        .post("/api/kubectl")
        .send({ command: "kubectl get namespaces" });

      expect(response.status).toBe(200);
      expect(response.body.exitCode).toBe(0);
      expect(response.body.output).toContain("default");
      expect(response.body.output).toContain("forest");
    });

    it("should return error for missing command", async () => {
      const response = await request(app).post("/api/kubectl").send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toContain("Command is required");
    });

    it("should return error for invalid command", async () => {
      const response = await request(app)
        .post("/api/kubectl")
        .send({ command: "invalid-command" });

      expect(response.status).toBe(200);
      expect(response.body.exitCode).toBe(1);
    });
  });

  describe("POST /api/kubectl/apply", () => {
    it("should apply valid pod YAML", async () => {
      const response = await request(app)
        .post("/api/kubectl/apply")
        .send({
          yaml: `
apiVersion: v1
kind: Pod
metadata:
  name: test-pod
  namespace: default
spec:
  containers:
    - name: nginx
      image: nginx:latest
`,
        });

      expect(response.status).toBe(200);
      expect(response.body.message).toBe("pod/test-pod created");
      expect(response.body.resource.status.phase).toBe("Running");
    });

    it("should return error for missing YAML", async () => {
      const response = await request(app).post("/api/kubectl/apply").send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("YAML content is required");
    });

    it("should return error for invalid YAML", async () => {
      const response = await request(app)
        .post("/api/kubectl/apply")
        .send({ yaml: "not: valid: yaml:" });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain("Failed to parse YAML");
    });
  });

  describe("POST /api/scenario/load", () => {
    it("should load world1-quest1 scenario", async () => {
      const response = await request(app)
        .post("/api/scenario/load")
        .send({ scenarioId: "world1-quest1" });

      expect(response.status).toBe(200);
      expect(response.body.message).toContain("world1-quest1");
      expect(response.body.state.pods).toHaveLength(1);
      expect(response.body.state.pods[0].metadata.name).toBe("lost-pod");
    });

    it("should load world1-quest2 scenario", async () => {
      const response = await request(app)
        .post("/api/scenario/load")
        .send({ scenarioId: "world1-quest2" });

      expect(response.status).toBe(200);
      expect(response.body.state.pods[0].status.phase).toBe("CrashLoopBackOff");
    });

    it("should load world1-quest3 scenario", async () => {
      const response = await request(app)
        .post("/api/scenario/load")
        .send({ scenarioId: "world1-quest3" });

      expect(response.status).toBe(200);
      expect(response.body.state.services).toHaveLength(1);
    });

    it("should load world1-boss scenario", async () => {
      const response = await request(app)
        .post("/api/scenario/load")
        .send({ scenarioId: "world1-boss" });

      expect(response.status).toBe(200);
      expect(response.body.state.pods[0].metadata.name).toBe("crashloop-treant");
      expect(response.body.state.pods[0].status.phase).toBe("ImagePullBackOff");
    });

    it("should return error for missing scenario ID", async () => {
      const response = await request(app).post("/api/scenario/load").send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Scenario ID is required");
    });

    it("should return 404 for unknown scenario", async () => {
      const response = await request(app)
        .post("/api/scenario/load")
        .send({ scenarioId: "unknown-scenario" });

      expect(response.status).toBe(404);
      expect(response.body.error).toContain("not found");
    });
  });

  describe("Session isolation", () => {
    it("should keep cluster state separate per session", async () => {
      await request(app)
        .post("/api/scenario/load")
        .set("X-Session-Id", "player-a")
        .send({ scenarioId: "world1-quest1" });

      await request(app)
        .post("/api/kubectl/apply")
        .set("X-Session-Id", "player-b")
        .send({
          yaml: `
apiVersion: v1
kind: Pod
metadata:
  name: player-b-pod
  namespace: forest
spec:
  containers:
    - name: nginx
      image: nginx:latest
`,
        });

      const stateA = await request(app)
        .get("/api/cluster/state")
        .set("X-Session-Id", "player-a");
      const stateB = await request(app)
        .get("/api/cluster/state")
        .set("X-Session-Id", "player-b");

      expect(stateA.body.pods).toHaveLength(1);
      expect(stateA.body.pods[0].metadata.name).toBe("lost-pod");
      expect(stateB.body.pods).toHaveLength(1);
      expect(stateB.body.pods[0].metadata.name).toBe("player-b-pod");
    });

    it("should not reset another player's cluster when loading a scenario", async () => {
      await request(app)
        .post("/api/scenario/load")
        .set("X-Session-Id", "player-a")
        .send({ scenarioId: "world1-quest1" });

      await request(app)
        .post("/api/scenario/load")
        .set("X-Session-Id", "player-b")
        .send({ scenarioId: "world1-quest2" });

      const stateA = await request(app)
        .get("/api/cluster/state")
        .set("X-Session-Id", "player-a");

      expect(stateA.body.pods[0].metadata.name).toBe("lost-pod");
    });
  });

  describe("Integration Flow", () => {
    it("should complete quest 1 workflow with intended YAML apply", async () => {
      const sessionId = "quest1-flow";

      await request(app)
        .post("/api/scenario/load")
        .set("X-Session-Id", sessionId)
        .send({ scenarioId: "world1-quest1" });

      let forestPods = await request(app)
        .post("/api/kubectl")
        .set("X-Session-Id", sessionId)
        .send({ command: "kubectl get pods -n forest" });
      expect(forestPods.body.output).toBe("No resources found");

      // Intended fix: apply corrected YAML (no manual delete required)
      await request(app)
        .post("/api/kubectl/apply")
        .set("X-Session-Id", sessionId)
        .send({
          yaml: `
apiVersion: v1
kind: Pod
metadata:
  name: lost-pod
  namespace: forest
  labels:
    app: web
spec:
  containers:
    - name: nginx
      image: nginx:latest
`,
        });

      const state = await request(app)
        .get("/api/cluster/state")
        .set("X-Session-Id", sessionId);

      // Stale Pending pod in wrong-namespace must be gone
      expect(state.body.pods).toHaveLength(1);
      expect(state.body.pods[0].metadata.namespace).toBe("forest");
      expect(state.body.pods[0].status.phase).toBe("Running");

      forestPods = await request(app)
        .post("/api/kubectl")
        .set("X-Session-Id", sessionId)
        .send({ command: "kubectl get pods -n forest" });
      expect(forestPods.body.exitCode).toBe(0);
      expect(forestPods.body.output).toContain("lost-pod");
      expect(forestPods.body.output).toContain("Running");
    });

    it("should complete quest 2 workflow", async () => {
      const sessionId = "quest2-flow";

      await request(app)
        .post("/api/scenario/load")
        .set("X-Session-Id", sessionId)
        .send({ scenarioId: "world1-quest2" });

      let logs = await request(app)
        .post("/api/kubectl")
        .set("X-Session-Id", sessionId)
        .send({ command: "kubectl logs treant-pod -n forest" });
      expect(logs.body.output).toContain("Error");

      await request(app)
        .post("/api/kubectl/apply")
        .set("X-Session-Id", sessionId)
        .send({
          yaml: `
apiVersion: v1
kind: Pod
metadata:
  name: treant-pod
  namespace: forest
  labels:
    app: treant
spec:
  containers:
    - name: app
      image: busybox:latest
      command: ["sleep", "3600"]
`,
        });

      let pods = await request(app)
        .post("/api/kubectl")
        .set("X-Session-Id", sessionId)
        .send({ command: "kubectl get pods -n forest" });
      expect(pods.body.output).toContain("Running");
    });

    it("should complete boss workflow with fixed YAML", async () => {
      const sessionId = "boss-flow";

      await request(app)
        .post("/api/scenario/load")
        .set("X-Session-Id", sessionId)
        .send({ scenarioId: "world1-boss" });

      await request(app)
        .post("/api/kubectl/apply")
        .set("X-Session-Id", sessionId)
        .send({
          yaml: `
apiVersion: v1
kind: Pod
metadata:
  name: crashloop-treant
  namespace: forest
  labels:
    app: treant-boss
spec:
  initContainers:
    - name: root-init
      image: busybox:latest
      command: ["sh", "-c", "echo Init complete"]
  containers:
    - name: treant
      image: nginx:latest
      ports:
        - containerPort: 80
      resources:
        limits:
          memory: "128Mi"
          cpu: "100m"
`,
        });

      const state = await request(app)
        .get("/api/cluster/state")
        .set("X-Session-Id", sessionId);

      expect(state.body.pods[0].status.phase).toBe("Running");
      expect(state.body.pods[0].spec.containers[0].image).toBe("nginx:latest");
      expect(state.body.pods[0].spec.containers[0].resources.limits.memory).toBe("128Mi");
      expect(state.body.pods[0].spec.initContainers[0].command).toEqual([
        "sh",
        "-c",
        "echo Init complete",
      ]);
    });

    it("should complete Sector 02 quest 1 by scaling watchtower", async () => {
      const sessionId = "sector02-scale";
      await request(app)
        .post("/api/scenario/load")
        .set("X-Session-Id", sessionId)
        .send({ scenarioId: "world2-quest1" });

      const scale = await request(app)
        .post("/api/kubectl")
        .set("X-Session-Id", sessionId)
        .send({
          command: "kubectl scale deployment watchtower --replicas=3 -n hills",
        });

      expect(scale.status).toBe(200);
      expect(scale.body.exitCode).toBe(0);
      expect(scale.body.output).toContain("scaled");

      const state = await request(app)
        .get("/api/cluster/state")
        .set("X-Session-Id", sessionId);
      expect(state.body.deployments[0].spec.replicas).toBe(3);
      expect(state.body.deployments[0].status.readyReplicas).toBe(3);
      expect(state.body.pods).toHaveLength(3);
    });

    it("should complete Sector 02 quest 2 by fixing selector labels", async () => {
      const sessionId = "sector02-selector";
      await request(app)
        .post("/api/scenario/load")
        .set("X-Session-Id", sessionId)
        .send({ scenarioId: "world2-quest2" });

      const apply = await request(app)
        .post("/api/kubectl/apply")
        .set("X-Session-Id", sessionId)
        .send({
          yaml: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: hill-scouts
  namespace: hills
spec:
  replicas: 2
  selector:
    matchLabels:
      app: scout
  template:
    metadata:
      labels:
        app: scout
    spec:
      containers:
        - name: scout
          image: busybox:latest
          command: ["sh", "-c", "sleep 3600"]`,
        });

      expect(apply.status).toBe(200);

      const state = await request(app)
        .get("/api/cluster/state")
        .set("X-Session-Id", sessionId);
      expect(state.body.deployments[0].status.readyReplicas).toBe(2);
      expect(state.body.pods).toHaveLength(2);
    });
  });
});
