import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'حدث خطأ غير متوقع في التطبيق.' };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0C10] text-[#F5F2EB] flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-lg border border-[#262A36] bg-[#12141B] p-8 space-y-4">
            <h2 className="font-display text-2xl font-bold text-[#D4A853]">
              تعذر تحميل هذا القسم
            </h2>
            <p className="text-sm text-[#A9A295] leading-relaxed">
              حدث خطأ تقني أثناء معالجة البيانات. يمكنك إعادة تحديث الصفحة أو العودة للرئيسية.
            </p>
            <p className="text-xs font-mono text-red-300/90 bg-[#0B0C10] p-3 rounded border border-[#262A36] overflow-x-auto">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/';
              }}
              className="px-5 py-2.5 rounded-lg bg-[#D4A853] text-[#0B0C10] text-sm font-semibold cursor-pointer"
            >
              العودة إلى الرئيسية
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
