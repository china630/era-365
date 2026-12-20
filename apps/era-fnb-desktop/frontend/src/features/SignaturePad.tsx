import { useRef, type PointerEvent } from "react";

export function SignaturePad({ label, onChange }: { label: string; onChange: (png: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  return (
    <label>
      {label}
      <canvas
        ref={canvasRef}
        aria-label={label}
        width={280}
        height={96}
        style={{ border: "1px solid #888", touchAction: "none", display: "block" }}
        onPointerDown={(event) => {
          drawing.current = true;
          const ctx = canvasRef.current?.getContext("2d");
          const at = point(event);
          ctx?.beginPath();
          ctx?.moveTo(at.x, at.y);
        }}
        onPointerMove={(event) => {
          if (!drawing.current) return;
          const ctx = canvasRef.current?.getContext("2d");
          const at = point(event);
          ctx?.lineTo(at.x, at.y);
          ctx?.stroke();
        }}
        onPointerUp={() => {
          drawing.current = false;
          const png = canvasRef.current?.toDataURL("image/png") ?? "";
          onChange(png);
        }}
      />
    </label>
  );
}
