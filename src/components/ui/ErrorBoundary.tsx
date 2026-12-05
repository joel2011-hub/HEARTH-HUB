import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F5F0] dark:bg-[#101412] p-6">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#171C19] border border-[#DFDDD4] dark:border-[#29322D] p-6 text-center">
            <div className="mx-auto mb-4 h-12 w-12 rounded-2xl bg-[#FCEAE8] dark:bg-[#381815] text-[#B83A2D] flex items-center justify-center">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-xl font-semibold text-[#151A17] dark:text-[#F1F2EE]">
              Something interrupted HomeBase
            </h1>
            <p className="mt-2 text-sm text-[#5A635E] dark:text-[#9BA49E] break-words">
              {this.state.message}
            </p>
            <div className="mt-6 flex justify-center">
              <Button onClick={() => window.location.reload()}>Reload Application</Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
