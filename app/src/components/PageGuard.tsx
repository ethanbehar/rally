// When a page breaks, only the page breaks: the strip of pages stays, and there's always a way on. It clears itself the
// moment you go anywhere else, so nobody is ever stuck on it.
import { Component, type ReactNode } from "react";

type P = { /** where you are: a new place is a fresh start */ at: string; onError: (e: Error) => void; children: ReactNode; broke: (e: Error, again: () => void) => ReactNode };
export class PageGuard extends Component<P, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { this.props.onError(error); }
  componentDidUpdate(was: P) { if (was.at !== this.props.at && this.state.error) this.setState({ error: null }); }
  render() { return this.state.error ? this.props.broke(this.state.error, () => this.setState({ error: null })) : this.props.children; }
}
