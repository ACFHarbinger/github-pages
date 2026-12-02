'use client';

import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface SceneErrorBoundaryProps {
  onError: (error: Error) => void;
  children: ReactNode;
}

/**
 * Catches errors thrown while creating or rendering a `<Canvas>`
 * (react-three-fiber 8 rethrows scene errors into the parent tree) and hands
 * them to `SceneShell`, which swaps in the static fallback. LIGHT.
 */
export class SceneErrorBoundary extends Component<SceneErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (process.env.NODE_ENV !== 'production') console.warn('[SceneShell] 3D view failed; showing fallback.', error, info.componentStack);
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
