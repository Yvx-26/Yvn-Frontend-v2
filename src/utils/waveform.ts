export interface WaveformStatistics {
  pointCount: number
  min: number
  max: number
  peakAbs: number
  completeness: number
}

// 原始字节按有符号八位数显示，使界面统计值与波形纵轴一致。
export function toSignedSample(value: number) {
  return value > 127 ? value - 256 : value
}

// 在一次遍历中取极值和绝对峰值，并按标准帧的采样点数计算完整率。
export function waveformStatistics(samples: number[]): WaveformStatistics {
  if (samples.length === 0) {
    return { pointCount: 0, min: 0, max: 0, peakAbs: 0, completeness: 0 }
  }

  let min = 127
  let max = -128
  for (const raw of samples) {
    const value = toSignedSample(raw)
    if (value < min) min = value
    if (value > max) max = value
  }

  return {
    pointCount: samples.length,
    min,
    max,
    peakAbs: Math.max(Math.abs(min), Math.abs(max)),
    completeness: Math.min(100, Math.round((samples.length / 4000) * 100)),
  }
}
