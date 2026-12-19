import { HealthController } from "./health.controller";

describe("HealthController", () => {
  it("returns the stable health contract with an ISO timestamp", () => {
    const result = new HealthController().getHealth();

    expect(result.status).toBe("ok");
    expect(result.service).toBe("maharat-api");
    expect(new Date(result.timestamp).toISOString()).toBe(result.timestamp);
  });
});

