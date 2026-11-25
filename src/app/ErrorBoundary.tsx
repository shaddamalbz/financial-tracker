import * as React from "react";
import { exportJSON } from "./data/backup";
import { getData } from "./data/store";

/* Last line of defense: if a screen crashes, the data is still in memory
   and on disk. Offer a backup and a reload instead of a blank page. */

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("[kas] crashed", error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="onboarding">
        <div className="card stack">
          <h1 className="title">Something broke</h1>
          <p className="hint">Your data is safe on this phone. Save a backup to be sure, then reload.</p>
          <p className="hint">
            <code>{this.state.error.message}</code>
          </p>
          <button type="button" className="ds-button" data-variant="solid" data-size="lg" onClick={() => exportJSON(getData())}>
            <span className="ds-button-label">Save a backup</span>
          </button>
          <button type="button" className="ds-button" data-variant="outline" data-size="lg" onClick={() => location.reload()}>
            <span className="ds-button-label">Reload</span>
          </button>
        </div>
      </div>
    );
  }
}
