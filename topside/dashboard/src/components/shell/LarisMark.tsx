import { MARK_SIZE, MARK_SVG } from "@/lib/mark";

/** The LARIS badge: the vehicle in side view on a navy circle. 36 px in the header. */
export function LarisMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${MARK_SIZE} ${MARK_SIZE}`}
      className={className}
      aria-hidden
      dangerouslySetInnerHTML={{ __html: MARK_SVG }}
    />
  );
}
