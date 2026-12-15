"use client";

import { useCallback, useEffect, useState } from "react";

type Source = { configured?: boolean; reachable?: boolean; error?: string; profile?: Record<string, any> };
type Snapshot = { sampled_at?: string; vm?: Source; models?: Source; note?: string };

async function readProfiles(): Promise<Snapshot> {
  const response = await fetch("/api/profiling", { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Profiling data is unavailable.");
  return data as Snapshot;
}

function bytes(value: unknown) {
  if (typeof value !== "number") return "—";
  if (value < 1024) return value + " B";
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KB";
  if (value < 1024 * 1024 * 1024) return (value / (1024 * 1024)).toFixed(1) + " MB";
  return (value / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

function Availability({ source }: { source?: Source }) {
  const online = source?.reachable === true;
  return <span className={online ? "vmStatusPill online" : "vmStatusPill offline"}><span aria-hidden="true"/>{online ? "Connected" : source?.configured ? "Unavailable" : "Not configured"}</span>;
}

function MetricTable({ values }: { values?: Record<string, any> }) {
  const entries = Object.entries(values || {});
  if (!entries.length) return <p className="vmEmpty">No profile samples collected yet.</p>;
  return <div className="vmMetricRows">{entries.map(([name, metric]) => <div key={name}><code>{name}</code><span>{metric.count ?? metric.requests ?? 0} calls</span><span>{metric.average_ms ?? metric.average_latency_ms ?? 0} ms avg</span><span>{metric.errors ?? 0} errors</span></div>)}</div>;
}

export default function ProfilingConsole() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try { setSnapshot(await readProfiles()); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load profiling data."); }
    finally { setLoading(false); }
  }, []);

  // Fetch once when the page opens. Repeated polling can wake sleeping
  // Render services and consume runtime time; subsequent checks are manual.
  useEffect(() => { void refresh(); }, [refresh]);

  const vm = snapshot?.vm?.profile || {};
  const models = snapshot?.models?.profile || {};
  const vmProcess = vm.process || {};
  const modelProcess = models.process || {};
  const modelInventory = models.models || {};
  const vmWorkspace = vm.workspace || {};

  return (
    <div className="consoleContent">
      <div className="consolePageHeading"><div><div className="consoleEyebrow">OBSERVABILITY</div><h1>Profiling</h1><p className="consoleSubtitle">On-demand process, model inference, and VM execution measurements from the running services. Refreshing may wake a sleeping service.</p></div><button className="quietButton" type="button" onClick={() => void refresh()} disabled={loading}>{loading ? "Refreshing…" : "Refresh profiles"}</button></div>
      {error && <div className="vmNotice" role="alert"><strong>Profiling request failed</strong><p>{error}</p></div>}
      <section className="vmProfileSection">
        <div className="vmPanelHeading"><div><div className="consoleEyebrow">TENSORFLOW INTELLIGENCE</div><h2>Model runtime</h2></div><Availability source={snapshot?.models}/></div>
        {snapshot?.models?.reachable ? <>
          <div className="vmProfileGrid">
            <div><span>PROCESS CPU TIME</span><strong>{modelProcess.cpu_seconds ?? "—"} s</strong></div>
            <div><span>PEAK MEMORY</span><strong>{bytes(modelProcess.peak_rss_bytes)}</strong></div>
            <div><span>UPTIME</span><strong>{Math.round(models.uptime_seconds || 0)} s</strong></div>
            <div><span>DEVICES</span><strong>{Array.isArray(modelProcess.devices) ? modelProcess.devices.length : 0}</strong></div>
          </div>
          <h3 className="vmSubheading">Loaded models</h3>
          <div className="vmModelGrid">{Object.entries(modelInventory).map(([id, data]: [string, any]) => <div key={id}><code>{id}</code><span className={data.loaded ? "vmModelLoaded" : "vmModelMissing"}>{data.loaded ? "Loaded" : "Not loaded"}</span></div>)}</div>
          <h3 className="vmSubheading">Inference performance</h3>
          <MetricTable values={models.inference}/>
          <p className="vmPrivacyNote">Latency is average wall-clock inference time. Output tokens per second is an aggregate estimate based on generated tokens divided by measured inference time. Prompt and response text are not retained.</p>
        </> : <div className="vmNotice"><strong>{snapshot?.models?.error || "Waiting for model runtime profile."}</strong><p>Configure the intelligence runtime URL and server-side API key in the Developer Platform deployment environment.</p></div>}
      </section>

      <section className="vmProfileSection">
        <div className="vmPanelHeading"><div><div className="consoleEyebrow">ORI VM RUNTIME</div><h2>VM resource profile</h2></div><Availability source={snapshot?.vm}/></div>
        {snapshot?.vm?.reachable ? <>
          <div className="vmProfileGrid">
            <div><span>PROCESS MEMORY</span><strong>{bytes(vmProcess.memory_bytes)}</strong></div>
            <div><span>CPU TIME</span><strong>{vmProcess.cpu_seconds ?? "—"} s</strong></div>
            <div><span>CPU CORES</span><strong>{vmProcess.cpu_count ?? "—"}</strong></div>
            <div><span>UPTIME</span><strong>{Math.round(vm.uptime_seconds || 0)} s</strong></div>
          </div>
          <div className="vmProfileGrid">
            <div><span>WORKSPACE DATA</span><strong>{bytes(vmWorkspace.used_bytes)}</strong></div>
            <div><span>WORKSPACE ENTRIES</span><strong>{vmWorkspace.entries ?? "—"}</strong></div>
            <div><span>LOAD AVERAGE</span><strong>{Array.isArray(vmProcess.load_average) ? vmProcess.load_average.map((n: number) => n.toFixed(2)).join(" / ") : "—"}</strong></div>
            <div><span>DISK FREE</span><strong>{bytes(vmWorkspace.disk?.free_bytes)}</strong></div>
          </div>
          <h3 className="vmSubheading">VM HTTP request profile</h3><MetricTable values={vm.requests}/>
          <h3 className="vmSubheading">Sandbox execution profile</h3><MetricTable values={vm.executions}/>
        </> : <div className="vmNotice"><strong>{snapshot?.vm?.error || "Waiting for VM profile."}</strong><p>VM profiling requires the same server-side VM credentials used by the VM console.</p></div>}
      </section>
      <footer className="consoleFooter"><span>Ori Developer Platform · Profiling</span><span>Sampled {snapshot?.sampled_at ? new Date(snapshot.sampled_at).toLocaleTimeString() : "—"} · Manual refresh</span></footer>
    </div>
  );
}
