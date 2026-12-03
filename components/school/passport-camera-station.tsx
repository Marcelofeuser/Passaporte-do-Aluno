'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  Download,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Terminal,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { createAccessDevice } from '@/app/actions/access'
import {
  recordPassportCameraAccess,
  type CameraAccessMode,
  type CameraAccessResult,
} from '@/app/actions/passport-verify'
import { ActionForm } from '@/components/school/action-form'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, RoleStamp } from '@/components/ui/card'
import { Field, Input, Select } from '@/components/ui/field'
import { buildCameraAgentScript } from '@/lib/camera-bridge-script'
import { cn } from '@/lib/utils'

export type StationDevice = {
  id: string
  name: string
  location: string | null
  isActive: boolean
  lastSeenAt: string | null
}

export type StationLogItem = {
  id: string
  studentName: string
  type: string
  method: string
  deviceName: string | null
  occurredAt: string
}

type Props = {
  canManage: boolean
  devices: StationDevice[]
  initialLogs: StationLogItem[]
  presentCount: number
}

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>
}

const MODE_LABEL: Record<CameraAccessMode, string> = {
  AUTO: 'Automático (Entrada ↔ Saída)',
  ENTRADA: 'Somente Entrada',
  SAIDA: 'Somente Saída',
}

const METHOD_LABEL: Record<string, string> = {
  QR_CAMERA: 'Câmera / QR Code',
  NFC: 'NFC',
  FACIAL: 'Biometria facial',
  MANUAL: 'Manual',
}

function formatTimeBr(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso))
}

function playBeep(kind: 'ok' | 'warn' | 'error') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = kind === 'ok' ? 880 : kind === 'warn' ? 520 : 280
    osc.type = 'sine'
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16)
    osc.start()
    osc.stop(ctx.currentTime + 0.16)
  } catch {
    // Áudio bloqueado ou indisponível no navegador.
  }
}

