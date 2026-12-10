// The last line of defence: if a screen fails to draw, say so and offer a way on,
// rather than leaving a blank page. Marks already saved on the device are untouched.
import { Component, type ReactNode } from "react";

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  private reset = () => this.setState({ failed: false });
  componentDidMount() { window.addEventListener("popstate", this.reset); }
  componentWillUnmount() { window.removeEventListener("popstate", this.reset); }
  render() {
    if (!this.state.failed) return this.props.children;
    const home = import.meta.env.BASE_URL;
    return (
      <main className="oops">
        <h1 className="h">Something went wrong on this page</h1>
        <p>Your marks are saved on this device and have not been changed. Try again, or go back to your tests.</p>
        <p className="oops-actions">
          <button type="button" className="btn b-blue" onClick={() => window.location.reload()}>Try again</button>
          <a className="btn b-plain" href={home}>Go to Tests</a>
          <a className="qlink" href={`${home}settings`}>Settings</a>
        </p>
      </main>
    );
  }
}
