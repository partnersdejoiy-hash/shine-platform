import React from "react";

/**
 * For the parts around the pages (search box, call window, Joi drawer): if one fails, it disappears for a few
 * seconds and tries again, instead of taking the whole app down with it.
 */
export class QuietBoundary extends React.Component<{ name: string; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  private timer: number | undefined;
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: Error) {
    console.warn(`[SHINE] ${this.props.name} failed for now:`, err?.message?.split("\n")[0]);
    this.timer = window.setTimeout(() => this.setState({ failed: false }), 5000);
  }
  componentWillUnmount() {
    window.clearTimeout(this.timer);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
