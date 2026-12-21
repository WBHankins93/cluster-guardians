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

    // Frontend restore from persisted activeQuest
    const scenarioId = getScenarioToRestore("quest1");
    const restored = await request(restartedApp)
      .post("/api/scenario/load")
      .set("X-Session-Id", "pre-restart")
      .send({ scenarioId });

    expect(restored.body.state.pods).toHaveLength(1);
    expect(restored.body.state.pods[0].metadata.name).toBe("lost-pod");
    expect(restored.body.state.pods[0].metadata.namespace).toBe("wrong-namespace");
    expect(restored.body.state.pods[0].status.phase).toBe("Pending");
  });

  it("keeps separate players isolated after restore", async () => {
    await request(app)
      .post("/api/scenario/load")
      .set("X-Session-Id", "player-a")
      .send({ scenarioId: getScenarioToRestore("quest2") });

    await request(app)
      .post("/api/scenario/load")
      .set("X-Session-Id", "player-b")
      .send({ scenarioId: getScenarioToRestore("quest1") });

    const a = await request(app)
      .get("/api/cluster/state")
      .set("X-Session-Id", "player-a");
    const b = await request(app)
      .get("/api/cluster/state")
      .set("X-Session-Id", "player-b");

    expect(a.body.pods[0].metadata.name).toBe("treant-pod");
    expect(b.body.pods[0].metadata.name).toBe("lost-pod");
  });
});
