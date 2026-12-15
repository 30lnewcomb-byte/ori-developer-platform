"use client";

import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

type WorkspaceShellProps = { activePath: string; title: string; identity: string; children: ReactNode };
type IconName = "overview" | "projects" | "api" | "models" | "tools" | "docs" | "activity" | "profiling" | "runtime" | "settings" | "external";

const groups: { label: string; items: { href: string; label: string; icon: IconName }[] }[] = [
  { label: "WORKSPACE", items: [{ href: "/dashboard", label: "Overview", icon: "overview" }, { href: "/projects", label: "Projects", icon: "projects" }] },
  { label: "DEVELOP", items: [{ href: "/api", label: "API access", icon: "api" }, { href: "/models", label: "Models", icon: "models" }, { href: "/tools", label: "Tools", icon: "tools" }, { href: "/documentation", label: "Documentation", icon: "docs" }] },
  { label: "OPERATIONS", items: [{ href: "/activity", label: "Activity", icon: "activity" }, { href: "/profiling", label: "Profiling", icon: "profiling" }, { href: "/vm", label: "VM Runtime", icon: "runtime" }] },
  { label: "ACCOUNT", items: [{ href: "/settings", label: "Settings", icon: "settings" }] },
];

function NavIcon({ name }: { name: IconName }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const paths: Record<IconName, ReactNode> = {
    overview: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    projects: <><path d="M3.5 7.5h6l2 2h9v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" /><path d="M3.5 7.5v-2a2 2 0 0 1 2-2h4l2 2h4" /></>,
    api: <><path d="m8 7-5 5 5 5" /><path d="m16 7 5 5-5 5" /><path d="m14 4-4 16" /></>,
    models: <><path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z" /><path d="m4.5 7.8 7.5 4.3 7.5-4.3M12 12v9" /></>,
    tools: <><path d="m14.5 6.5 3-3a4 4 0 0 1-5.3 5.3l-7.4 7.4a2.1 2.1 0 0 0 3 3l7.4-7.4a4 4 0 0 0 5.3-5.3l-3 3z" /></>,
    docs: <><path d="M6 3.5h8l4 4v13H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" /><path d="M14 3.5v5h4M8 13h8M8 17h8" /></>,
    activity: <><path d="M3 12h4l2.2-6 4.1 12 2.1-6H21" /></>,
    profiling: <><path d="M4 19V5M4 19h17" /><path d="m7 15 3-4 3 2 5-7" /><path d="M18 6h1v1" /></>,
    runtime: <><rect x="3.5" y="4" width="17" height="6.5" rx="1.5" /><rect x="3.5" y="13.5" width="17" height="6.5" rx="1.5" /><path d="M7 7.2h.01M7 16.7h.01M10 7.2h7M10 16.7h7" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1a1.8 1.8 0 0 1-2.5 2.5l-.1-.1a1.8 1.8 0 0 0-3 .9v.2a1.8 1.8 0 0 1-3.6 0v-.2a1.8 1.8 0 0 0-3-.9l-.1.1a1.8 1.8 0 0 1-2.5-2.5l.1-.1a1.8 1.8 0 0 0-.9-3h-.2a1.8 1.8 0 0 1 0-3.6h.2a1.8 1.8 0 0 0 .9-3l-.1-.1a1.8 1.8 0 0 1 2.5-2.5l.1.1a1.8 1.8 0 0 0 3-.9v-.2a1.8 1.8 0 0 1 3.6 0v.2a1.8 1.8 0 0 0 3 .9l.1-.1a1.8 1.8 0 0 1 2.5 2.5l-.1.1a1.8 1.8 0 0 0 .9 3h.2a1.8 1.8 0 0 1 0 3.6h-.2a1.8 1.8 0 0 0-.9 3Z" /></>,
    external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" /></>,
  };
  return <svg className="workspaceNavIconSvg" viewBox="0 0 24 24" aria-hidden="true" {...common}>{paths[name]}</svg>;
}

