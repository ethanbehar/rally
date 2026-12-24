import React from "react";
import { pol, polished } from "@/lib/frost";
// "where?" with campus buildings suggested as you type, an optional room, and "+ how to find it".
import { useEffect, useRef, useState } from "react";
import { Animated } from "react-native";
import { onNudge, scrollToNode } from "@/lib/nudge";
import { Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { fonts, useColors, rad, fx } from "@/lib/theme";

// RPI's buildings the way students say them: short name, full name, other words people search by
const PLACES: [string, string, string][] = [
  ["DCC", "Darrin Communications Center", "darrin"], ["Union", "Rensselaer Union", "student union rpi union"], ["Folsom", "Folsom Library", "library"],
  ["EMPAC", "Experimental Media and Performing Arts Center", "concert hall theater"], ["Sage Labs", "Russell Sage Laboratory", "sage"], ["Amos Eaton", "Amos Eaton Hall", "eaton"],
  ["Lally", "Lally Hall", "business school"], ["Pittsburgh", "Pittsburgh Building", "pitt"], ["JEC", "Jonsson Engineering Center", "jonsson engineering"],
  ["JROWL", "Jonsson-Rowland Science Center", "rowland science"], ["Low Center", "Low Center for Industrial Innovation", "cii low"], ["CBIS", "Center for Biotechnology & Interdisciplinary Studies", "biotech"],
  ["Ricketts", "Ricketts Building", ""], ["Walker", "Walker Laboratory", "walker lab"], ["Carnegie", "Carnegie Building", ""], ["West Hall", "West Hall", ""],
  ["Troy Building", "Troy Building", ""], ["Greene", "Greene Building", "architecture"], ["Academy Hall", "Academy Hall", ""], ["VCC", "Voorhees Computing Center", "voorhees"],
  ["Mueller Center", "Mueller Fitness Center", "gym fitness"], ["’87 Gym", "Robison Pool & ’87 Gym", "87 gym robison pool"], ["ECAV", "East Campus Athletic Village", "east campus stadium"],
  ["Houston Field House", "Houston Field House", "hockey"], ["’86 Field", "’86 Field", "86 field"], ["the Quad", "Quadrangle residence hall", "quad"],
  ["BARH", "Burdett Avenue Residence Hall", "burdett"], ["Commons", "Commons Dining Hall", "dining"], ["Sage Dining", "Russell Sage Dining Hall", "dining hall"],
  ["Blitman", "Blitman Residence Commons", "blitman"], ["the Rathskeller", "Rathskeller in the Union", "rathskeller rats"],
];
const POPULAR = ["DCC", "Union", "Folsom", "EMPAC"];

export function suggestPlaces(q: string): [string, string][] {
  const s = q.trim().toLowerCase();
  const hits = !s ? PLACES.filter((p) => POPULAR.includes(p[0])) : PLACES.filter((p) => (p[0] + " " + p[1] + " " + p[2]).toLowerCase().includes(s) || p[0].toLowerCase().split(" ").some((w) => w.startsWith(s))).slice(0, 4);
  const exact = hits.some((h) => h[0].toLowerCase() === s);
  return exact ? [] : hits.map((h) => [h[0], h[1]]);
}

export type WhereVal = { place: string; dir: string };

/** The where row. `note` is the small line under it (e.g. "exact spot only shared once someone takes it"). */
export function WhereField({ value, onChange, note, online, onOnlineX, link, onLink, hint, dirLabel, dirHint, right, boxed }: { /** a small "where" label over a soft box, like the date and time boxes in the event form */ boxed?: boolean; /** a button at the end of the row (the event's "pin on the map") */ right?: React.ReactNode; /** the where box's placeholder */ hint?: string; /** what the second, optional line is called and suggests (a task keeps it private until someone takes it) */ dirLabel?: string; dirHint?: string; value: WhereVal; onChange: (v: WhereVal) => void; note?: string | null; online?: boolean; onOnlineX?: () => void; link?: string; onLink?: (v: string) => void }) {
  const c = useColors();
  const [focus, setFocus] = useState(false);
  const [dirOpen, setDirOpen] = useState(!!value.dir);
  const sugs = focus ? suggestPlaces(value.place) : [];
  const has = !!value.place.trim();
  // pressing post with no place brings you here: it flashes and takes the cursor
  const input = useRef<import("react").ComponentRef<typeof TextInput>>(null);
  const row = useRef<import("react").ComponentRef<typeof View>>(null);
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => onNudge("where", () => {
    scrollToNode(row.current);
    Animated.sequence([Animated.delay(120), Animated.timing(glow, { toValue: 1, duration: 300, useNativeDriver: false }), Animated.timing(glow, { toValue: 0, duration: 620, useNativeDriver: false })]).start();
    input.current?.focus();
  }), [glow]);
  return (
    <View style={{ paddingLeft: 16, paddingRight: boxed ? 16 : 12, zIndex: 30, }}>
      <Animated.View ref={row as never} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: boxed ? 46 : 52, marginLeft: boxed ? 0 : -12, paddingLeft: boxed ? 0 : 12, ...(boxed ? { borderBottomWidth: 1, borderBottomColor: c.div } : null), borderRadius: boxed ? 0 : rad.md, backgroundColor: glow.interpolate({ inputRange: [0, 1], outputRange: ["rgba(214,190,160,0)", "rgba(214,190,160,0.32)"] }) }}>
        {boxed ? <T size={15} weight="body" color={c.muted2}>{online ? "link" : "where"}</T> : <Icon name={online ? "eye" : "pin"} size={16} color={c.muted2} />}
        {online ? (
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Meeting link" value={link ?? ""} onChangeText={onLink} placeholder="paste the zoom link" placeholderTextColor={c.ph} autoCapitalize="none" autoCorrect={false} maxLength={200}
            style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
        ) : (
          <TextInput ref={input} maxFontSizeMultiplier={1.3} accessibilityLabel="Where" value={value.place} onChangeText={(t) => onChange({ ...value, place: t.slice(0, 48) })} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
            placeholder={hint ?? (boxed ? "add" : "add a location")} placeholderTextColor={boxed ? c.muted2 : c.ph} autoCorrect={false}
            style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, fontFamily: boxed ? fonts.bodySemi : fonts.body, color: c.ink, ...(boxed ? { textAlign: "right" as const } : null) }} />
        )}
        {!online ? right : null}
        {online ? <Pressable accessibilityLabel="Not online" onPress={onOnlineX} style={{ width: 32, height: 32, borderRadius: 16, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="close" size={11} color={c.muted} stroke={2.6} /></Pressable> : null}
      </Animated.View>
      {sugs.length ? (
        <View>
          <View accessibilityRole="list" style={{ marginLeft: 22, marginBottom: 8, padding: 6, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
            {sugs.map(([name, full]) => (
              <Pressable key={name} onPress={() => { onChange({ ...value, place: name + " " }); setFocus(false); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 10, paddingVertical: 6, borderRadius: rad.sm, ...pol(c, pressed ? c.soft : "transparent")})}>
                <Icon name="home" size={14} color={c.muted2} />
                <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="semi" asis>{name}</T><T size={12} color={c.muted} asis lines={1}>{full.toLowerCase()}</T></View>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {!online && has && dirOpen ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, marginTop: -6, marginBottom: 6 }}>
          <Icon name="send" size={14} color={c.muted2} />
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="How to find it" value={value.dir} onChangeText={(t) => onChange({ ...value, dir: t.slice(0, 50) })} autoFocus placeholder={dirHint ?? "how to find it · e.g. side door, 3rd floor"} placeholderTextColor={c.ph}
            style={{ flex: 1, minWidth: 0, minHeight: 40, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
          <Pressable accessibilityLabel="Remove directions" onPress={() => { onChange({ ...value, dir: "" }); setDirOpen(false); }} style={{ width: 32, height: 32, borderRadius: 16, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="close" size={11} color={c.muted} stroke={2.6} /></Pressable>
        </View>
      ) : null}
      {!online && has && !dirOpen ? (
        <Pressable onPress={() => setDirOpen(true)} style={{ alignSelf: "flex-start", height: 32, marginTop: -8, marginBottom: 8, marginLeft: 27, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", ...polished(c) }}>
          <T size={12} weight="semi" color={c.muted2}>{dirLabel ?? "+ how to find it"}</T>
        </Pressable>
      ) : null}
      {note && (has || online) ? <T size={11} weight="body" color={c.muted} style={{ marginTop: -6, marginBottom: 10, marginLeft: 27 }}>{note}</T> : null}
    </View>
  );
}
