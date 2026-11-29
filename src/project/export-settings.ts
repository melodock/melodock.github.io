export const exportRates = [44100, 48000] as const
export const mp3Bitrates = [128, 192, 256, 320] as const

type ExportRate = (typeof exportRates)[number]
export type AudioExportSettings =
  | { format: 'wav'; rate: ExportRate; depth: 16 | 24 }
  | { format: 'mp3'; rate: ExportRate; bitrate: (typeof mp3Bitrates)[number] }

export type ExportSettings = AudioExportSettings | { format: 'mid' }
