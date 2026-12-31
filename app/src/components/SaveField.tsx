// A text box that saves when you leave it (or press done). `onEndEditing` only exists in the native app: on the web it
// never fired, so what you typed looked kept and wasn't. This one saves on blur everywhere, once per change, and also
// if the page or sheet closes while you're still in it.
import { useEffect, useRef, useState } from "react";
import { TextInput, type TextInputProps } from "react-native";

export function SaveField({ value, onSave, ...rest }: Omit<TextInputProps, "value" | "defaultValue" | "onChangeText" | "onBlur"> & { value: string; onSave: (text: string) => void }) {
  const [t, setT] = useState(value);
  const now = useRef({ t: value, saved: value, onSave });
  now.current.onSave = onSave;
  // a new value from the server (a handle that was cleaned up) replaces what's shown, unless you're mid-word
  useEffect(() => { const n = now.current; if (n.t === n.saved) { n.t = value; setT(value); } n.saved = value; }, [value]);
  const save = () => { const n = now.current, x = n.t.trim(); if (x !== n.saved.trim()) { n.saved = n.t; n.onSave(x); } };
  useEffect(() => () => save(), []);   // eslint-disable-line react-hooks/exhaustive-deps
  return <TextInput {...rest} value={t} onChangeText={(x) => { now.current.t = x; setT(x); }} onBlur={save} />;
}
