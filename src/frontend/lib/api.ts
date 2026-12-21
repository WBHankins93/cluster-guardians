import { ClusterState } from "@/shared/types/kubernetes";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
const SESSION_STORAGE_KEY = "cluster-guardians-session-id";
const SESSION_HEADER = "X-Session-Id";

interface KubectlResponse {
  output: string;
  exitCode: number;
}

interface ApplyResponse {
  message: string;
  resource: any;
}

interface ScenarioResponse {
  message: string;
  state: ClusterState;
}

/**
 * Per-tab session id so each browser tab/player gets an isolated cluster.
 */
export function getSessionId(): string {
  if (typeof window === "undefined") {
    return "server";
  }

  let sessionId = sessionStorage.getItem(SESSION_STORAGE_KEY);
  if (!sessionId) {
    sessionId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(SESSION_STORAGE_KEY, sessionId);
  }
  return sessionId;
}

function rememberSessionId(response: Response): void {
  if (typeof window === "undefined") return;
  const fromServer = response.headers.get(SESSION_HEADER);
  if (fromServer) {
    sessionStorage.setItem(SESSION_STORAGE_KEY, fromServer);
  }
}

async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  headers.set(SESSION_HEADER, getSessionId());
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });
  rememberSessionId(response);
  return response;
}

/**
 * API Client for Cluster Guardians Backend
 */
export const api = {
  /**
   * Health check
   */
  async health(): Promise<{ status: string; version: string }> {
    const response = await apiFetch("/api/health");
    if (!response.ok) {
      throw new Error("Health check failed");
    }
    return response.json();
  },

  /**
   * Get current cluster state
   */
  async getClusterState(): Promise<ClusterState> {
    const response = await apiFetch("/api/cluster/state");
    if (!response.ok) {
      throw new Error("Failed to fetch cluster state");
    }
    return response.json();
  },

  /**
   * Reset cluster to initial state
   */
  async resetCluster(): Promise<{ message: string; state: ClusterState }> {
    const response = await apiFetch("/api/cluster/reset", {
      method: "POST",
    });
    if (!response.ok) {
      throw new Error("Failed to reset cluster");
    }
    return response.json();
  },

  /**
   * Execute a kubectl command
   */
  async executeKubectl(command: string): Promise<KubectlResponse> {
    const response = await apiFetch("/api/kubectl", {
      method: "POST",
      body: JSON.stringify({ command }),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        output: data.error || "Command failed",
        exitCode: 1,
      };
    }

    return data;
  },

  /**
   * Apply YAML configuration
   */
  async applyYAML(yaml: string): Promise<ApplyResponse> {
    const response = await apiFetch("/api/kubectl/apply", {
      method: "POST",
      body: JSON.stringify({ yaml }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to apply YAML");
    }

    return response.json();
  },

  /**
   * Load a scenario (quest setup)
   */
  async loadScenario(scenarioId: string): Promise<ScenarioResponse> {
    const response = await apiFetch("/api/scenario/load", {
      method: "POST",
      body: JSON.stringify({ scenarioId }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to load scenario");
    }

    return response.json();
  },
};

/**
 * Helper functions for common operations
 */
export const helpers = {
  /**
   * Get pods in a namespace
   */
  async getPodsInNamespace(namespace: string = "default"): Promise<KubectlResponse> {
    return api.executeKubectl(`kubectl get pods -n ${namespace}`);
  },

  /**
   * Describe a resource
   */
  async describeResource(
    resourceType: string,
    name: string,
    namespace: string = "default"
  ): Promise<KubectlResponse> {
    return api.executeKubectl(`kubectl describe ${resourceType} ${name} -n ${namespace}`);
  },

  /**
   * Get logs from a pod
   */
  async getPodLogs(podName: string, namespace: string = "default"): Promise<KubectlResponse> {
    return api.executeKubectl(`kubectl logs ${podName} -n ${namespace}`);
  },

  /**
   * Delete a resource
   */
  async deleteResource(
    resourceType: string,
    name: string,
    namespace: string = "default"
  ): Promise<KubectlResponse> {
    return api.executeKubectl(`kubectl delete ${resourceType} ${name} -n ${namespace}`);
  },
};
