export type Coordinate = [number, number]

// 只声明本项目实际调用的覆盖物、地图实例和 SDK 构造方法。
export interface AMapOverlay {
  on(eventName: string, handler: () => void): void
  setOptions(options: Record<string, unknown>): void
  hide(): void
  show(): void
}

export interface AMapMapInstance {
  on(eventName: string, handler: () => void): void
  off(eventName: string, handler: () => void): void
  lngLatToContainer(coordinate: Coordinate): { x: number; y: number }
  add(overlays: AMapOverlay | AMapOverlay[]): void
  destroy(): void
  remove(overlays: AMapOverlay | AMapOverlay[]): void
  setFeatures(features: string[]): void
  setFitView(overlays?: AMapOverlay[], immediately?: boolean, avoid?: number[]): void
  setMapStyle(style: string): void
  getPitch(): number
  getZoom(): number
  setPitch(pitch: number, immediately?: boolean): void
  setRotation(rotation: number, immediately?: boolean): void
  setStatus(status: { pitchEnable: boolean; rotateEnable: boolean }): void
  setZoomAndCenter(zoom: number, center: Coordinate): void
  zoomIn(): void
  zoomOut(): void
}

export interface AMapNamespace {
  createDefaultLayer(options: { opacity: number }): unknown
  Map: new (container: HTMLElement, options: Record<string, unknown>) => AMapMapInstance
  Circle: new (options: Record<string, unknown>) => AMapOverlay
  Polyline: new (options: Record<string, unknown>) => AMapOverlay
  Marker: new (options: Record<string, unknown>) => AMapOverlay
  Pixel: new (x: number, y: number) => unknown
  TileLayer: {
    Satellite: new (options?: Record<string, unknown>) => AMapOverlay
    RoadNet: new (options?: Record<string, unknown>) => AMapOverlay
  }
}

declare global {
  interface Window {
    AMap?: AMapNamespace
    __initializeCableFaultMap?: () => void
    _AMapSecurityConfig?: { securityJsCode?: string }
  }
}
