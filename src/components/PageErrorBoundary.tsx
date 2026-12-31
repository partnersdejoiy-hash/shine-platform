import React from "react";
import { AlertTriangle, Loader2, RefreshCcw } from "lucide-react";
import { useLocation } from "react-router";

type Props = { children: React.ReactNode; name?: string; resetKey?: string };
type State = { hasError: boolean; error: Error | null; attempts: number; lastErrorAt: number };

/**
 * Per-module error boundary. A crash in one module (e.g. Meetings) doesn't bring down SHINE.
 * Most errors here are passing (a server hiccup, a reconnect): the page quietly tries again
 * three times before it shows anything, and opening another page clears it, so nobody has to refresh.
 */
class Boundary extends React.Component<Props, State> {
  state: State = { hasError: false, error: null, attempts: 0, lastErrorAt: 0 };
  private timer: number | undefined;

  static getDerivedStateFromError(err: Error) {
    return { hasError: true, error: err };
  }

  componentDidCatch(err: Error, info: React.ErrorInfo) {
    console.error(`[SHINE] Page error in ${this.props.name ?? "module"}:`, err, info?.componentStack);
    // a minute without errors starts the count again
    const attempts = Date.now() - this.state.lastErrorAt > 60_000 ? 0 : this.state.attempts;
    this.setState({ attempts: attempts + 1, lastErrorAt: Date.now() });
    if (attempts < 3) this.timer = window.setTimeout(() => this.setState({ hasError: false, error: null }), 1200 * (attempts + 1));
  }

  componentDidUpdate(prev: Props) {
    if (this.state.hasError && prev.resetKey !== this.props.resetKey) this.setState({ hasError: false, error: null, attempts: 0 });
  }

  componentWillUnmount() {
    window.clearTimeout(this.timer);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    if (this.state.attempts <= 3) {
      return (
        <div className="flex h-full items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading…
        </div>
      );
    }
    const moduleName = this.props.name ?? "This section";
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-sm space-y-3 text-center">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-500/10">
            <AlertTriangle className="size-6 text-amber-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold">{moduleName} didn't load</h3>
            <p className="mt-1 text-xs text-muted-foreground">The rest of Shine still works. Try again, or open another page and come back.</p>
          </div>
          <button
            onClick={() => this.setState({ hasError: false, error: null, attempts: 0 })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium transition-colors hover:bg-accent"
          >
            <RefreshCcw className="size-3" /> Try again
          </button>
        </div>
      </div>
    );
  }
}

export function PageErrorBoundary(props: Omit<Props, "resetKey">) {
  const { pathname } = useLocation();
  return <Boundary {...props} resetKey={pathname} />;
}
