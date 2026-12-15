import "server-only";

const configuredUrl = (process.env.ORI_VM_URL || "https://ori-vm-runtime.onrender.com").trim().replace(/\/$/, "");
const VM_API_KEY = process.env.ORI_VM_API_KEY?.trim();
const VM_URL = (() => {
  try {
    const parsed = new URL(configuredUrl);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.toString().replace(/\/$/, "") : "";
  } catch {
    return "";
  }
})();

export type OriVmDiagnostics = {
  configured: boolean;
  reachable: boolean;
  status: "online" | "offline" | "not_configured";
  version?: string;
  policyVersion?: string;
  execution?: string;
  workspaceMode?: string;
  workspaceUsage?: { bytes: number; entries: number };
  checkedAt: string;
};

export async function getOriVmDiagnostics(): Promise<OriVmDiagnostics> {
  const checkedAt = new Date().toISOString();
  if (!VM_API_KEY || !VM_URL) {
    return { configured: false, reachable: false, status: "not_configured", checkedAt };
  }

  try {
    const response = await fetch(`${VM_URL}/v1/status`, {
      method: "GET",
      headers: { Authorization: `Bearer ${VM_API_KEY}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      return { configured: true, reachable: false, status: "offline", checkedAt };
    }

    const data: unknown = await response.json();
    if (!data || typeof data !== "object") {
      return { configured: true, reachable: false, status: "offline", checkedAt };
    }
    const value = data as Record<string, unknown>;
    const usage = value.workspace_usage && typeof value.workspace_usage === "object"
      ? value.workspace_usage as Record<string, unknown>
      : {};
    return {
      configured: true,
      reachable: value.status === "online",
      status: value.status === "online" ? "online" : "offline",
      version: typeof value.version === "string" ? value.version : undefined,
      policyVersion: typeof value.policy_version === "string" ? value.policy_version : undefined,
      execution: typeof value.execution === "string" ? value.execution : undefined,
      workspaceMode: typeof value.workspace_mode === "string" ? value.workspace_mode : undefined,
      workspaceUsage: {
        bytes: typeof usage.bytes === "number" ? usage.bytes : 0,
        entries: typeof usage.entries === "number" ? usage.entries : 0,
      },
      checkedAt,
    };
  } catch {
    return { configured: true, reachable: false, status: "offline", checkedAt };
  }
}
