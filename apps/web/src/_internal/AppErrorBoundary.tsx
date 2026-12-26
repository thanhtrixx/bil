import { Component, type ReactNode } from 'react';

/** Top-level React error boundary displaying a recovery card on uncaught render errors. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-dvh w-dvw flex-col items-center justify-center bg-[#16110e] p-6 text-center text-amber-50">
          <div className="game-panel max-w-md rounded-3xl p-6">
            <h1 className="game-font-display text-xl font-extrabold text-amber-300">
              Something went wrong
            </h1>
            <p className="mt-2 text-xs text-amber-100/75">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="game-btn game-btn-gold mt-4 rounded-xl px-5 py-2 text-sm"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
