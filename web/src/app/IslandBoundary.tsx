import { Component, type ReactNode } from 'react'

export class IslandBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="scene-status" role="status">
          <p>3D 섬을 표시할 수 없어요.</p>
          <p>WebGL 2 지원과 브라우저 그래픽 가속 설정을 확인해 주세요.</p>
          <button type="button" onClick={() => window.location.reload()}>다시 불러오기</button>
        </div>
      )
    }

    return this.props.children
  }
}
