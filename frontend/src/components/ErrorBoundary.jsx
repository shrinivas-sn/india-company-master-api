import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container main-content">
          <div className="card">
            <h1>View failed to render</h1>
            <p>{this.state.message}</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
