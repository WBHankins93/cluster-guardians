import express, { Express, Request, Response, NextFunction } from "express";
import cors from "cors";
import { SessionManager } from "./simulator/sessionManager";

const SESSION_HEADER = "x-session-id";

export function createApp(sessionManager: SessionManager = new SessionManager()): Express {
  const app: Express = express();

  // Middleware
  app.use(cors({ exposedHeaders: [SESSION_HEADER] }));
  app.use(express.json());

  // Resolve or create a per-player session for every API call
  app.use((req: Request, res: Response, next: NextFunction) => {
    const incomingId = req.header(SESSION_HEADER);
    const session = sessionManager.getOrCreate(incomingId);
    (req as any).session = session;
    res.setHeader(SESSION_HEADER, session.id);
    next();
  });

  // Health check
  app.get("/api/health", (req: Request, res: Response) => {
    res.json({
      status: "ok",
      version: "0.1.0",
      timestamp: new Date().toISOString(),
    });
  });

  // Get cluster state
  app.get("/api/cluster/state", (req: Request, res: Response) => {
    const session = (req as any).session;
    res.json(session.simulator.getState());
  });

  // Reset cluster to initial state (for testing)
  app.post("/api/cluster/reset", (req: Request, res: Response) => {
    const session = (req as any).session;
    session.simulator.reset();
    res.json({
      message: "Cluster reset to initial state",
      state: session.simulator.getState(),
    });
  });

  // Execute kubectl command
  app.post("/api/kubectl", (req: Request, res: Response) => {
    const { command } = req.body;
    const session = (req as any).session;

    if (!command || typeof command !== "string") {
      return res.status(400).json({
        error: "Command is required and must be a string",
      });
    }

    try {
      const result = session.parser.execute(command);
      res.json(result);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : "Unknown error",
        exitCode: 1,
      });
    }
  });

  // Apply YAML configuration
  app.post("/api/kubectl/apply", (req: Request, res: Response) => {
    const { yaml } = req.body;
    const session = (req as any).session;

    if (!yaml || typeof yaml !== "string") {
      return res.status(400).json({
        error: "YAML content is required",
      });
    }

    try {
      const result = session.simulator.applyYAML(yaml);
      res.json(result);
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : "Failed to apply YAML",
        exitCode: 1,
      });
    }
  });

  // Load scenario (for quest initialization)
  app.post("/api/scenario/load", (req: Request, res: Response) => {
    const { scenarioId } = req.body;
    const session = (req as any).session;

    if (!scenarioId) {
      return res.status(400).json({
        error: "Scenario ID is required",
      });
    }

    try {
      session.simulator.loadScenario(scenarioId);
      res.json({
        message: `Scenario "${scenarioId}" loaded successfully`,
        state: session.simulator.getState(),
      });
    } catch (error) {
      res.status(404).json({
        error: error instanceof Error ? error.message : "Scenario not found",
      });
    }
  });

  return app;
}

// Only start the HTTP server when this file is the entrypoint (not when imported by tests)
const app = createApp();

if (require.main === module) {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => {
    console.log(`🎮 Cluster Guardians Backend running on http://localhost:${PORT}`);
    console.log(`📡 API endpoints:`);
    console.log(`   - GET  /api/health`);
    console.log(`   - GET  /api/cluster/state`);
    console.log(`   - POST /api/cluster/reset`);
    console.log(`   - POST /api/kubectl`);
    console.log(`   - POST /api/kubectl/apply`);
    console.log(`   - POST /api/scenario/load`);
  });
}

export default app;
