import { getDeployCaptainDialogId } from "../../../shared/data/world2Data";

describe("getDeployCaptainDialogId", () => {
  it("returns intro for a fresh Sector 02 player", () => {
    expect(getDeployCaptainDialogId([])).toBe("intro");
  });

  it("returns active reminder when a quest is active", () => {
    expect(getDeployCaptainDialogId(["dh-quest1"], "dh-quest2")).toBe(
      "active-quest-reminder"
    );
  });

  it("advances greetings based on completed Sector 02 quests", () => {
    expect(getDeployCaptainDialogId(["dh-quest1"])).toBe("greet-dh-quest2");
    expect(getDeployCaptainDialogId(["dh-quest1", "dh-quest2"])).toBe(
      "greet-dh-quest3"
    );
    expect(
      getDeployCaptainDialogId(["dh-quest1", "dh-quest2", "dh-quest3"])
    ).toBe("greet-dh-boss");
    expect(
      getDeployCaptainDialogId([
        "dh-quest1",
        "dh-quest2",
        "dh-quest3",
        "dh-boss",
      ])
    ).toBe("greet-complete");
  });
});
