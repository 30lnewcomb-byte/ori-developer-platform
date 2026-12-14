"use client";

import { useCallback, useEffect, useState } from "react";

type VmEntry = { path: string; type: "file" | "directory"; bytes?: number };
type VmStatus = {
  service?: string;
  status?: string;
  version?: string;
  policy_version?: string;
  execution?: string;
  workspace_mode?: string;
  workspace_usage?: { bytes?: number; entries?: number };
  limits?: { max_workspace_bytes?: number; max_workspace_entries?: number };
};
type VmResult = { status?: string; exit_code?: number | null; duration_ms?: number; stdout?: string; stderr?: string };

async function callVm(payload: Record<string, unknown>) {
  const response = await fetch("/api/vm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "VM request failed.");
  return data;
}

function formatBytes(value?: number) {
  if (typeof value !== "number") return "—";
  if (value < 1024) return value + " B";
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KB";
  return (value / (1024 * 1024)).toFixed(1) + " MB";
}

export default function VmConsole() {
  const [status, setStatus] = useState<VmStatus | null>(null);
  const [entries, setEntries] = useState<VmEntry[]>([]);
  const [path, setPath] = useState(".");
  const [filePath, setFilePath] = useState("");
  const [fileContent, setFileContent] = useState("");
  const [command, setCommand] = useState("pwd");
  const [argsText, setArgsText] = useState("[]");
  const [result, setResult] = useState<VmResult | null>(null);
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const s = await callVm({ action: "status" });
      const [p, l] = await Promise.all([
        callVm({ action: "profile" }),
        callVm({ action: "list", path: ".", recursive: false }),
      ]);
      setStatus(s);
      setProfile(p.profile ?? null);
      setEntries(Array.isArray(l.result?.entries) ? l.result.entries : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not connect to the VM.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function listFiles() {
    setBusy(true); setError("");
    try {
      const data = await callVm({ action: "list", path, recursive: false });
      setEntries(Array.isArray(data.result?.entries) ? data.result.entries : []);
    } catch (e) { setError(e instanceof Error ? e.message : "File listing failed."); }
    finally { setBusy(false); }
  }

  async function readFile(selectedPath = filePath) {
    if (!selectedPath) return;
    setBusy(true); setError("");
    try {
      const data = await callVm({ action: "read", path: selectedPath });
      setFilePath(selectedPath);
      setFileContent(typeof data.result?.content === "string" ? data.result.content : "");
    } catch (e) { setError(e instanceof Error ? e.message : "File read failed."); }
    finally { setBusy(false); }
  }

  async function writeFile() {
    if (!filePath.trim()) { setError("Enter a workspace-relative file path first."); return; }
    setBusy(true); setError(""); setResult(null);
    try {
      const data = await callVm({ action: "write", path: filePath, content: fileContent });
      setResult({ status: "written", stdout: JSON.stringify(data.result, null, 2) });
      await listFiles();
    } catch (e) { setError(e instanceof Error ? e.message : "File write failed."); }
    finally { setBusy(false); }
  }

  async function runCommand() {
    let args: unknown;
    try { args = JSON.parse(argsText); } catch { setError("Arguments must be a valid JSON array."); return; }
    if (!Array.isArray(args)) { setError("Arguments must be a JSON array."); return; }
    setBusy(true); setError(""); setResult(null);
    try {
      const data = await callVm({ action: "execute", command, args });
      setResult(data.result ?? {});
      const p = await callVm({ action: "profile" });
      setProfile(p.profile ?? null);
    } catch (e) { setError(e instanceof Error ? e.message : "Command failed."); }
    finally { setBusy(false); }
  }

  const processProfile = profile && typeof profile.process === "object" && profile.process !== null
    ? profile.process as Record<string, unknown> : {};
  const executions = profile && typeof profile.executions === "object" && profile.executions !== null
    ? profile.executions as Record<string, { count?: number; average_ms?: number; errors?: number }> : {};

  return (
    <div className="consoleContent">
      <div className="consolePageHeading">
        <div><div className="consoleEyebrow">CONNECTED RUNTIME</div><h1>VM Runtime</h1>
          <p className="consoleSubtitle">Admin-scoped access to the same isolated Ori VM workspace used by Ori Platform.</p></div>
        <div className={status?.status === "online" ? "vmStatusPill online" : "vmStatusPill offline"}><span aria-hidden="true" />{status?.status === "online" ? "Online" : busy ? "Connecting" : "Unavailable"}</div>
      </div>
      {error && <div className="vmNotice" role="alert"><strong>VM request failed</strong><p>{error}</p></div>}
      <div className="vmToolbar"><div><span className="consoleEyebrow">RUNTIME POLICY</span><strong>{status?.policy_version ?? "Not connected"}</strong></div><button className="quietButton" type="button" onClick={() => void refresh()} disabled={busy}>{busy ? "Working…" : "Refresh runtime"}</button></div>
      <section className="vmSummary">
        <div><span>RUNTIME VERSION</span><strong>{status?.version ?? "—"}</strong></div>
        <div><span>EXECUTION</span><strong>{status?.execution ?? "—"}</strong></div>
        <div><span>WORKSPACE DATA</span><strong>{formatBytes(status?.workspace_usage?.bytes)}</strong></div>
        <div><span>WORKSPACE ENTRIES</span><strong>{status?.workspace_usage?.entries ?? "—"}</strong></div>
      </section>

      <section className="vmConsoleGrid">
        <article className="vmPanel">
          <div className="vmPanelHeading"><div><div className="consoleEyebrow">WORKSPACE BROWSER</div><h2>Files</h2></div><span>Read / write</span></div>
          <div className="vmInlineForm"><label htmlFor="vm-directory">Directory</label><input id="vm-directory" value={path} onChange={(e) => setPath(e.target.value)} maxLength={300}/><button className="quietButton" onClick={() => void listFiles()} disabled={busy}>List</button></div>
          <div className="vmFileList">{entries.map((entry) => <button key={entry.path} type="button" className="vmFileRow" onClick={() => entry.type === "file" ? void readFile(entry.path) : (setPath(entry.path), void callVm({action:"list",path:entry.path}).then((d) => setEntries(d.result?.entries ?? [])).catch((e) => setError(e.message)))}><span>{entry.type === "directory" ? "▰" : "▤"}</span><code>{entry.path}</code><small>{entry.type === "file" ? formatBytes(entry.bytes) : "Folder"}</small></button>)}{entries.length === 0 && <p className="vmEmpty">No entries in this directory.</p>}</div>
          <div className="vmEditor"><label htmlFor="vm-file-path">Workspace-relative file path</label><input id="vm-file-path" value={filePath} onChange={(e) => setFilePath(e.target.value)} placeholder="notes/example.txt" maxLength={300}/><label htmlFor="vm-file-content">File content</label><textarea id="vm-file-content" value={fileContent} onChange={(e) => setFileContent(e.target.value)} rows={9} maxLength={100000} spellCheck={false}/><div className="vmEditorActions"><button className="quietButton" onClick={() => void readFile()} disabled={busy || !filePath}>Read file</button><button className="primaryButton" onClick={() => void writeFile()} disabled={busy || !filePath}>Write file</button></div></div>
        </article>

        <article className="vmPanel">
          <div className="vmPanelHeading"><div><div className="consoleEyebrow">POLICY-CONTROLLED EXECUTION</div><h2>Command runner</h2></div><span>Allowlist only</span></div>
          <p className="vmPanelCopy">Commands run inside the VM workspace. Shells, pipelines, network access, host paths, and arbitrary commands are not available.</p>
          <label htmlFor="vm-command">Command</label><select id="vm-command" value={command} onChange={(e) => setCommand(e.target.value)}><option value="pwd">pwd</option><option value="ls">ls</option><option value="echo">echo</option><option value="cat">cat</option><option value="python">python</option><option value="python3">python3</option></select>
          <label htmlFor="vm-args">Arguments (JSON array)</label><textarea id="vm-args" value={argsText} onChange={(e) => setArgsText(e.target.value)} rows={4} spellCheck={false}/>
          <button className="primaryButton" type="button" onClick={() => void runCommand()} disabled={busy}>Run allow-listed command</button>
          {result && <div className="vmResult"><div className="vmResultHeader"><strong>{result.status ?? "Result"}</strong><span>{typeof result.duration_ms === "number" ? result.duration_ms + " ms" : ""} {result.exit_code !== undefined ? "· exit " + result.exit_code : ""}</span></div><pre>{[result.stdout, result.stderr].filter(Boolean).join("\n") || "No output."}</pre></div>}
        </article>
      </section>

      <section className="vmPanel vmProfilePanel">
        <div className="vmPanelHeading"><div><div className="consoleEyebrow">RUNTIME PROFILING</div><h2>VM resource and execution profile</h2></div><span>Since process start</span></div>
        <div className="vmProfileGrid">
          <div><span>PROCESS CPU TIME</span><strong>{typeof processProfile.cpu_seconds === "number" ? processProfile.cpu_seconds + " s" : "—"}</strong></div>
          <div><span>CONTAINER MEMORY</span><strong>{formatBytes(typeof processProfile.memory_bytes === "number" ? processProfile.memory_bytes as number : undefined)}</strong></div>
          <div><span>CPU CORES</span><strong>{typeof processProfile.cpu_count === "number" ? processProfile.cpu_count : "—"}</strong></div>
          <div><span>UPTIME</span><strong>{typeof profile?.uptime_seconds === "number" ? Math.round(profile.uptime_seconds as number) + " s" : "—"}</strong></div>
        </div>
        <h3 className="vmSubheading">Command execution profile</h3>
        <div className="vmMetricRows">{Object.entries(executions).map(([name, metric]) => <div key={name}><code>{name}</code><span>{metric.count ?? 0} runs</span><span>{metric.average_ms ?? 0} ms avg</span><span>{metric.errors ?? 0} errors</span></div>)}{Object.keys(executions).length === 0 && <p className="vmEmpty">No command profile data has been collected yet.</p>}</div>
        <p className="vmPrivacyNote">Metrics are kept in memory by the VM process and reset when it restarts. Profiling stores aggregate timings and counts, not file contents or command arguments.</p>
      </section>
      <footer className="consoleFooter"><span>Ori Developer Platform</span><span>VM actions are authenticated, allow-listed, and server-proxied.</span></footer>
    </div>
  );
}
