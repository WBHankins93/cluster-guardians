import { getKubeSageDialogId } from "../../../shared/data/world1Data";

describe("getKubeSageDialogId", () => {
  it("returns intro for a fresh player", () => {
    expect(getKubeSageDialogId([])).toBe("intro");
  });

  it("returns active reminder when a quest is active", () => {
    expect(getKubeSageDialogId(["quest1"], "quest2")).toBe("active-quest-reminder");
  });

  it("advances greetings based on completed quests", () => {
    expect(getKubeSageDialogId(["quest1"])).toBe("greet-quest2");
    expect(getKubeSageDialogId(["quest1", "quest2"])).toBe("greet-quest3");
    expect(getKubeSageDialogId(["quest1", "quest2", "quest3"])).toBe("greet-boss");
    expect(
      getKubeSageDialogId(["quest1", "quest2", "quest3", "boss-battle"])
    ).toBe("greet-complete");
  });
});
