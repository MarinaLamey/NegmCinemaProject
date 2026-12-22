import { memo } from "react";
import { GRID_COLUMNS, ROWS } from "./auditorium";

/**
 * The same auditorium as a flat seat map: screen at the top, row A nearest to it.
 * Every seat is a real button, so the whole feature works with a keyboard and
 * a screen reader, and on devices that can't draw the 3D view.
 */
export const SeatMap = memo(function SeatMap({ selectedId, onPick }: { selectedId: string | null; onPick: (id: string) => void }) {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <div aria-hidden="true" className="mx-auto mb-6 w-[78%]">
        <div className="h-3 rounded-[50%/100%_100%_0_0] border-t-4 border-bulb/80 shadow-[0_-6px_24px_rgb(242_193_78/0.35)]" />
        <p className="mt-1 text-center text-sm text-projector">Screen</p>
      </div>
      <ol className="space-y-1.5" aria-label="Seat map, front row first">
        {ROWS.map((row) => (
          <li key={row.letter} className="flex items-center gap-2">
            <span aria-hidden="true" className="w-4 text-center font-marquee text-sm font-bold text-projector">
              {row.letter}
            </span>
            <div
              role="group"
              aria-label={`Row ${row.letter}`}
              className="grid flex-1 gap-[3px] sm:gap-1"
              style={{ gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))` }}
            >
              {row.seats.map((s) => {
                const on = s.id === selectedId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onPick(s.id)}
                    aria-pressed={on}
                    aria-label={`Row ${s.row}, seat ${s.number}`}
                    title={`${s.row}${s.number}`}
                    style={{ gridColumnStart: s.column + 1 }}
                    className={`aspect-square rounded-t-[40%] rounded-b-sm transition-colors ${
                      on ? "bg-bulb shadow-[0_0_10px_var(--color-bulb)]" : "bg-[#8a111c] hover:bg-[#b8323f]"
                    }`}
                  />
                );
              })}
            </div>
            <span aria-hidden="true" className="w-4 text-center font-marquee text-sm font-bold text-projector">
              {row.letter}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
});
