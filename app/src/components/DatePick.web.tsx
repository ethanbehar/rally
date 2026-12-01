import { createElement } from "react";

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/** The browser's own date + time field. */
export function DatePick({ value, onChange }: { value: Date; onChange: (d: Date) => void; onClose: () => void }) {
  return createElement("input", {
    type: "datetime-local", value: local(value), min: local(new Date()),
    onChange: (e: { target: { value: string } }) => { const d = new Date(e.target.value); if (!isNaN(d.getTime())) onChange(d); },
    style: { height: 46, borderRadius: 12, border: "1px solid #E5C9C2", padding: "0 12px", fontSize: 16, fontFamily: "inherit", background: "transparent", color: "inherit" },
  });
}
