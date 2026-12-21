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
    <label className="flex flex-col gap-1 text-[13px] font-semibold text-[#34495E]">
      {label}
      <canvas
        ref={canvasRef}
        aria-label={label}
        width={280}
        height={96}
        className="block rounded-lg border border-[#D5DADF] bg-white"
        style={{ touchAction: "none" }}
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
