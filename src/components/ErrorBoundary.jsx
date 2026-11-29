import { Component } from 'react';

/* A crash on one screen must never leave a blank page. Going to another page (or Reload) recovers. */
export default class ErrorBoundary extends Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error(err); }
  reset = () => { if (this.state.err) this.setState({ err: null }); };
  componentDidMount() { addEventListener('hashchange', this.reset); }
  componentWillUnmount() { removeEventListener('hashchange', this.reset); }
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="lgn"><div className="c" style={{ maxWidth: 480, margin: 'auto', textAlign: 'center' }}>
      <h2>Something went wrong</h2><p className="mu" style={{ margin: '8px 0 16px' }}>Your saved data is safe. Reload the app to continue.</p>
      <button type="button" className="btn" onClick={() => location.reload()}>Reload</button></div></div>;
  }
}
