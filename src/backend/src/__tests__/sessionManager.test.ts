import { SessionManager } from "../simulator/sessionManager";

describe("SessionManager", () => {
  it("creates a new session when none is provided", () => {
    const manager = new SessionManager();
    const session = manager.getOrCreate();
    expect(session.id).toBeTruthy();
    expect(session.simulator.getState().pods).toHaveLength(0);
  });

  it("returns the same session for the same id", () => {
    const manager = new SessionManager();
    const a = manager.getOrCreate("abc");
    a.simulator.loadScenario("world1-quest1");

    const b = manager.getOrCreate("abc");
    expect(b.id).toBe("abc");
    expect(b.simulator.getState().pods[0].metadata.name).toBe("lost-pod");
  });

  it("isolates simulators across session ids", () => {
    const manager = new SessionManager();
    const a = manager.getOrCreate("a");
    const b = manager.getOrCreate("b");

    a.simulator.loadScenario("world1-quest1");
    b.simulator.loadScenario("world1-quest2");

    expect(a.simulator.getState().pods[0].metadata.name).toBe("lost-pod");
    expect(b.simulator.getState().pods[0].metadata.name).toBe("treant-pod");
  });
});
