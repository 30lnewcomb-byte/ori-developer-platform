import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ALLOWED_COMMANDS = new Set(["cat", "echo", "ls", "pwd", "python", "python3"]);
const MAX_BODY_BYTES = 128_000;
const MAX_OUTPUT_CHARS = 12_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isWorkspacePath(value: unknown): value is string {
  return typeof value === "string" &&
    value.length > 0 &&
    value.length <= 300 &&
    !value.includes("\\0") &&
    !value.startsWith("/") &&
    !value.split(/[\\/]/).includes("..");
}

function vmConfig() {
  const key = process.env.ORI_VM_API_KEY?.trim();
  const configuredUrl = (process.env.ORI_VM_URL || "https://ori-vm-runtime.onrender.com").trim();
  let url = "";
  try {
    const parsed = new URL(configuredUrl);
    if (parsed.protocol === "https:" && !parsed.username && !parsed.password) {
      const normalized = parsed.toString();
      url = normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
    }
  } catch { /* Invalid URLs are treated as missing configuration. */ }
  if (!key || !url) throw new Error("VM connection is not configured.");
  return { key, url };
}

function isAllowedDeveloper(userId: string | null) {
  const allowed = (process.env.ORI_DEVELOPER_ADMIN_USER_IDS || "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  return Boolean(userId && allowed.includes(userId));
}

async function vmRequest<T>(path: string, key: string, url: string, body?: unknown, timeoutMs = 12_000): Promise<T> {
  const response = await fetch(url + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const raw = await response.text();
  let data: unknown = null;
  try { data = JSON.parse(raw); } catch { /* handled below */ }
  if (!response.ok || !isRecord(data)) {
    throw new Error(response.status === 429 ? "VM execution is busy. Try again shortly." : `VM request failed (HTTP ${response.status}).`);
  }
  return data as T;
}

async function wakeVm(key: string, url: string) {
  const response = await fetch(url + "/v1/wake", {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw new Error("The VM runtime could not be woken.");
  const data: unknown = await response.json();
  if (!isRecord(data) || data.status !== "ready") throw new Error("The VM runtime did not report ready.");
}

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!isAllowedDeveloper(userId)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;
  if (!origin || origin !== requestOrigin) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }

  let raw = "";
  try { raw = await request.text(); } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  }

  let payload: unknown;
  try { payload = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload) || typeof payload.action !== "string") {
    return NextResponse.json({ error: "A VM action is required." }, { status: 400 });
  }

  let config: ReturnType<typeof vmConfig>;
  try { config = vmConfig(); } catch {
    return NextResponse.json({ error: "VM connection is not configured on this deployment." }, { status: 503 });
  }

  try {
    const action = payload.action;
    if (action === "status") {
      await wakeVm(config.key, config.url);
      const data = await vmRequest<Record<string, unknown>>("/v1/status", config.key, config.url);
      return NextResponse.json({
        ok: true,
        service: data.service,
        status: data.status,
        version: data.version,
        policy_version: data.policy_version,
        execution: data.execution,
        workspace_mode: data.workspace_mode,
        workspace_usage: data.workspace_usage,
        limits: data.limits,
      });
    }
    if (action === "profile") {
      await wakeVm(config.key, config.url);
      return NextResponse.json({ ok: true, profile: await vmRequest("/v1/metrics", config.key, config.url) });
    }

    await wakeVm(config.key, config.url);

    if (action === "list") {
      const path = payload.path === undefined ? "." : payload.path;
      if (!isWorkspacePath(path)) return NextResponse.json({ error: "Invalid workspace path." }, { status: 400 });
      const recursive = payload.recursive === true;
      const data = await vmRequest("/v1/files/list", config.key, config.url, { path, recursive });
      return NextResponse.json({ ok: true, result: data });
    }

    if (action === "read") {
      if (!isWorkspacePath(payload.path)) return NextResponse.json({ error: "Invalid workspace path." }, { status: 400 });
      const data = await vmRequest<Record<string, unknown>>("/v1/files/read", config.key, config.url, { path: payload.path });
      return NextResponse.json({ ok: true, result: { ...data, content: typeof data.content === "string" ? data.content.slice(0, 100_000) : "" } });
    }

    if (action === "write") {
      if (!isWorkspacePath(payload.path) || typeof payload.content !== "string") {
        return NextResponse.json({ error: "A workspace-relative path and text content are required." }, { status: 400 });
      }
      if (Buffer.byteLength(payload.content, "utf8") > 100_000) {
        return NextResponse.json({ error: "File exceeds the 100 KB developer-console limit." }, { status: 413 });
      }
      const data = await vmRequest("/v1/files/write", config.key, config.url, { path: payload.path, content: payload.content });
      return NextResponse.json({ ok: true, result: data });
    }

    if (action === "execute") {
      if (typeof payload.command !== "string" || !ALLOWED_COMMANDS.has(payload.command)) {
        return NextResponse.json({ error: "Command is not on the Ori VM allowlist." }, { status: 400 });
      }
      const args = payload.args === undefined ? [] : payload.args;
      if (!Array.isArray(args) || args.length > 32 ||
          !args.every((value) => typeof value === "string" && value.length <= 1000 && !value.includes("\\0"))) {
        return NextResponse.json({ error: "Invalid command arguments." }, { status: 400 });
      }
      if ((payload.command === "python" || payload.command === "python3") &&
          (args.length !== 1 || !isWorkspacePath(args[0]) || !args[0].toLowerCase().endsWith(".py"))) {
        return NextResponse.json({ error: "Python must run a single .py file inside the VM workspace." }, { status: 400 });
      }
      const data = await vmRequest<Record<string, unknown>>("/v1/execute", config.key, config.url, {
        command: payload.command,
        args,
        timeout_seconds: 10,
      }, 15_000);
      return NextResponse.json({
        ok: true,
        result: {
          status: data.status,
          exit_code: data.exit_code,
          duration_ms: data.duration_ms,
          stdout: typeof data.stdout === "string" ? data.stdout.slice(-MAX_OUTPUT_CHARS) : "",
          stderr: typeof data.stderr === "string" ? data.stderr.slice(-MAX_OUTPUT_CHARS) : "",
        },
      });
    }

    return NextResponse.json({ error: "Unsupported VM action." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "VM operation failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
