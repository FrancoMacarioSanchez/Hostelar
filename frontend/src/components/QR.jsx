import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

export default function QR({ text, size = 240, className = '' }) {
  const [src, setSrc] = useState('')
  useEffect(() => { QRCode.toDataURL(text, { width: size * 2, margin: 1, errorCorrectionLevel: 'M' }).then(setSrc) }, [text, size])
  return src ? <img src={src} width={size} height={size} alt="Código QR" className={`bg-white p-2 rounded-app ${className}`} /> : <div style={{ width: size, height: size }} />
}
