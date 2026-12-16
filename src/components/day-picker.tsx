import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { formatDateIST, parseDateIST, todayIST, yesterdayIST } from "@/lib/dates";

export function DayPicker({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const day = parseDateIST(value) ?? yesterdayIST();
  const today = formatDateIST(todayIST());
  const relative = value === today ? "Today" : value === formatDateIST(yesterdayIST()) ? "Yesterday" : "";
  const move = (offset: number) => onChange(formatDateIST(new Date(+day + offset * 86400000)));
  return (
    <div className="day-picker">
      <button aria-label="Previous day" onClick={() => move(-1)}><ChevronLeft size={18} /></button>
      <label>
        <CalendarDays size={17} />
        {relative && `${relative}, `}
        {day.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}
        <input type="date" aria-label="Report date" value={value} max={today}
          onClick={e => e.currentTarget.showPicker?.()}
          onChange={e => { if (e.target.value && e.target.value <= today) onChange(e.target.value); }} />
      </label>
      <button aria-label="Next day" disabled={value >= today} onClick={() => move(1)}><ChevronRight size={18} /></button>
    </div>
  );
}
