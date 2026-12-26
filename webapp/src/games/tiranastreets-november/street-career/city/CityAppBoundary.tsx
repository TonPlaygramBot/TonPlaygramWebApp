import {Component, lazy, Suspense, useState, type Attributes, type ComponentType, type PropsWithRef, type ReactNode} from 'react';

// React.lazy remembers rejected imports. Build a fresh lazy component each
// time the boundary remounts its child, never on a 10 Hz HUD refresh.
export function retryableApp<P extends object>(load:()=>Promise<{default:ComponentType<P>}>) {
  return function CityApp({pending,...props}:P & {pending:ReactNode}) {
    // This component must own its Suspense boundary so React keeps the same
    // lazy loader through the first suspension, including HUD re-renders.
    const [App] = useState(()=>lazy(load));
    return <Suspense fallback={pending}><App {...props as PropsWithRef<P> & Attributes}/></Suspense>;
  };
}

type Props = {
  children:ReactNode;
  name:string;
  onBack:()=>void;
  backLabel?:string;
  inline?:boolean;
  docked?:boolean;
};

// Keep a failing phone panel inside Career. Its parent owns the paused
// simulation, active account, checkpoint and renderer throughout the retry.
export class CityAppBoundary extends Component<Props, {failed:boolean}> {
  state = {failed:false};
  static getDerivedStateFromError() { return {failed:true}; }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.docked) return null;
    const {name, inline, onBack, backLabel} = this.props;
    return <section className={inline ? 'tsc-app-recovery' : 'tsc-app-recovery tsc-loading'} role="alert">
      <p>{name} couldn’t open. Your city is still here.</p>
      <button type="button" onClick={()=>this.setState({failed:false})}>Retry</button>
      <button type="button" onClick={onBack}>{backLabel ?? 'Back to city'}</button>
    </section>;
  }
}
