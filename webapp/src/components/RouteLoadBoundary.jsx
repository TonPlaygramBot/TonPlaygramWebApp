import React from 'react';
import { Link, useLocation } from 'react-router-dom';

function isModuleLoadFailure(error) {
  const message = String(error?.message || '');
  return error?.name === 'ChunkLoadError' ||
    /failed to fetch dynamically imported module|loading chunk [\w-]+ failed|importing a module script failed|error loading dynamically imported module|unable to preload CSS/i.test(message);
}

class ScreenBoundary extends React.Component {
  state = { failed: false, moduleFailure: false };

  static getDerivedStateFromError(error) {
    return { failed: true, moduleFailure: isModuleLoadFailure(error) };
  }

  componentDidUpdate(previousProps) {
    // Preserve normal route state and reset only after a navigation clears a failure.
    if (this.state.failed && previousProps.screen !== this.props.screen) {
      this.setState({ failed: false, moduleFailure: false });
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { moduleFailure } = this.state;
    return (
      <main className="mx-auto grid min-h-[15rem] w-full max-w-md place-items-center px-4 py-8 text-center">
        <section aria-labelledby="route-error-title" className="w-full rounded-2xl border border-slate-700 bg-slate-950 p-5 text-slate-100">
          <h1 id="route-error-title" role="alert" className="text-lg font-bold">This screen could not load</h1>
          <p className="mt-2 text-sm text-slate-300">
            {moduleFailure
              ? 'A required file could not load. Check your connection, then reload or return to Games.'
              : 'Reload this page to try again, or choose another game.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button type="button" className="min-h-11 rounded-lg bg-amber-300 px-4 font-semibold text-slate-950"
              onClick={this.props.onReload}>Reload page</button>
            <Link to="/games" replace className="inline-flex min-h-11 items-center rounded-lg border border-slate-500 px-4">
              Back to Games
            </Link>
          </div>
        </section>
      </main>
    );
  }
}

export default function RouteLoadBoundary({ children, onReload = () => window.location.reload() }) {
  const location = useLocation();
  return (
    <ScreenBoundary screen={location.key} onReload={onReload}>
      {children}
    </ScreenBoundary>
  );
}
