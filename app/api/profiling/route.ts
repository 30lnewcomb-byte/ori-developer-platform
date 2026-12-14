import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function allowed(userId: string | null) {
  const ids = (process.env.ORI_DEVELOPER_ADMIN_USER_IDS || "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  return Boolean(userId && ids.includes(userId));
}

function secureBaseUrl(value: string | undefined, fallback: string) {
  try {
    const url = new URL((value || fallback).trim());
    return url.protocol === "https:" && !url.username && !url.password
      ? url.toString().replace(/\\/$/, "")
      : "";
  } catch { return ""; }
}

async function fetchProfile(url: string, key: string | undefined) {
  if (!url || !key?.trim()) return { configured: false, reachable: false, error: "Not configured" };
  try {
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
    fetchProfile(vmUrl, process.env.ORI_VM_API_KEY),
    fetchProfile(intelligenceUrl, process.env.ORI_INTELLIGENCE_API_KEY),
  ]);

  return NextResponse.json({
    sampled_at: new Date().toISOString(),
    vm,
    models,
    note: "Runtime metrics are process-local aggregates. They reset when the corresponding service restarts.",
  }, { headers: { "Cache-Control": "no-store" } });
}