export default function WorkspaceShell({ activePath, title, identity, children }: WorkspaceShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileSidebarRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    try { setCollapsed(window.localStorage.getItem("ori-sidebar-collapsed") === "true"); }
    catch { setCollapsed(false); }
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const sidebar = mobileSidebarRef.current;
    const firstLink = sidebar?.querySelector<HTMLElement>("a[href], button:not([disabled])");
    firstLink?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        mobileMenuButtonRef.current?.focus();
        return;
      }

      if (event.key !== "Tab" || !sidebar) return;
      const focusable = Array.from(sidebar.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter((element) => element.getClientRects().length > 0);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [mobileOpen]);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      try { window.localStorage.setItem("ori-sidebar-collapsed", String(next)); }
      catch { /* Storage can be unavailable in private browsing. */ }
      return next;
    });
  }

  const currentPath = pathname || activePath;
  return (
    <main className={collapsed ? "workspaceShell isCollapsed" : "workspaceShell"}>
      <a className="workspaceSkipLink" href="#workspace-content">Skip to content</a>
      {mobileOpen && <button className="workspaceScrim" type="button" aria-label="Close navigation menu" onClick={() => { setMobileOpen(false); mobileMenuButtonRef.current?.focus(); }} />}
      <aside ref={mobileSidebarRef} id="workspace-sidebar" className={mobileOpen ? "workspaceSidebar mobileOpen" : "workspaceSidebar"} role={mobileOpen ? "dialog" : undefined} aria-modal={mobileOpen ? true : undefined} aria-label="Developer navigation">
        <div className="workspaceSidebarHeader">
          <Link className="workspaceBrand" href="/dashboard" aria-label="Ori Developer Platform overview">
            <span className="workspaceBrandMark">O</span>
            <span className="workspaceBrandCopy">ORI<small>DEVELOPER PLATFORM</small></span>
          </Link>
          <button className="workspaceCollapseButton" type="button" onClick={toggleCollapsed} aria-expanded={!collapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            <span aria-hidden="true">{collapsed ? "»" : "«"}</span>
          </button>
        </div>
        <nav className="workspaceNavigation" aria-label="Developer workspace">
          {groups.map((group) => (
            <div className="workspaceNavGroup" key={group.label}>
              <div className="workspaceNavGroupLabel">{group.label}</div>
              <div className="workspaceNavItems">
                {group.items.map((item) => {
                  const active = currentPath === item.href || (item.href !== "/dashboard" && currentPath.startsWith(item.href + "/"));
                  return (
                    <Link className={active ? "workspaceNavItem active" : "workspaceNavItem"} href={item.href} key={item.href}
                      aria-current={active ? "page" : undefined} aria-label={collapsed ? item.label : undefined}
                      title={collapsed ? item.label : undefined} onClick={() => setMobileOpen(false)}>
                      <span className="workspaceNavIcon"><NavIcon name={item.icon} /></span>
                      <span className="workspaceNavText">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="workspaceSidebarBottom">
          <span className="workspaceEnvironment"><span className="workspaceEnvironmentDot" />SIGNED-IN WORKSPACE</span>
          <span className="workspaceSidebarCaption">Ori · Developer tools</span>
          <a className="workspaceSidebarGithub" href="https://github.com/30lnewcomb-byte" target="_blank" rel="noopener noreferrer">GitHub profile <NavIcon name="external" /></a>
        </div>
      </aside>
      <section className="workspaceMain">
        <header className="workspaceTopbar">
          <div className="workspaceTopbarLeft">
            <button ref={mobileMenuButtonRef} className="workspaceMobileMenu" type="button" aria-label="Open navigation menu" aria-controls="workspace-sidebar" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>
              <span aria-hidden="true">☰</span>
            </button>
            <div className="workspaceBreadcrumb"><span>Developer workspace</span><span className="workspaceBreadcrumbDivider" aria-hidden="true">/</span><strong>{title}</strong></div>
          </div>
          <div className="workspaceIdentity">
            <Link className="workspaceProductLink" href="https://ori-platform.vercel.app" target="_blank" rel="noreferrer">Open Ori Platform <NavIcon name="external" /></Link>
            <span className="workspaceIdentityName">{identity}</span>
            <UserButton />
          </div>
        </header>
        <div id="workspace-content" tabIndex={-1}>{children}</div>
      </section>
    </main>
  );
}