export function PassportCameraStation({ canManage, devices, initialLogs, presentCount }: Props) {
  const [tab, setTab] = useState<'live' | 'bridge'>('live')
  const [mode, setMode] = useState<CameraAccessMode>('AUTO')
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(devices[0]?.id ?? '')
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])
  const [selectedCameraId, setSelectedCameraId] = useState<string>('')
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [busy, setBusy] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const [lastResult, setLastResult] = useState<CameraAccessResult | null>(null)
  const [logs, setLogs] = useState<StationLogItem[]>(initialLogs)
  const [presentNow, setPresentNow] = useState(presentCount)

  // Configurador do programa ponte para câmeras IP (RTSP/CFTV)
  const [origin, setOrigin] = useState('')
  const [bridgeSource, setBridgeSource] = useState('rtsp://admin:senha@192.168.1.50:554/cam/realmonitor?channel=1&subtype=0')
  const [bridgeKey, setBridgeKey] = useState('')
  const [bridgeMode, setBridgeMode] = useState<CameraAccessMode>('AUTO')
  const [copiedCmd, setCopiedCmd] = useState(false)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const processingRef = useRef(false)
  const lastReadRef = useRef<{ token: string; at: number } | null>(null)

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const refreshCameraList = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    try {
      const list = await navigator.mediaDevices.enumerateDevices()
      const videoInputs = list.filter((d) => d.kind === 'videoinput')
      setCameras(videoInputs)
      setSelectedCameraId((prev) => prev || videoInputs[0]?.deviceId || '')
    } catch {
      // Sem permissão ainda — será atualizada após iniciar o vídeo.
    }
  }, [])

  useEffect(() => {
    void refreshCameraList()
  }, [refreshCameraList])

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop()
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  useEffect(() => {
    return () => stopCamera()
  }, [stopCamera])

  const submitScannedToken = useCallback(
    async (rawCode: string, sourceLabel?: string) => {
      const cleaned = rawCode.trim()
      if (!cleaned || processingRef.current) return

      const now = Date.now()
      if (lastReadRef.current && lastReadRef.current.token === cleaned && now - lastReadRef.current.at < 4_000) {
        return
      }
      lastReadRef.current = { token: cleaned, at: now }
      processingRef.current = true
      setBusy(true)

      try {
        const activeCameraLabel =
          sourceLabel ||
          cameras.find((c) => c.deviceId === selectedCameraId)?.label ||
          'Câmera do navegador'
        const res = await recordPassportCameraAccess({
          token: cleaned,
          mode,
          deviceId: selectedDeviceId || undefined,
          cameraLabel: activeCameraLabel,
        })
        setLastResult(res)

        if (soundEnabled) {
          if (res.status === 'RECORDED') playBeep('ok')
          else if (res.status === 'DUPLICATE') playBeep('warn')
          else playBeep('error')
        }

        if (res.status === 'RECORDED' && res.studentName && res.type && res.occurredAt) {
          const deviceName = devices.find((d) => d.id === selectedDeviceId)?.name ?? null
          setLogs((prev) => [
            {
              id: `live-${Date.now()}`,
              studentName: res.studentName!,
              type: res.type!,
              method: 'QR_CAMERA',
              deviceName,
              occurredAt: res.occurredAt!,
            },
            ...prev.slice(0, 29),
          ])
          setPresentNow((count) => (res.type === 'ENTRADA' ? count + 1 : Math.max(0, count - 1)))
        }
      } finally {
        processingRef.current = false
        setBusy(false)
      }
    },
    [cameras, devices, mode, selectedCameraId, selectedDeviceId, soundEnabled],
  )

  const startCamera = useCallback(
    async (overrideDeviceId?: string) => {
      setCameraError(null)
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Este navegador não suporta acesso à câmera (use HTTPS ou navegador atualizado).')
        return
      }
      stopCamera()
      try {
        const targetId = overrideDeviceId ?? selectedCameraId
        const constraints: MediaStreamConstraints = {
          audio: false,
          video: targetId
            ? { deviceId: { exact: targetId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        }
        const stream = await navigator.mediaDevices.getUserMedia(constraints)
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }
        setCameraActive(true)
        await refreshCameraList()
      } catch (err) {
        const name = err instanceof Error ? err.name : ''
        if (name === 'NotAllowedError') {
          setCameraError('Permissão da câmera negada. Libere o acesso à câmera no ícone de cadeado do navegador.')
        } else if (name === 'NotFoundError') {
          setCameraError('Nenhuma câmera encontrada neste dispositivo. Conecte uma webcam USB ou use o leitor manual abaixo.')
        } else {
          setCameraError('Não foi possível iniciar a câmera selecionada. Verifique se ela não está em uso por outro programa.')
        }
      }
    },
    [refreshCameraList, selectedCameraId, stopCamera],
  )

  // Loop de leitura contínua de QR Code quando a câmera está ligada.
  useEffect(() => {
    if (!cameraActive) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    const BarcodeDetectorCtor = (
      window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike }
    ).BarcodeDetector
    let detector: BarcodeDetectorLike | null = null
    if (BarcodeDetectorCtor) {
      try {
        detector = new BarcodeDetectorCtor({ formats: ['qr_code'] })
      } catch {
        detector = null
      }
    }

    const scanFrame = async () => {
      if (cancelled) return
      const video = videoRef.current
      if (video && video.readyState >= 2 && video.videoWidth > 0 && !processingRef.current) {
        let decoded: string | null = null
        if (detector) {
          try {
            const barcodes = await detector.detect(video)
            decoded = barcodes[0]?.rawValue ?? null
          } catch {
            detector = null
          }
        }
        if (!decoded && canvasRef.current) {
          const canvas = canvasRef.current
          const width = Math.min(video.videoWidth, 640)
          const height = Math.round((video.videoHeight / video.videoWidth) * width)
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width
            canvas.height = height
          }
          const ctx = canvas.getContext('2d', { willReadFrequently: true })
          if (ctx) {
            ctx.drawImage(video, 0, 0, width, height)
            const imageData = ctx.getImageData(0, 0, width, height)
            const result = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'dontInvert',
            })
            decoded = result?.data ?? null
          }
        }
        if (decoded) {
          await submitScannedToken(decoded)
        }
      }
      if (!cancelled) {
        timer = setTimeout(() => void scanFrame(), 220)
      }
    }

    timer = setTimeout(() => void scanFrame(), 250)
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [cameraActive, submitScannedToken])

  const webhookUrl = `${origin || 'https://SEU-DOMINIO.vercel.app'}/api/access/webhook`
  const runCommand = `pip install opencv-python requests && python passaporte-camera-agent.py --url "${webhookUrl}" --key "${bridgeKey || 'SUA_DEVICE_KEY'}" --source "${bridgeSource || '0'}" --mode ${bridgeMode}`

  function downloadAgentScript() {
    const script = buildCameraAgentScript({
      webhookUrl,
      deviceKey: bridgeKey || undefined,
      cameraSource: bridgeSource || '0',
      mode: bridgeMode,
    })
    const blob = new Blob([script], { type: 'text/x-python;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'passaporte-camera-agent.py'
    link.click()
    URL.revokeObjectURL(url)
  }

  async function copyRunCommand() {
    try {
      await navigator.clipboard.writeText(runCommand)
      setCopiedCmd(true)
      setTimeout(() => setCopiedCmd(false), 2500)
    } catch {
      // Clipboard indisponível.
    }
  }

  const resultTone =
    lastResult?.status === 'RECORDED'
      ? lastResult.type === 'ENTRADA'
        ? 'border-primary/40 bg-primary/10 text-primary'
        : 'border-border bg-accent text-accent-foreground'
      : lastResult?.status === 'DUPLICATE'
        ? 'border-border bg-muted text-foreground'
        : 'border-destructive/40 bg-destructive/10 text-destructive'

  return (
    <Card>
      <CardHeader
        title="Central de Câmeras — Registro de Entrada e Saída"
        description="Conecte webcams, câmeras USB/celular ou câmeras IP (RTSP/CFTV) para ler o QR Code das carteirinhas e registrar presença na portaria automaticamente."
        action={
          <div className="flex items-center gap-2">
            <RoleStamp>{presentNow} na escola</RoleStamp>
          </div>
        }
      />

      {/* Seletor de modo da estação */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-5 py-3">
        <button
          type="button"
          onClick={() => setTab('live')}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors',
            tab === 'live'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          <Camera className="size-4" aria-hidden="true" />
          Câmera ao vivo (Web / USB / Leitor QR)
        </button>
        <button
          type="button"
          onClick={() => setTab('bridge')}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors',
            tab === 'bridge'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          <Terminal className="size-4" aria-hidden="true" />
          Conectar Câmeras IP / CFTV (Programa Ponte)
        </button>
      </div>

      {tab === 'live' ? (
        <div className="grid gap-6 p-5 lg:grid-cols-12">
          {/* Coluna esquerda: Câmera + controles */}
          <div className="space-y-4 lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Modo de registro" htmlFor="camera-access-mode">
                <Select
                  id="camera-access-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as CameraAccessMode)}
                >
                  {(Object.keys(MODE_LABEL) as CameraAccessMode[]).map((m) => (
                    <option key={m} value={m}>
                      {MODE_LABEL[m]}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Câmera / Portão vinculado (opcional)" htmlFor="camera-device-select">
                <Select
                  id="camera-device-select"
                  value={selectedDeviceId}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                >
                  <option value="">Estação da secretaria (sem dispositivo)</option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                      {d.location ? ` · ${d.location}` : ''}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {cameras.length > 0 ? (
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Field label="Dispositivo de vídeo conectado" htmlFor="video-input-select">
                    <Select
                      id="video-input-select"
                      value={selectedCameraId}
                      onChange={(e) => {
                        const nextId = e.target.value
                        setSelectedCameraId(nextId)
                        if (cameraActive) void startCamera(nextId)
                      }}
                    >
                      {cameras.map((cam, index) => (
                        <option key={cam.deviceId || index} value={cam.deviceId}>
                          {cam.label || `Câmera ${index + 1}`}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => void refreshCameraList()}>
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  Detectar
                </Button>
              </div>
            ) : null}

            {/* Janela de vídeo ao vivo */}
            <div className="relative overflow-hidden rounded-xl border border-border bg-black/95 aspect-video">
              <video ref={videoRef} playsInline muted className="size-full object-cover" />
              <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

              {cameraActive ? (
                <>
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="size-48 rounded-2xl border-2 border-primary/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.32)] sm:size-56" />
                  </div>
                  <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-black/75 px-3 py-1 text-xs font-semibold text-white">
                    <span className="size-2 animate-pulse rounded-full bg-emerald-400" />
                    {busy ? 'Registrando passagem…' : `AO VIVO · ${MODE_LABEL[mode]}`}
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-white/80">
                  <QrCode className="size-10 text-white/50" aria-hidden="true" />
                  <p className="text-sm font-semibold">Câmera pronta para conectar</p>
                  <p className="max-w-sm text-xs text-white/60">
                    Clique em “Ligar câmera” e aponte o QR Code da carteirinha do aluno para registrar entrada ou saída automaticamente.
                  </p>
                </div>
              )}
            </div>

            {cameraError ? (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{cameraError}</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              {canManage ? (
                cameraActive ? (
                  <Button type="button" variant="destructive" onClick={stopCamera}>
                    <CameraOff className="size-4" aria-hidden="true" />
                    Parar câmera
                  </Button>
                ) : (
                  <Button type="button" onClick={() => void startCamera()}>
                    <Camera className="size-4" aria-hidden="true" />
                    Ligar câmera
                  </Button>
                )
              ) : (
                <p className="text-xs text-muted-foreground">Apenas administração e coordenação podem registrar passagens.</p>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSoundEnabled((prev) => !prev)}
                aria-pressed={soundEnabled}
              >
                {soundEnabled ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}
                {soundEnabled ? 'Som ligado' : 'Som desligado'}
              </Button>
            </div>

            {/* Entrada por leitor USB de QR Code ou código colado */}
            {canManage ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!manualCode.trim()) return
                  const toSend = manualCode
                  setManualCode('')
                  void submitScannedToken(toSend, 'Leitor USB / digitação')
                }}
                className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3 sm:flex-row sm:items-end"
              >
                <div className="flex-1">
                  <Field
                    label="Leitor QR USB (pistola/totem) ou código da carteirinha"
                    htmlFor="manual-qr-input"
                  >
                    <Input
                      id="manual-qr-input"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value)}
                      placeholder="Bipe o QR Code no leitor USB ou cole a URL/token e pressione Enter"
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </Field>
                </div>
                <Button type="submit" variant="outline" disabled={busy || !manualCode.trim()}>
                  {busy ? 'Registrando…' : 'Registrar'}
                </Button>
              </form>
            ) : null}
          </div>

          {/* Coluna direita: Última leitura + feed em tempo real */}
          <div className="space-y-4 lg:col-span-5">
            {lastResult ? (
              <div role="status" className={cn('rounded-xl border p-4 text-sm', resultTone)}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">
                    {lastResult.status === 'RECORDED'
                      ? lastResult.type === 'ENTRADA'
                        ? 'ENTRADA REGISTRADA'
                        : 'SAÍDA REGISTRADA'
                      : lastResult.status === 'DUPLICATE'
                        ? 'JÁ REGISTRADO RECENTEMENTE'
                        : lastResult.status === 'REVOKED'
                          ? 'CARTEIRINHA REVOGADA'
                          : 'LEITURA NÃO RECONHECIDA'}
                  </span>
                  {lastResult.occurredAt ? (
                    <span className="font-mono text-xs tabular-nums">{formatTimeBr(lastResult.occurredAt)}</span>
                  ) : null}
                </div>
                {lastResult.studentName ? (
                  <p className="mt-1.5 text-base font-bold">{lastResult.studentName}</p>
                ) : null}
                <p className="mt-0.5 text-xs opacity-90">
                  {[
                    lastResult.registrationCode ? `Matrícula ${lastResult.registrationCode}` : null,
                    lastResult.className ? `Turma ${lastResult.className}` : null,
                    typeof lastResult.notifiedGuardians === 'number' && lastResult.notifiedGuardians > 0
                      ? `${lastResult.notifiedGuardians} responsável(is) notificado(s)`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || lastResult.message}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground">
                <p className="font-semibold text-foreground">Aguardando primeira leitura</p>
                <p className="mt-1 text-xs">
                  Cada carteirinha lida pela câmera valida o passaporte, registra Entrada/Saída em tempo real e notifica automaticamente os responsáveis.
                </p>
              </div>
            )}

            <div className="rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <UserCheck className="size-4 text-primary" aria-hidden="true" />
                  <h3 className="text-sm font-semibold">Passagens de hoje</h3>
                </div>
                <span className="text-xs text-muted-foreground">{logs.length} registro(s)</span>
              </div>
              {logs.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                  Nenhuma entrada ou saída registrada hoje ainda.
                </p>
              ) : (
                <ul className="max-h-80 divide-y divide-border overflow-y-auto">
                  {logs.map((log) => (
                    <li key={log.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[11px] font-bold',
                              log.type === 'ENTRADA'
                                ? 'bg-primary/10 text-primary'
                                : 'bg-accent text-accent-foreground',
                            )}
                          >
                            {log.type}
                          </span>
                          <span className="truncate font-medium">{log.studentName}</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {METHOD_LABEL[log.method] ?? log.method}
                          {log.deviceName ? ` · ${log.deviceName}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                        {formatTimeBr(log.occurredAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Aba 2: Conectar Câmeras IP / CFTV (Programa Ponte) */
        <div className="space-y-6 p-5">
          {canManage ? (
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <h3 className="text-sm font-semibold">1. Cadastrar câmera ou portão (gera a chave de conexão)</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Cada câmera IP, catraca ou computador da portaria recebe uma chave única (<code>deviceKey</code>) exibida uma única vez para autenticar no webhook.
              </p>
              <ActionForm
                action={createAccessDevice}
                submitLabel="Gerar chave da câmera"
                className="mt-3 sm:flex-row sm:items-end"
              >
                <Field label="Nome da câmera / portão" htmlFor="bridge-device-name">
                  <Input
                    id="bridge-device-name"
                    name="name"
                    required
                    maxLength={120}
                    placeholder="Ex.: Câmera IP — Portão Principal"
                  />
                </Field>
                <Field label="Local (opcional)" htmlFor="bridge-device-location">
                  <Input
                    id="bridge-device-location"
                    name="location"
                    maxLength={160}
                    placeholder="Ex.: Entrada Bloco A"
                  />
                </Field>
              </ActionForm>
            </div>
          ) : null}

          <div className="rounded-xl border border-border p-4 space-y-4">
            <div>
              <h3 className="text-sm font-semibold">2. Baixar e executar o Programa Ponte de Câmeras (RTSP / USB)</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Compatível com câmeras IP Intelbras, Hikvision, Dahua, ONVIF (URL <code>rtsp://...</code>) e webcams USB. Reconecta automaticamente se a rede oscilar.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="URL RTSP da câmera IP (ou 0 para webcam)" htmlFor="rtsp-source">
                <Input
                  id="rtsp-source"
                  value={bridgeSource}
                  onChange={(e) => setBridgeSource(e.target.value)}
                  placeholder="rtsp://usuario:senha@192.168.1.50:554/..."
                />
              </Field>
              <Field label="Chave da câmera (deviceKey)" htmlFor="bridge-key">
                <Input
                  id="bridge-key"
                  value={bridgeKey}
                  onChange={(e) => setBridgeKey(e.target.value)}
                  placeholder="Cole a chave gerada no passo 1"
                />
              </Field>
              <Field label="Modo da câmera" htmlFor="bridge-mode">
                <Select
                  id="bridge-mode"
                  value={bridgeMode}
                  onChange={(e) => setBridgeMode(e.target.value as CameraAccessMode)}
                >
                  {(Object.keys(MODE_LABEL) as CameraAccessMode[]).map((m) => (
                    <option key={m} value={m}>
                      {MODE_LABEL[m]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={downloadAgentScript}>
                <Download className="size-4" aria-hidden="true" />
                Baixar programa (passaporte-camera-agent.py)
              </Button>
              <Button type="button" variant="outline" onClick={() => void copyRunCommand()}>
                {copiedCmd ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                {copiedCmd ? 'Comando copiado!' : 'Copiar comando de execução'}
              </Button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">Comando pronto para rodar no computador da portaria (Python 3):</p>
              <pre className="overflow-x-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-xs leading-relaxed">
                {runCommand}
              </pre>
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-xs font-semibold text-muted-foreground">
                Integração direta via Webhook (câmeras com IA, Control iD, Hikvision, leitores NFC/Facial):
              </p>
              <pre className="overflow-x-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-xs leading-relaxed">
{`POST ${webhookUrl}
Content-Type: application/json

{
  "deviceKey": "${bridgeKey || 'SUA_DEVICE_KEY'}",
  "identifier": "TOKEN_DA_CARTEIRINHA_OU_UID_NFC_OU_ID_FACIAL",
  "method": "QR_CAMERA",   // "QR_CAMERA" | "NFC" | "FACIAL"
  "type": "${bridgeMode}"            // "AUTO" | "ENTRADA" | "SAIDA"
}`}
              </pre>
            </div>
          </div>

          {devices.length > 0 ? (
            <div className="rounded-xl border border-border">
              <div className="border-b border-border px-4 py-3">
                <h3 className="text-sm font-semibold">Câmeras e dispositivos cadastrados ({devices.length})</h3>
              </div>
              <ul className="divide-y divide-border">
                {devices.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <div>
                      <p className="font-semibold">{d.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {d.location ?? 'Sem local definido'} · {d.isActive ? 'Ativo' : 'Inativo'}
                      </p>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Última leitura: {d.lastSeenAt ? formatTimeBr(d.lastSeenAt) : 'nunca'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </Card>
  )
}
