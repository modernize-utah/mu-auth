"use client";

import { useEffect, useRef } from "react";
import QRCode from "qrcode";

export function QrCode({ value }: { value: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    void QRCode.toCanvas(canvas, value, { margin: 1, width: 192 });
  }, [value]);

  return <canvas ref={canvasRef} role="img" aria-label="QR code for your authenticator app" className="rounded-md bg-white p-2" />;
}
