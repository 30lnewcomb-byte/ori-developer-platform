import { auth, currentUser } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";
import WorkspaceShell from "../../components/workspace-shell";
import ProfilingConsole from "../../components/profiling-console";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ProfilingPage() {
  await auth.protect();
  const { userId } = await auth();
  const adminIds = (process.env.ORI_DEVELOPER_ADMIN_USER_IDS || "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  if (!userId || !adminIds.includes(userId)) notFound();

  const user = await currentUser();
  const identity = user?.firstName || user?.primaryEmailAddress?.emailAddress || "Developer";

  return (
    <WorkspaceShell activePath="/profiling" title="Profiling" identity={identity}>
      <ProfilingConsole />
    </WorkspaceShell>
  );
}
