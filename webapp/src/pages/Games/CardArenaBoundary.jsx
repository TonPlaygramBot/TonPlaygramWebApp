import { Component } from 'react';
import SceneStartupError from '../../components/SceneStartupError.jsx';

// Dispose the table and its controls on both synchronous WebGL failures and
// rejected async scene builds. The route still owns lobby navigation.
export default class CardArenaBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  onSceneError = () => this.setState({ failed: true });

  render() {
    const { Arena, search, onLobby } = this.props;
    return this.state.failed
      ? <SceneStartupError onReload={() => window.location.reload()} onLobby={onLobby} />
      : <Arena search={search} onSceneError={this.onSceneError} />;
  }
}
