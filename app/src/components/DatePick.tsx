import DateTimePicker from "@react-native-community/datetimepicker";
import { Platform } from "react-native";

/** Native date + time picker. Web gets DatePick.web.tsx. */
export function DatePick({ value, onChange, onClose }: { value: Date; onChange: (d: Date) => void; onClose: () => void }) {
  return <DateTimePicker value={value} mode="datetime" minimumDate={new Date()} onChange={(_e, d) => { if (Platform.OS !== "ios") onClose(); if (d) onChange(d); }} />;
}
