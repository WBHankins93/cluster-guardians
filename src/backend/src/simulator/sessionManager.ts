import { v4 as uuidv4 } from "uuid";
import { ClusterSimulator } from "./clusterSimulator";
import { KubectlParser } from "./kubectlParser";

export interface PlayerSession {
  id: string;
  simulator: ClusterSimulator;
  parser: KubectlParser;
  lastAccess: number;
}

/**
 * Manages per-player cluster sessions so players do not share cluster state.
 */
export class SessionManager {
  private sessions = new Map<string, PlayerSession>();
  private readonly ttlMs: number;

  constructor(ttlMs: number = 24 * 60 * 60 * 1000) {
    this.ttlMs = ttlMs;
  }

  getOrCreate(sessionId?: string | null): PlayerSession {
    this.cleanup();

    if (sessionId && this.sessions.has(sessionId)) {
      const session = this.sessions.get(sessionId)!;
      session.lastAccess = Date.now();
      return session;
    }

    const id = sessionId && sessionId.trim() ? sessionId : uuidv4();
    const simulator = new ClusterSimulator();
    const session: PlayerSession = {
      id,
      simulator,
      parser: new KubectlParser(simulator),
      lastAccess: Date.now(),
    };
    this.sessions.set(id, session);
    return session;
  }

  getSessionCount(): number {
    return this.sessions.size;
  }

  clear(): void {
    this.sessions.clear();
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions.entries()) {
      if (now - session.lastAccess > this.ttlMs) {
        this.sessions.delete(id);
      }
    }
  }
}
