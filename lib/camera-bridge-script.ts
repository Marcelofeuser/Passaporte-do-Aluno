/**
 * Gera o programa ponte (Python + OpenCV) pronto para conectar câmeras IP (RTSP/ONVIF),
 * webcams USB ou totens de portaria ao webhook do Passaporte do Aluno (/api/access/webhook).
 */
export function buildCameraAgentScript(options: {
  webhookUrl?: string
  deviceKey?: string
  cameraSource?: string
  mode?: 'AUTO' | 'ENTRADA' | 'SAIDA'
} = {}): string {
  const webhookUrl = options.webhookUrl?.trim() || 'https://SEU-DOMINIO.vercel.app/api/access/webhook'
  const deviceKey = options.deviceKey?.trim() || 'COLE_SUA_DEVICE_KEY_AQUI'
  const cameraSource = options.cameraSource?.trim() || '0'
  const mode = options.mode ?? 'AUTO'

  return `#!/usr/bin/env python3
"""
Passaporte do Aluno — Programa de Conexao com Cameras (Portaria)
================================================================
Conecta cameras IP (RTSP — Intelbras, Hikvision, Dahua, ONVIF) ou webcams USB,
le automaticamente o QR Code da carteirinha do aluno e registra ENTRADA/SAIDA
no sistema via webhook autenticado.

Instalacao rapida:
    pip install opencv-python requests

Execucao:
    python passaporte-camera-agent.py
    python passaporte-camera-agent.py --source "rtsp://admin:senha@192.168.1.50:554/cam/realmonitor?channel=1&subtype=0" --mode AUTO
"""

import argparse
import os
import re
import sys
import time
from datetime import datetime

try:
    import cv2
    import requests
except ImportError:
    print("Dependencias ausentes. Instale com: pip install opencv-python requests")
    sys.exit(1)

DEFAULT_WEBHOOK_URL = os.getenv("PASSAPORTE_WEBHOOK_URL", ${JSON.stringify(webhookUrl)})
DEFAULT_DEVICE_KEY = os.getenv("PASSAPORTE_DEVICE_KEY", ${JSON.stringify(deviceKey)})
DEFAULT_CAMERA_SOURCE = os.getenv("PASSAPORTE_CAMERA_SOURCE", ${JSON.stringify(cameraSource)})
DEFAULT_MODE = os.getenv("PASSAPORTE_ACCESS_MODE", ${JSON.stringify(mode)})
TOKEN_RE = re.compile(r"[?&]token=([A-Za-z0-9_-]{16,})")


def extract_token(raw_value: str) -> str:
    cleaned = raw_value.strip()
    match = TOKEN_RE.search(cleaned)
    return match.group(1) if match else cleaned


def parse_source(source: str):
    return int(source) if source.isdigit() else source


def log(message: str) -> None:
    now = datetime.now().strftime("%H:%M:%S")
    print(f"[{now}] {message}", flush=True)


def send_access_event(webhook_url: str, device_key: str, token: str, mode: str) -> None:
    payload = {
        "deviceKey": device_key,
        "identifier": token,
        "method": "QR_CAMERA",
        "type": mode,
    }
    try:
        response = requests.post(webhook_url, json=payload, timeout=8)
        data = response.json() if response.headers.get("content-type", "").startswith("application/json") else {}
        if response.ok and data.get("ok"):
            if data.get("duplicate"):
                log(f"Leitura ignorada (ja registrada recentemente): {data.get('student', 'Aluno')}")
            else:
                log(f"OK | {data.get('type', mode)} registrada: {data.get('student', 'Aluno')}")
        else:
            log(f"RECUSADO ({response.status_code}): {data.get('error', response.text)}")
    except Exception as exc:
        log(f"ERRO de rede ao enviar para webhook: {exc}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Agente de camera para registro de entrada e saida (Passaporte do Aluno)")
    parser.add_argument("--url", default=DEFAULT_WEBHOOK_URL, help="URL do webhook /api/access/webhook")
    parser.add_argument("--key", default=DEFAULT_DEVICE_KEY, help="Chave secreta (deviceKey) gerada na aba Carteirinhas/Portaria")
    parser.add_argument("--source", default=DEFAULT_CAMERA_SOURCE, help="Indice da webcam (0, 1) ou URL RTSP da camera IP")
    parser.add_argument("--mode", choices=["AUTO", "ENTRADA", "SAIDA"], default=DEFAULT_MODE, help="Modo de registro")
    parser.add_argument("--cooldown", type=float, default=5.0, help="Intervalo minimo em segundos para reler o mesmo QR")
    parser.add_argument("--headless", action="store_true", help="Executa sem abrir janela de video (ideal para servidor/Raspberry Pi)")
    args = parser.parse_args()

    if not args.key or args.key == "COLE_SUA_DEVICE_KEY_AQUI":
        log("AVISO: Informe a deviceKey gerada no sistema usando --key ou PASSAPORTE_DEVICE_KEY.")

    source = parse_source(str(args.source))
    detector = cv2.QRCodeDetector()
    last_seen: dict[str, float] = {}

    log(f"Iniciando agente de portaria | Fonte: {args.source} | Modo: {args.mode}")
    log(f"Webhook: {args.url}")

    while True:
        cap = cv2.VideoCapture(source)
        if not cap.isOpened():
            log("Nao foi possivel conectar a camera. Tentando novamente em 5s...")
            time.sleep(5)
            continue

        log("Camera conectada com sucesso. Aguardando carteirinhas QR Code...")
        try:
            while True:
                ok, frame = cap.read()
                if not ok or frame is None:
                    log("Conexao com a camera perdida. Reconectando...")
                    break

                decoded_text, points, _ = detector.detectAndDecode(frame)
                if decoded_text:
                    token = extract_token(decoded_text)
                    now = time.monotonic()
                    if len(token) >= 16 and now - last_seen.get(token, 0.0) >= args.cooldown:
                        last_seen[token] = now
                        send_access_event(args.url, args.key, token, args.mode)

                    if not args.headless and points is not None:
                        pts = points.astype(int).reshape((-1, 1, 2))
                        cv2.polylines(frame, [pts], True, (16, 185, 129), 3)

                if not args.headless:
                    cv2.imshow("Passaporte do Aluno - Camera da Portaria (Q para sair)", frame)
                    if cv2.waitKey(1) & 0xFF == ord("q"):
                        cap.release()
                        cv2.destroyAllWindows()
                        log("Encerrado pelo operador.")
                        return
                else:
                    time.sleep(0.1)
        except KeyboardInterrupt:
            log("Encerrado por interrupcao (Ctrl+C).")
            cap.release()
            if not args.headless:
                cv2.destroyAllWindows()
            return
        finally:
            cap.release()

        time.sleep(2)


if __name__ == "__main__":
    main()
`
}
