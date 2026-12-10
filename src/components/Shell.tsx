// App shell: top bar from 768px up, bottom tab bar on phones (SPEC §5).
import { type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAppState } from "../data/app";
import { GearIcon, JourneyIcon, MoreIcon, PrintIcon, TickIcon } from "./Icon";
import { Logo } from "./ui";

const NAV = [
  { to: "/", label: "Tests", end: true, icon: <TickIcon size={20} strokeWidth={2.6} /> },
  { to: "/progress", label: "Progress", icon: <JourneyIcon size={20} /> },
  { to: "/print", label: "Print", icon: <PrintIcon size={20} /> },
];

/** Planning, marking and 1:1 checks all belong to Tests. */
function isCheckPath(path: string) { return path === "/" || path.startsWith("/plan") || path.startsWith("/mark") || path.startsWith("/check"); }

export function TopBar() {
  const { klass, children } = useAppState();
  const { pathname } = useLocation();
  return (
    <header className="topbar">
      <div className="topbar-in">
        <Logo />
        <nav aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} className="navl" aria-current={(n.to === "/" ? isCheckPath(pathname) : pathname.startsWith(n.to)) ? "page" : undefined}>{n.label}</Link>
          ))}
        </nav>
        <div className="topbar-right">
          {klass ? <Link className="classchip" to="/settings">{klass.name} · {children.length} {children.length === 1 ? "pupil" : "pupils"}</Link> : null}
          <Link className="gear" to="/settings" aria-label="Settings" aria-current={pathname.startsWith("/settings") ? "page" : undefined}><GearIcon size={22} /></Link>
        </div>
      </div>
    </header>
  );
}

export function TabBar() {
  const { pathname } = useLocation();
  const more = pathname.startsWith("/more") || pathname.startsWith("/settings");
  return (
    <nav className="tabbar" aria-label="Main">
      {NAV.map((n) => (
        <Link key={n.to} to={n.to} className="tab" aria-current={(n.to === "/" ? isCheckPath(pathname) : pathname.startsWith(n.to)) ? "page" : undefined}>
          <span className="tabi">{n.icon}</span>{n.label}
        </Link>
      ))}
      <Link to="/more" className="tab" aria-current={more ? "page" : undefined}><span className="tabi"><MoreIcon size={20} /></span>More</Link>
    </nav>
  );
}

/** A normal page: navigation plus a padded, max-width column. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <TopBar />
      {children}
      <TabBar />
    </div>
  );
}
export function Page({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <main id="main" tabIndex={-1} className={`page ${className}`}>{children}</main>;
}
