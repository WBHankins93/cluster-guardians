import {
  getScenarioToRestore,
  SCENARIO_BY_QUEST,
} from "../../../shared/lib/questScenarios";
import { createApp } from "../app";
import { SessionManager } from "../simulator/sessionManager";
import request from "supertest";

describe("getScenarioToRestore", () => {
  it("returns null for a fresh game with no active quest", () => {
    expect(getScenarioToRestore(undefined)).toBeNull();
    expect(getScenarioToRestore(null)).toBeNull();
    expect(getScenarioToRestore("")).toBeNull();
  });

  it("maps each World 1 quest to its scenario", () => {
    expect(getScenarioToRestore("quest1")).toBe("world1-quest1");
    expect(getScenarioToRestore("quest2")).toBe("world1-quest2");
    expect(getScenarioToRestore("quest3")).toBe("world1-quest3");
    expect(getScenarioToRestore("boss-battle")).toBe("world1-boss");
  });

  it("maps each Sector 02 quest to its scenario", () => {
    expect(getScenarioToRestore("dh-quest1")).toBe("world2-quest1");
    expect(getScenarioToRestore("dh-quest2")).toBe("world2-quest2");
    expect(getScenarioToRestore("dh-quest3")).toBe("world2-quest3");
    expect(getScenarioToRestore("dh-boss")).toBe("world2-boss");
  });

  it("returns null for unknown quest ids", () => {
    expect(getScenarioToRestore("quest-unknown")).toBeNull();
  });
});

describe("restoring cluster for saved active quest", () => {
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    app = createApp(new SessionManager());
  });

  it("new session (new tab) can restore quest 2 scenario pods", async () => {
    // Tab 1 progressed into quest 2
    await request(app)
      .post("/api/scenario/load")
      .set("X-Session-Id", "tab-1")
      .send({ scenarioId: SCENARIO_BY_QUEST.quest2 });

    const tab1 = await request(app)
      .get("/api/cluster/state")
      .set("X-Session-Id", "tab-1");
    expect(tab1.body.pods[0].metadata.name).toBe("treant-pod");

    // Tab 2 is a new session id with empty cluster until restore
    const emptyTab2 = await request(app)
      .get("/api/cluster/state")
      .set("X-Session-Id", "tab-2-new");
    expect(emptyTab2.body.pods).toHaveLength(0);

    // Frontend restore: load scenario for saved active quest
    const scenarioId = getScenarioToRestore("quest2");
    expect(scenarioId).toBe("world1-quest2");

    const restored = await request(app)
      .post("/api/scenario/load")
      .set("X-Session-Id", "tab-2-new")
      .send({ scenarioId });

    expect(restored.status).toBe(200);
    expect(restored.body.state.pods).toHaveLength(1);
    expect(restored.body.state.pods[0].metadata.name).toBe("treant-pod");
    expect(restored.body.state.pods[0].status.phase).toBe("CrashLoopBackOff");
  });

  it("new session after backend restart can restore quest 1 scenario pods", async () => {
    // Original session before restart
    await request(app)
      .post("/api/scenario/load")
      .set("X-Session-Id", "pre-restart")
      .send({ scenarioId: "world1-quest1" });

    // Simulate backend restart: brand-new SessionManager / app
    const restartedApp = createApp(new SessionManager());

    // Same client session id hits empty in-memory store
    const afterRestart = await request(restartedApp)
      .get("/api/cluster/state")
      .set("X-Session-Id", "pre-restart");
    expect(afterRestart.body.pods).toHaveLength(0);

    const scenarioId = getScenarioToRestore("quest1");
    const restored = await request(restartedApp)
      .post("/api/scenario/load")
      .set("X-Session-Id", "pre-restart")
      .send({ scenarioId });

    expect(restored.status).toBe(200);
    expect(restored.body.state.pods[0].metadata.name).toBe("lost-pod");
  });

  it("new session can restore Sector 02 watchtower scenario", async () => {
    const empty = await request(app)
      .get("/api/cluster/state")
      .set("X-Session-Id", "hills-tab");
    expect(empty.body.deployments).toHaveLength(0);

    const scenarioId = getScenarioToRestore("dh-quest1");
    expect(scenarioId).toBe("world2-quest1");

    const restored = await request(app)
      .post("/api/scenario/load")
      .set("X-Session-Id", "hills-tab")
      .send({ scenarioId });

    expect(restored.status).toBe(200);
    expect(restored.body.state.deployments).toHaveLength(1);
    expect(restored.body.state.deployments[0].metadata.name).toBe("watchtower");
    expect(restored.body.state.deployments[0].spec.replicas).toBe(1);
    expect(restored.body.state.pods).toHaveLength(1);
  });
});
