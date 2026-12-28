import { Component, ReactNode } from 'react';

export const Loader = ({ full }: { full?: boolean }) => (
  <div className={full ? 'loader full' : 'loader'} role="status"><div className="ring" /><b>CyberLab Academy</b><span>Loading…</span></div>
);

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <div className="loader full"><b>Something went wrong</b><button className="btn" onClick={() => location.reload()}>Retry</button></div>
      : this.props.children;
  }
}