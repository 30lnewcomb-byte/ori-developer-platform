import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function allowed(userId: string | null) {
  const ids = (process.env.ORI_DEVELOPER_ADMIN_USER_IDS || "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  return Boolean(userId && ids.includes(userId));
}

function secureBaseUrl(value: string | undefined, fallback: string) {
  try {
    const url = new URL((value || fallback).trim());
    if (url.protocol !== "https:" || url.username || url.password) return "";
    const normalized = url.toString();
    return normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
  } catch { return ""; }
}

async function fetchProfile(url: string, key: string | undefined, wakePath: string) {
  if (!url || !key?.trim()) return { configured: false, reachable: false, error: "Not configured" };
  try {
    const deadline = Date.now() + 35_000;
    let awake = false;
    while (Date.now() < deadline) {
      try {
        const wake = await fetch(url + wakePath, {
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        });
        if (wake.ok) { awake = true; break; }
      } catch { /* A cold Render instance may need another readiness attempt. */ }
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
    if (!awake) return { configured: true, reachable: false, error: "Runtime did not wake before the 35-second deadline" };
    const response = await fetch(url + "/v1/metrics", {
      headers: { Authorization: `Bearer ${key.trim()}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return { configured: true, reachable: false, error: `Runtime returned HTTP ${response.status}` };
    const profile: unknown = await response.json();
    if (!profile || typeof profile !== "object") return { configured: true, reachable: false, error: "Invalid profile response" };
    return { configured: true, reachable: true, profile };
  } catch {
    return { configured: true, reachable: false, error: "Runtime is unavailable or still waking" };
  }
}

export async function GET() {
  const { userId } = await auth();
  if (!allowed(userId)) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const vmUrl = secureBaseUrl(process.env.ORI_VM_URL, "https://ori-vm-runtime.onrender.com");
  const intelligenceUrl = secureBaseUrl(process.env.ORI_INTELLIGENCE_URL, "https://ori-intelligence-migration.onrender.com");

  const [vm, models] = await Promise.all([
    fetchProfile(vmUrl, process.env.ORI_VM_API_KEY, "/v1/wake"),
    fetchProfile(intelligenceUrl, process.env.ORI_INTELLIGENCE_API_KEY, "/health"),
  ]);

  return NextResponse.json({
    sampled_at: new Date().toISOString(),
    vm,
    models,
    note: "Runtime metrics are process-local aggregates. They reset when the corresponding service restarts.",
  }, { headers: { "Cache-Control": "no-store" } });
}
