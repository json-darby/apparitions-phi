// One bad screen never takes the app down with it: the error is shown in place, with the way out. The key on it is the
// route, so going anywhere else starts clean. Progress is written answer by answer, so nothing earned is lost.

import { Component, type ReactNode } from 'react';

export class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="boot">
        <div className="stack gap-3" style={{ maxWidth: 420, padding: 20 }} role="alert">
          <div className="label">Lost the signal</div>
          <p className="body">This screen stopped working. Every answer you gave is saved.</p>
          <div className="hrow wrap" style={{ gap: 10 }}>
            <button type="button" className="pill solid" onClick={() => this.setState({ failed: false })}>Try again</button>
            <a className="pill" href="#/">Home</a>
          </div>
        </div>
      </div>
    );
  }
}
