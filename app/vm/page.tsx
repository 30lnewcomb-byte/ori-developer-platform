import { auth, currentUser } from "@clerk/nextjs/server";
import WorkspaceShell from "../../components/workspace-shell";
import { getOriVmDiagnostics } from "../../lib/ori-vm";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function VmPage() {
  await auth.protect();
  const { userId } = await auth();
  const adminIds = (process.env.ORI_DEVELOPER_ADMIN_USER_IDS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!userId || !adminIds.includes(userId)) {
    // The VM is a shared private runtime; do not expose even diagnostics to every signed-up developer.
    const { notFound } = await import("next/navigation");
    notFound();
  }
  const user = await currentUser();
  const identity = user?.firstName || user?.primaryEmailAddress?.emailAddress || "Developer";
  const vm = await getOriVmDiagnostics();

  return (
    <WorkspaceShell activePath="/vm" title="VM Runtime" identity={identity}>
      <div className="consoleContent">
        <div className="consolePageHeading">
          <div>
            <div className="consoleEyebrow">RUNTIME OBSERVABILITY</div>
            <h1>VM Runtime</h1>
            <p className="consoleSubtitle">Read-only operational visibility into the isolated workspace used by Ori.</p>
          </div>
          <span className={vm.status === "online" ? "vmStatusPill online" : "vmStatusPill offline"}>
            <span aria-hidden="true" />{vm.status === "online" ? "Online" : vm.status === "not_configured" ? "Not configured" : "Unreachable"}
          </span>
        </div>

        {!vm.configured ? (
          <section className="vmNotice" role="status">
            <strong>VM diagnostics are not connected to this developer workspace.</strong>
            <p>Configure <code>ORI_VM_API_KEY</code> in this Vercel project to enable authenticated, read-only status checks. The key stays server-side and is never sent to the browser.</p>
          </section>
        ) : !vm.reachable ? (
          <section className="vmNotice" role="status">
            <strong>The VM runtime did not return an authenticated status response.</strong>
            <p>This can mean the service is sleeping, unavailable, or its credentials need attention. No execution or workspace changes were attempted.</p>
          </section>
        ) : (
          <>
            <section className="vmSummary">
              <div><span>RUNTIME VERSION</span><strong>{vm.version ?? "Unknown"}</strong></div>
              <div><span>POLICY VERSION</span><strong>{vm.policyVersion ?? "Unknown"}</strong></div>
              <div><span>EXECUTION MODE</span><strong>{vm.execution ?? "Unknown"}</strong></div>
              <div><span>WORKSPACE MODE</span><strong>{vm.workspaceMode ?? "Unknown"}</strong></div>
            </section>
            <section className="vmUsage">
              <div><div className="consoleEyebrow">WORKSPACE FOOTPRINT</div><h2>Current runtime usage</h2></div>
              <dl>
                <div><dt>Stored data</dt><dd>{formatBytes(vm.workspaceUsage?.bytes ?? 0)}</dd></div>
                <div><dt>Entries</dt><dd>{vm.workspaceUsage?.entries ?? 0}</dd></div>
              </dl>
            </section>
          </>
        )}
        <section className="vmBoundary">
          <div><div className="consoleEyebrow">ACCESS BOUNDARY</div><h2>Why this page is read-only</h2></div>
          <p>Ori itself requests VM actions through its authenticated chat tool loop and the runtime's command policy. The Developer Platform currently receives status and usage diagnostics only; it does not expose a second terminal or shared-workspace file browser to every developer account.</p>
          <p>Last checked: <time dateTime={vm.checkedAt}>{new Date(vm.checkedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC</time></p>
        </section>
        <footer className="consoleFooter"><span>Ori Developer Platform</span><span>Diagnostics only · No VM commands executed</span></footer>
      </div>
    </WorkspaceShell>
  );
}
