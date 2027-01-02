import { Component } from 'react';
import { AlertCircle } from 'lucide-react';

/**
 * Error Boundary for Cart Items
 * 
 * Catches errors in individual cart item rendering to prevent
 * entire cart from breaking due to one corrupted item.
 */
class CartItemErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Cart item render error:', error, errorInfo);
    
    // Report to error tracking service if available
    if (window.reportError) {
      window.reportError(error, { context: 'CartItem', errorInfo });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 sm:p-6 flex items-center gap-3 bg-red-950/50 border border-red-400/70 text-red-100">
          <AlertCircle className="h-5 w-5 text-red-300 flex-shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <p className="text-sm font-medium text-ink">
              Unable to display this item
            </p>
            <p className="text-xs text-red-200 mt-1">
              There was an error loading this cart item. Please try removing it and adding it again.
            </p>
          </div>
          {this.props.onRemove && (
            <button
              type="button"
              onClick={this.props.onRemove}
              className="text-xs uppercase tracking-wider text-ink hover:text-chrome-bright underline cursor-pointer"
            >
              Remove
            </button>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}

export default CartItemErrorBoundary;
