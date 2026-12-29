import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download } from 'lucide-react';

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  label?: string;
  downloadName?: string;
  showDownload?: boolean;
}

export function QrCodeCanvas({
  value,
  size = 216,
  label = 'QR Code',
  downloadName = 'qr-banking-code.png',
  showDownload = true,
}: QrCodeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderError, setRenderError] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;
    setRenderError(false);

    QRCode.toCanvas(
      canvas,
      value,
      {
        width: size,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#04261B',
          light: '#FFFFFF',
        },
      },
      (err) => {
        if (err) {
          console.error('QR render error:', err);
          setRenderError(true);
        }
      },
    );
  }, [value, size]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-xs">
        {renderError ? (
          <div
            style={{ width: size, height: size }}
            className="flex items-center justify-center text-xs text-slate-700 text-center p-4"
          >
            Unable to render QR image for this reference.
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            aria-label={label}
            className="block rounded-md"
          />
        )}
      </div>

      {showDownload && !renderError && (
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] hover:bg-blue-50 border border-[#CBD8E8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-blue-700" />
          Download PNG
        </button>
      )}
    </div>
  );
}
