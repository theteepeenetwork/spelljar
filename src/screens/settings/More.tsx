// More: the fifth phone tab. Settings sits under it (SPEC §5).
import { Link } from "react-router-dom";
import { ChevronRightIcon, GearIcon } from "../../components/Icon";
import { Page } from "../../components/Shell";
import { useAppState } from "../../data/app";
import "./settings.css";

export function More() {
  const { klass, children, sync } = useAppState();
  if (!klass) return null;
  const count = `${children.length} ${children.length === 1 ? "pupil" : "pupils"}`;
  return (
    <Page className="st-more">
      <h1 className="h st-h1">More</h1>
      <section className="card st-more-class" aria-label="Your class">
        <div className="st-more-id">
          <span className="h muted st-more-kicker">Your class</span>
          <h2 className="h st-more-name">{klass.name}</h2>
          <span className="muted st-more-count">{[klass.yearGroup, count].filter(Boolean).join(" · ")}</span>
        </div>
      </section>
      <nav aria-label="More" className="card">
        <ul className="st-more-list">
          <li>
            <Link to="/settings" className="st-more-link">
              <span className="st-more-ico" aria-hidden="true"><GearIcon size={22} /></span>
              <span className="st-more-text"><span className="h st-more-label">Settings</span><span className="st-more-sub">Class and pupils, tests, appearance, your data</span></span>
              <ChevronRightIcon size={20} aria-hidden="true" />
            </Link>
          </li>
        </ul>
      </nav>
      <p className="muted st-more-saved">{sync.status === "synced" ? "Synced with your StoryJar account" : sync.status === "local" ? "Saved on this device" : "Saved on this device, waiting to sync"}</p>
    </Page>
  );
}
