import { Component, type ErrorInfo, type ReactNode } from 'react';
import { parseFriendlyError } from '../lib/firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: parseFriendlyError(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled application error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-[#F7F5F0] text-[#141311] flex items-center justify-center px-6">
          <div className="max-w-md w-full border border-[#DFD9CE] bg-[#FCFBF8] p-8">
            <p className="text-xs tracking-[0.14em] uppercase text-[#8C3535] mb-3">
              Application Error
            </p>
            <h1 className="font-display text-3xl font-medium tracking-tight mb-3">
              Unable to load this view
            </h1>
            <p className="text-sm text-[#63605A] leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="w-full px-5 py-3 bg-[#141311] text-[#F7F5F0] text-sm font-medium hover:bg-[#2A2824] transition-colors cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
