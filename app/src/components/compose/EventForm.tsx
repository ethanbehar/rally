// Part of the posting sheet (app/compose.tsx). Split out of one 1,500-line file on Dec 20.
import { useAccess } from "@/hooks/access";
import { PartFields } from "@/components/EventPart";
import { polished, pol, polishedInk, picked as pk } from "@/lib/frost";
import { SuggestSheet } from "@/components/SuggestSheet";
import { rulesOk } from "@/components/RulesCheck";
import { showDone } from "@/components/DoneOverlay";
import { found } from "@/lib/fold";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { Suspense, useMemo, useEffect, useRef, useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { Clip } from "@/components/Clip";
import { Chip, Choice, FormCard, Hair, SecLabel, IconInput, LineRow, Panel, Slide, Stepper, Toggle, Label, ValueRow } from "@/components/compose/kit";
import { MoneySetup } from "@/components/compose/MoneySetup";
import { WhenField, dayLabel, timeLabel, type When } from "@/components/compose/When";
import { PlaceMap } from "@/components/compose/PlaceMap";
import { WhereField, type WhereVal } from "@/components/compose/Where";
import { DatePick } from "@/components/DatePick";
import { Icon } from "@/components/Icon";
import { Avatar, Row, Sheet, T, useToast } from "@/components/ui";
import { useFriends, useMe, useMyOrgs, useOrgs, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { nudge } from "@/lib/nudge";
import { spotFor } from "@/lib/places";
import { friendlyError, publicUrl, supabase, uploadImage, uploadVideo } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";
import { Audience, FlyerMaker, HL_IDEAS, HeadRow, HostMenu, NO_RING, PERKS, Tick, TitleBox, afterPost, useRallyAccount } from "./shared";
import type { FormProps, SeriesDate } from "./shared";


/** A gig's day and its hours as typed ("8pm to midnight", "9 to 11") → when it starts. No am or pm means the evening. */
function gigTime(day: string, hours?: string): Date | null {
  const m = (hours ?? "").match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  let h = m ? Number(m[1]) : 20;
  if (m && h <= 12) h = (h % 12) + (m[3]?.toLowerCase() === "am" ? 0 : 12);
  const d = new Date(`${day}T00:00:00`); if (isNaN(d.getTime()) || h > 23) return null;
  d.setHours(h, m?.[2] ? Number(m[2]) : 0, 0, 0);
  return d;
}

/** The dates of a series post, right under "when": the first date is the event itself (its time is set above), then
 *  every other date with its own name. Each row opens for its options: a note, a seat limit, when sign-ups open and
 *  when it gets announced. Ski club opens sign-ups before each trip and announces each one; this is where. (Dec 11) */
function SeriesDates({ title, first, firstOpt, setFirstOpt, dates, setDates, onOff }: { title: string; first: Date | null; firstOpt: Omit<SeriesDate, "at" | "t">; setFirstOpt: (o: Omit<SeriesDate, "at" | "t">) => void; dates: SeriesDate[]; setDates: (d: SeriesDate[]) => void; onOff: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [open, setOpen] = useState<number | null>(null);   // which row's options are showing (-1 = the first date)
  const [pick, setPick] = useState<string | null>(null);    // which date picker is open: "at:2", "open:-1", "ann:0"…
  const upd = (i: number, x: Partial<SeriesDate>) => (i < 0 ? setFirstOpt({ ...firstOpt, ...x }) : setDates(dates.map((d, k) => (k === i ? { ...d, ...x } : d))));
  const opts = (i: number) => (i < 0 ? firstOpt : dates[i]);
  const when = (d: Date) => `${dayLabel(d).replace(",", "")} · ${timeLabel(d)}`;
  // called as a function, not as <Options />, so the note box keeps focus while you type
  const options = (i: number) => {
    const o = opts(i);
    return (
      <View style={{ gap: 10, paddingLeft: 44, paddingRight: 4, paddingBottom: 12 }}>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Note" value={o.note ?? ""} onChangeText={(v) => upd(i, { note: v.slice(0, 60) })} placeholder="a short note · e.g. beginner night, ikon pass" placeholderTextColor={c.ph}
          style={{ height: 40, borderRadius: rad.sm, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, paddingHorizontal: 12, fontSize: 15, fontFamily: fonts.body, color: c.ink }} />
        <Row gap={8}>
          <T size={13} weight="semi" style={{ flex: 1 }}>spots</T>
          <Stepper label="spots" width={64} value={o.cap ? String(o.cap) : "no limit"} onMinus={() => upd(i, { cap: o.cap && o.cap > 5 ? o.cap - 5 : null })} onPlus={() => upd(i, { cap: (o.cap ?? 0) + 5 })} minusOff={!o.cap} />
        </Row>
        {(["open", "ann"] as const).map((k) => {
          const v = k === "open" ? o.openAt : o.announceAt, key = `${k}:${i}`;
          return (
            <View key={k} style={{ gap: 6 }}>
              <Row gap={6} style={{ flexWrap: "wrap" }}>
                <T size={13} weight="semi" style={{ width: 118 }}>{k === "open" ? "sign-ups open" : "announce it"}</T>
                <Choice label="now" on={!v} onPress={() => { upd(i, k === "open" ? { openAt: null } : { announceAt: null }); setPick(null); }} />
                <Choice icon="clock" label={v ? when(v) : "pick a time"} on={!!v} onPress={() => { if (!v) upd(i, k === "open" ? { openAt: new Date(Math.max(Date.now() + 864e5, (i < 0 ? first : dates[i].at)?.getTime() ?? 0) - 7 * 864e5) } : { announceAt: new Date(Math.max(Date.now() + 864e5, ((i < 0 ? first : dates[i].at)?.getTime() ?? 0) - 14 * 864e5)) }); setPick(pick === key ? null : key); }} />
              </Row>
              {pick === key && v ? <DatePick value={v} onChange={(d) => upd(i, k === "open" ? { openAt: d } : { announceAt: d })} onClose={() => setPick(null)} /> : null}
            </View>
          );
        })}
        <T size={11.5} color={c.muted}>{"until it's announced, people see the day and \"details soon\". you can switch any of this later from the event page"}</T>
      </View>
    );
  };
  const Num = ({ n }: { n: number }) => <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: c.tanTint }}><T size={12} weight="black">{n}</T></View>;
  const Gear = ({ i }: { i: number }) => {
    const o = opts(i), set = !!(o.note || o.cap || o.openAt || o.announceAt);
    return (
      <Pressable accessibilityLabel="Options for this date" hitSlop={6} onPress={() => setOpen(open === i ? null : i)} style={({ pressed }) => ({ height: 30, paddingHorizontal: 9, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 4, ...(open === i ? polishedInk(c) : polished(c)), ...(pressed ? { opacity: 0.8 } : null) })}>
        <Icon name="tune" size={12} color={open === i ? c.bg : c.ink} /><T size={12} weight="bold" color={open === i ? c.bg : c.ink}>{set ? "options ·" : "options"}{set ? " set" : ""}</T>
      </Pressable>
    );
  };
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 4 }}>
      <Row gap={8} style={{ paddingTop: 2, paddingBottom: 4 }}>
        <T size={13} weight="black" style={{ flex: 1 }}>{dates.length + 1} dates in this post</T>
        <Pressable hitSlop={8} onPress={onOff}><T size={12.5} weight="bold" color={c.muted2}>just one date</T></Pressable>
      </Row>
      {/* the first date is the event itself */}
      <View style={{ borderTopWidth: 0, borderTopColor: c.div }}>
        <Row gap={10} style={{ minHeight: 50 }}>
          <Num n={1} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={15} weight="semi" asis lines={1}>{title.trim() || "the first date"}</T>
            <T size={12} color={c.muted2}>{first ? when(first) : "pick a time above"}</T>
          </View>
          <Gear i={-1} />
        </Row>
        {open === -1 ? options(-1) : null}
      </View>
      {dates.map((d, i) => (
        <View key={i} style={{ borderTopWidth: 0, borderTopColor: c.div }}>
          <Row gap={10} style={{ minHeight: 54 }}>
            <Num n={i + 2} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel={`Name of date ${i + 2}`} value={d.t} onChangeText={(v) => upd(i, { t: v.slice(0, 60) })} placeholder={`name it · e.g. ${["Killington", "week 2", "rehearsal"][i % 3]}`} placeholderTextColor={c.ph}
                style={{ height: 30, padding: 0, fontSize: 15, fontFamily: fonts.bodySemi, color: c.ink }} />
              <Pressable hitSlop={4} onPress={() => setPick(pick === `at:${i}` ? null : `at:${i}`)}><T size={12} weight="semi" color={c.roseInk}>{when(d.at)} · change</T></Pressable>
            </View>
            <Gear i={i} />
            <Pressable accessibilityLabel="Remove this date" hitSlop={6} onPress={() => { setDates(dates.filter((_, k) => k !== i)); setOpen(null); if (dates.length === 1) onOff(); }} style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={14} color={c.muted2} /></Pressable>
          </Row>
          {pick === `at:${i}` ? <DatePick value={d.at} onChange={(v) => upd(i, { at: v })} onClose={() => setPick(null)} /> : null}
          {open === i ? options(i) : null}
        </View>
      ))}
      <Row gap={6} style={{ flexWrap: "wrap", paddingTop: 8, borderTopWidth: 0, borderTopColor: c.div }}>
        <Choice icon="plus" label="add a date" dashed onPress={() => { const last = dates.length ? dates[dates.length - 1].at : first ?? new Date(); setDates([...dates, { at: new Date(last.getTime() + 7 * 864e5), t: "" }]); }} />
        {/* the weekly meeting in one tap: the same day and time, every week */}
        {([[4, "weekly × 4"], [8, "weekly × 8"], [0, "weekly all semester"]] as const).map(([n, label]) => (
          <Choice key={label} label={label} onPress={() => {
            const f = first ?? new Date();
            const y = f.getFullYear(), ends = [new Date(y, 4, 8), new Date(y, 11, 14), new Date(y + 1, 4, 8)].find((d) => d.getTime() > f.getTime() + 7 * 864e5)!;
            const count = n || Math.min(16, Math.floor((ends.getTime() - f.getTime()) / (7 * 864e5)));
            setDates(Array.from({ length: count }, (_, k) => ({ at: new Date(f.getTime() + (k + 1) * 7 * 864e5), t: title.trim() || "weekly meeting" })));
            toast(`added ${count} weekly dates · rename or remove any`);
          }} />
        ))}
      </Row>
    </View>
  );
}

export function EventForm({ frame, report, restore }: FormProps) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const myOrgs = useMyOrgs();
  const allOrgs = useOrgs();
  const friends = useFriends();
  const me = useMe();
  useRallyAccount(myOrgs.data as any[] | undefined);
  const officerOrgs = ((myOrgs.data ?? []) as any[]).filter((m) => m.role !== "member").map((m) => m.org as api.Org);
  const ep = useLocalSearchParams<{ org?: string; rush?: string; tip?: string; /** "post a show" from a creator's page */ creator?: string; /** a gig from the tracker, ready to post */ day?: string; at?: string; place?: string }>();
  // from your club by default when you run one (you can still switch to yourself)
  const picked = useRef(false);
  const firstOrg = officerOrgs[0]?.id as string | undefined;
  useEffect(() => { if (firstOrg && !picked.current && !ep.creator) { picked.current = true; setHost(firstOrg); } }, [firstOrg]);   // eslint-disable-line react-hooks/exhaustive-deps
  // a creator can host as their creator self: a gig or a show, under their stage name, that also sits on their page
  // (or as a page they're part of: anyone in the band can post the band's show)
  const pages = useQuery({ queryKey: ["creatorPagesMine"], queryFn: api.creatorPagesMine, staleTime: 60_000 }).data ?? [];
  const [pageId, setPageId] = useState<string | null>(ep.creator && ep.creator.length > 1 ? ep.creator : null);
  const creator = pages.find((x) => x.user_id === pageId) ?? pages[0] ?? null;
  const left = useQuery({ queryKey: ["personalEventsLeft"], queryFn: async () => ((await supabase.rpc("personal_events_left")).data ?? 2) as number });
  const limited = useAccess().limited;   // before launch: as your club or your creator page, never as yourself   // "+ add a rush event" from the rush dashboard
  const [host, setHost] = useState<string | null>(ep.org ?? null);
  // opened from an org's board: that org hosts
  const orgParam = useLocalSearchParams<{ org?: string }>().org;
  useEffect(() => { if (officerOrgs[0] && host === null && !restore && !ep.creator) setHost(officerOrgs.find((o) => o.id === orgParam)?.id ?? officerOrgs[0].id); }, [officerOrgs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const hostOrg = officerOrgs.find((o) => o.id === host) ?? null;
  const [wantShow, setWantShow] = useState(!!ep.creator);
  const asCreator = !!creator && !host && (wantShow || (limited && !officerOrgs.length));
  const [title, setTitle] = useState(restore?.kind === "event" ? restore.title : "");
  const [body, setBody] = useState(restore?.kind === "event" ? restore.body : "");
  const [hl, setHl] = useState<string[]>([]);
  const [hlDraft, setHlDraft] = useState("");
  const [hlMore, setHlMore] = useState(false);
  const school = useSchool();
  const [pinOpen, setPinOpen] = useState(false);
  const [pinSpot, setPinSpot] = useState<{ lat: number; lng: number } | null>(null);   // an exact spot picked on the map
  const [meet, setMeet] = useState<string | null>(null);   // where people gather first, when that isn't where it happens
  const [when, setWhen] = useState<When>(() => { const at = ep.day ? gigTime(ep.day, ep.at) : null; return { at, end: null }; });
  // "same time as last time": the org's last event's weekday and time, on its next one
  const lastEv = useQuery({ queryKey: ["orgLastEvent", host], queryFn: () => api.orgLastEvent(host!), enabled: !!host });
  const sameAsLast = useMemo(() => {
    const l = lastEv.data; if (!l) return undefined;
    const st = new Date(l.starts_at), now = new Date();
    const next = new Date(now); next.setHours(st.getHours(), st.getMinutes(), 0, 0);
    let add = (st.getDay() - now.getDay() + 7) % 7; if (add === 0 && next <= now) add = 7;
    next.setDate(next.getDate() + add);
    const end = l.ends_at ? new Date(next.getTime() + (new Date(l.ends_at).getTime() - st.getTime())) : null;
    return [{ label: `same as last time · ${dayLabel(next).split(",")[0]} ${timeLabel(next)}`, at: next, end }];
  }, [lastEv.data]);
  // who has a class then (numbers only)
  const clash = useQuery({ queryKey: ["orgBusy", host, when.at?.getTime(), when.end?.getTime()], queryFn: () => api.orgBusyAt(host!, when.at!, when.end), enabled: !!host && !!when.at, staleTime: 60_000 });
  const busyNote = (() => {
    const b = clash.data; if (!b) return null;
    if (b.officers_busy) return `${b.officers_busy} of ${b.officers} officers ${b.officers_busy === 1 ? "has" : "have"} class then`;
    if (b.members >= 5 && b.members_busy / b.members >= 0.25) return `${b.members_busy} of ${b.members} members have class then`;
    return null;
  })();
  const [where, setWhere] = useState<WhereVal>({ place: ep.place ?? "", dir: "" });
  const online = /^(online|zoom|virtual|remote)\b/i.test(where.place.trim());
  const [link, setLink] = useState("");
  const [virt, setVirt] = useState<string | null>(null);
  const [rain, setRain] = useState<string | null>(null);
  const [tix, setTix] = useState(false);
  const [tixPrice, setTixPrice] = useState(5);
  // a price for two ("bring a friend"): off until the host turns it on; starts a bit under two tickets
  const [pairPrice, setPairPrice] = useState<number | null>(null);
  const [tixLink, setTixLink] = useState("");
  const [tixWays, setTixWays] = useState<string[] | null>(null);   // which of the club's ways this event takes (null: all of them)
  const [money, setMoney] = useState(false);
  const [moneyOpen, setMoneyOpen] = useState(false);
  const [su, setSu] = useState(false);
  const [suCap, setSuCap] = useState(50);
  const [suMode, setSuMode] = useState<"first" | "pick">("first");
  const [sees, setSees] = useState<"invite" | "org" | "campus">("campus");
  const [rush, setRush] = useState(ep.rush === "1");   // a chapter's rush event: on the rush calendar, and check-ins land on the rush list
  const [invQ, setInvQ] = useState("");
  const [inv, setInv] = useState<string[]>([]);
  const [invMembers, setInvMembers] = useState(false);
  const [spots, setSpots] = useState<number | null>(null);
  // "add if you need it": extras stay hidden until you add them (Dec 10)
  const [adds, setAdds] = useState<{ hl?: boolean; tix?: boolean; spots?: boolean; form?: boolean; co?: boolean }>({});
  const [cover, setCover] = useState<string | null>(null);
  const [coverIsFlyer, setCoverIsFlyer] = useState(false);
  // the one way in for flyers: a short sheet with "i have one" and "make one"
  const [flyAsk, setFlyAsk] = useState(false);
  const [clip, setClip] = useState<{ uri: string; mime?: string | null } | null>(null);
  const [flyOpen, setFlyOpen] = useState(false);
  // the flyer's QR code opens this event: the code is picked now, before the event exists, and saved with it
  const [flyCode] = useState(() => Array.from({ length: 8 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 31)]).join(""));
  const [more, setMore] = useState(false);
  const [closeOn, setCloseOn] = useState(false);
  const [closeAt, setCloseAt] = useState(() => new Date(Date.now() + 2 * 86400e3));
  const [series, setSeries] = useState(false);
  const [dates, setDates] = useState<SeriesDate[]>([]);
  const [repOpen, setRepOpen] = useState(false);
  const [firstOpt, setFirstOpt] = useState<Omit<SeriesDate, "at" | "t">>({});
  const [guests, setGuests] = useState(0);
  const [form, setForm] = useState("");
  const [perks, setPerks] = useState<Record<string, boolean>>({});
  const [food, setFood] = useState("");
  const [swagN, setSwagN] = useState(50);
  const [prizes, setPrizes] = useState<{ n: string; c: number }[]>([{ n: "", c: 1 }]);
  const [coQ, setCoQ] = useState("");
  const [co, setCo] = useState<string[]>([]);
  const [comments, setComments] = useState<"on" | "off">("on");
  const [later, setLater] = useState<Date | null>(null);
  const [laterOpen, setLaterOpen] = useState(false);
  // a second way to come: spots to pitch, perform or play, next to plain "i'm going"
  const [partOn, setPartOn] = useState(false);
  const [partLabel, setPartLabel] = useState("");
  const [partSpots, setPartSpots] = useState<number | null>(8);
  const [partAsk, setPartAsk] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { report({ title, body }); }, [title, body, report]);
  const moneyReady = !!hostOrg && (hostOrg.money_on || money);
  // an event needs a when: without one it would show as starting the moment it was posted
  const ready = title.trim().length >= 2 && !!when.at;
  const addHl = () => { const v = hlDraft.trim().toLowerCase(); if (v && !hl.includes(v) && hl.length < 3) setHl([...hl, v]); setHlDraft(""); };

  // one post per tap: the checks before posting take a moment, and a second tap in that moment would post twice
  const going = useRef(false);
  const post = async () => { if (going.current) return; going.current = true; try { await postNow(); } finally { going.current = false; } };
  const postNow = async () => {
    if (!(await rulesOk())) return;   // the first time only: what a mod checks for, and go back or post
    { const bad = await api.textProblem(title, body).catch(() => null); if (bad) { toast(bad); return; } }
    setBusy(true);
    try {
      if (!when.at) { toast("pick when it is"); setBusy(false); return; }
      const start = when.at;
      const cover_path = cover ? await uploadImage("media", cover, "events") : null;
      const video_path = clip ? await uploadVideo(clip.uri, "events", clip.mime) : null;
      const e = await api.createEvent({
        title: title.trim(), description: body.trim() || null, starts_at: start.toISOString(), ends_at: when.end ? when.end.toISOString() : null,
        location_name: online ? "online" : where.place.trim() || null, meet_at: !online && meet?.trim() ? meet.trim() : null, is_online: online, link: online ? link.trim() || null : null, directions: where.dir.trim() || null,
        virtual_link: virt?.trim() || null, rain_location: rain?.trim() || null, ...((online ? null : pinSpot) ?? spotFor(where.place) ?? {}),
        cover_path, ...(video_path ? { video_path } : {}), org_id: host, ...(asCreator ? { as_creator: true, ...(creator.owner ? {} : { creator_id: creator.user_id }) } : {}), highlights: hl,
        signup_required: su, signup_mode: suMode, capacity: su ? suCap : spots, signups_close_at: su && closeOn ? closeAt.toISOString() : null,
        ticket_cents: tix && moneyReady ? tixPrice * 100 : 0, ...(tix && moneyReady && pairPrice ? { pair_cents: pairPrice * 100 } : null), pay_methods: tix && moneyReady && tixWays ? tixWays : null, ticket_link: tixLink.trim() ? (/^https?:\/\//i.test(tixLink.trim()) ? tixLink.trim() : `https://${tixLink.trim()}`) : null, guests_max: guests, signup_form: form.trim() || null,
        free_note: [perks.food || perks.drinks ? food.trim() || [perks.food ? "free food" : "", perks.drinks ? "free drinks" : ""].filter(Boolean).join(" & ") : "", perks.swag ? `free swag for the first ${swagN}` : ""].filter(Boolean).join(" · ") || null,
        perks: { ...perks, food_note: food.trim() || undefined, swag_first: perks.swag ? swagN : undefined, prizes: perks.raffle ? prizes.filter((p) => p.n.trim()) : undefined },
        ...(coverIsFlyer ? { flyer_code: flyCode } : {}), cohost_org_ids: co, comments_on: comments === "on", ...(rush && hostOrg?.kind === "greek" ? { rush: true } : {}), visibility: sees === "org" && !host ? "campus" : sees, publish_at: later ? later.toISOString() : null,
      } as any);
      const id = (e).id as string;
      if (partOn && partLabel.trim()) await api.eventPartSave(id, partLabel.trim(), partSpots, partAsk.trim() || null).catch(() => {});
      const more_ = series ? dates.filter((d) => d.t.trim()) : [];
      const extra = (o: Omit<SeriesDate, "at" | "t">) => ({ note: o.note?.trim() || null, capacity: o.cap ?? null, signups_open_at: o.openAt?.toISOString() ?? null, announce_at: o.announceAt?.toISOString() ?? null });
      if (more_.length) await api.setEventDates(id, [{ starts_at: start.toISOString(), title: title.trim(), cover_path, ...extra(firstOpt) }, ...more_.map((d) => ({ starts_at: d.at.toISOString(), title: d.t.trim(), ...extra(d) }))]);
      if (sees === "invite") {
        let ids = [...inv];
        if (invMembers && host) { const o = await api.org(host); ids = [...ids, ...((o).members ?? []).map((m: any) => m.user.id)]; }
        if (ids.length) await api.inviteToEvent(id, [...new Set(ids)]);
      }
      qc.invalidateQueries({ queryKey: ["feed"] }); qc.invalidateQueries({ queryKey: ["creator"] });
      report({ title: "", body: "" });
      showDone(later ? { title: "scheduled", sub: `it goes up ${dayLabel(later)} at ${timeLabel(later)} · it's in your calendar`, action: { label: "see it", onPress: () => router.push(`/event/${id}`) } } : { title: "your event is up", sub: asCreator ? (limited ? "it's on your page" : "it's on home and on your page") : "it's on home and in your calendar", action: { label: "see it", onPress: () => router.push(`/event/${id}`) } });
      // written up from a tip: say who spotted it
      if (ep.tip) api.tipClose(String(ep.tip), id).catch(() => {});
      afterPost();
    } catch (er) { toast(friendlyError(er)); } finally { setBusy(false); }
  };

  const pickMedia = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], quality: 0.85 });
    if (r.canceled) return;
    const a = r.assets[0];
    if (a.type === "video") { if ((a.duration ?? 0) > 61_000) { toast("keep the video under a minute"); return; } setClip({ uri: a.uri, mime: a.mimeType }); }
    else { setCover(a.uri); setCoverIsFlyer(false); }
  };
  const fq = invQ.trim().toLowerCase();
  const people = ((friends.data ?? []) as any[]).map((f: any) => f.friend ?? f).filter((p: any) => p?.id && (!fq || String(p.full_name).toLowerCase().includes(fq))).slice(0, fq ? 8 : 5);
  const coRes = coQ.trim().length > 1 ? (allOrgs.data ?? []).filter((o) => o.id !== host && !co.includes(o.id) && found(o.name, coQ)).slice(0, 5) : [];
  const visIdx = ["invite", "org", "campus"].indexOf(sees);

  // someone else's event? you don't have to post it: tell us (the same "tell us" box as on campus, for events, deals,
  // places) and rally's team puts it up, saying you spotted it
  const [tipOpen, setTipOpen] = useState(false);
  const body_ = (
    <>
      <SuggestSheet open={tipOpen} onClose={() => setTipOpen(false)} start="event" only={["event"]} />
      {/* an event is from a club by default when you run one; as yourself it's for small things, with a weekly limit on campus-wide ones */}
      {/* the same first row as every tab: who it's from, and who sees it (this pill replaced the three-stop line further down) */}
      <HeadRow left={
          <HostMenu host={asCreator ? `page:${creator.user_id}` : host} setHost={(id) => { picked.current = true; const pg = id?.startsWith("page:") ? id.slice(5) : null; setWantShow(!!pg); setPageId(pg); setHost(pg ? null : id); setTix(false); }} noMe={limited}
            orgs={[...pages.map((x) => ({ id: `page:${x.user_id}`, name: x.shown_name, logo_path: x.shown_photo, color: "", round: true })), ...officerOrgs]}
            note={host ? undefined : asCreator ? "on your page too" : sees === "campus" ? (left.data === 0 ? "you've used your 2 campus-wide posts this week · make it invite only" : `as yourself · ${left.data ?? 2} of 2 campus-wide posts left this week`) : "as yourself · only the people you invite see it"} />
      } right={<Audience label={sees === "invite" ? "invite only" : sees === "org" ? "members" : "campus"} value={sees}
        onChange={(k) => { if (k === "org" && !host) { toast("post as an org to limit it to members"); return; } setSees(k); }}
        options={[{ key: "campus", label: "campus", sub: "everyone at your school" }, { key: "org", label: "members", sub: host ? `only ${hostOrg?.name ?? "your org"}'s members` : "post as an org to use this" }, { key: "invite", label: "invite only", sub: "just the people you invite" }] as const} />} />
      <FormCard>
        <TitleBox id="rl-event-details" title={title} setTitle={setTitle} body={body} setBody={setBody} ask="what's happening?" detailsPh="add details"
          media={{ uri: cover, onPick: pickMedia, onClear: () => { setCover(null); setCoverIsFlyer(false); }, label: "cover photo", big: true }}
          extra={<Pressable accessibilityRole="button" accessibilityLabel="Flyer: use one you have, or make one" onPress={() => setFlyAsk(true)} style={({ pressed }) => ({ height: 28, paddingHorizontal: 8, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, opacity: pressed ? 0.6 : 1 })}><Icon name="megaphone" size={14} color={c.muted2} /><T size={13} weight="semi" color={c.muted2}>flyer</T></Pressable>} />
      </FormCard>
      <FormCard>
        <WhenField value={when} onChange={setWhen} event suggest={sameAsLast} note={busyNote} />
        <WhereField boxed value={where} onChange={setWhere} online={online} onOnlineX={() => { setWhere({ place: "", dir: "" }); setLink(""); }} link={link} onLink={setLink}
          note={online ? "the link only goes to people who rsvp" : null}
          right={<Pressable accessibilityRole="button" accessibilityLabel={pinOpen ? "Hide the map pin" : "Pin the exact spot on the map"} accessibilityState={{ expanded: pinOpen }} hitSlop={6} onPress={() => { if (pinOpen) { setPinOpen(false); } else setPinOpen(true); }} style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: pinOpen || pinSpot ? c.soft : "transparent", opacity: pressed ? 0.6 : 1 })}><Icon name="map" size={17} color={pinOpen || pinSpot ? c.ink : c.muted2} /></Pressable>} />
        {/* somewhere without a room number (a field, a trailhead, a spot on the quad): put a pin on the map so
            people can find it. it's what the event's pin on the map uses, and "directions" opens to it */}
        {!online && pinOpen ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 10, gap: 8, marginTop: -4 }}>
            {pinOpen ? (
              <>
                <PlaceMap start={pinSpot ?? spotFor(where.place) ?? { lat: (school.data)?.lat ?? 42.7302, lng: (school.data)?.lng ?? -73.6788 }} onMove={setPinSpot} color={c.pink} label={where.place.trim() || "the exact spot"} height={170} />
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <T size={12.5} color={c.muted2} style={{ flex: 1 }}>{pinSpot ? "pin set · this is where it shows on the map" : "tap \"move the pin\", then drag the map to the spot"}</T>
                  <Pressable hitSlop={8} onPress={() => { setPinSpot(null); setPinOpen(false); }}><T size={12.5} weight="semi" color={c.muted2}>remove</T></Pressable>
                </View>
              </>
            ) : null}
          </View>
        ) : null}
        {/* gathering somewhere first (a trip, a hike)? that's a different place from where it happens */}
        {!online && where.place.trim() ? (
          meet === null ? (
            <View style={{ flexDirection: "row", paddingLeft: 16, paddingRight: 12, paddingBottom: 10 }}>
              <Pressable accessibilityRole="button" onPress={() => setMeet("")} style={({ pressed }) => ({ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}>
                <Icon name="plus" size={12} color={c.ink} stroke={2.8} /><T size={13} weight="semi">add a meet-up spot</T>
              </Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingLeft: 16, paddingRight: 12 }}>
              <Icon name="walk" size={16} color={c.muted2} />
              <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Meet at" value={meet} onChangeText={(t) => setMeet(t.slice(0, 60))} placeholder="meet at · e.g. Union front steps, 8 am" placeholderTextColor={c.ph} autoFocus
                style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
              <Pressable accessibilityLabel="Remove the meet-up spot" hitSlop={10} onPress={() => setMeet(null)}><Icon name="close" size={13} color={c.muted} /></Pressable>
            </View>
          )
        ) : null}
        {!online && where.place.trim() ? (
          <View style={{ paddingLeft: 16, paddingRight: 12, gap: 8, marginTop: -2, marginBottom: 12 }}>
            {virt !== null ? <IconInput soft icon="eye" label="virtual option" value={virt} onChangeText={setVirt} placeholder="zoom link for people at home" onX={() => setVirt(null)} maxLength={200} /> : null}
            {rain !== null ? <IconInput soft icon="home" label="rain location" value={rain} onChangeText={setRain} placeholder="if it rains, where?" onX={() => setRain(null)} maxLength={40} /> : null}
            {virt !== null ? <T size={11} weight="body" color={c.muted} style={{ marginLeft: 27 }}>the link only goes to people who rsvp</T> : null}
            {virt === null || rain === null ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                {virt === null ? <Pressable onPress={() => setVirt("")} style={{ flex: 1, height: 40, borderRadius: rad.md, ...polished(c), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}><Icon name="plus" size={13} color={c.ink} stroke={2.4} /><T size={13} weight="semi">virtual option</T></Pressable> : null}
                {rain === null ? <Pressable onPress={() => setRain("")} style={{ flex: 1, height: 40, borderRadius: rad.md, ...polished(c), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}><Icon name="plus" size={13} color={c.ink} stroke={2.4} /><T size={13} weight="semi">rain location</T></Pressable> : null}
              </View>
            ) : null}
          </View>
        ) : null}
        {/* repeating is one slim row under where (Dec 24), so the cover, name, time and place fit before you scroll */}
        <ValueRow label="repeats" value={series && dates.length ? `${dates.length + 1} dates` : "no"} muted={!(series && dates.length)} onPress={() => setRepOpen(true)} />
        {/* more than one date in one post (a ski season, weekly meetings): the dates are right here, under "when" */}
        {series ? <SeriesDates title={title} first={when.at ?? null} firstOpt={firstOpt} setFirstOpt={setFirstOpt} dates={dates} setDates={setDates} onOff={() => { setSeries(false); setDates([]); }} /> : null}
      </FormCard>
      {/* perks sit up here, always showing: free food is what gets people to tap (they were inside "more") */}
      <View style={{ gap: 8, marginHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.div }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{PERKS.map(([k, l]) => <Chip key={k} label={l} on={!!perks[k]} onPress={() => setPerks({ ...perks, [k]: !perks[k] })} />)}</View>
        {perks.food || perks.drinks ? <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="What food or drinks" value={food} onChangeText={(v) => setFood(v.slice(0, 50))} placeholder="what? · e.g. pizza, boba, dinosaur bbq" placeholderTextColor={c.ph} style={{ height: 44, borderRadius: rad.sm, borderWidth: 1, borderColor: c.edge, paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink }} /> : null}
        {perks.swag ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingLeft: 12, paddingRight: 6, borderRadius: rad.sm, borderWidth: 1, borderColor: c.edge }}>
            <T size={14} style={{ flex: 1 }}>first people through the door</T>
            <Stepper label="people" value={String(swagN)} onMinus={() => setSwagN(Math.max(5, swagN - 5))} onPlus={() => setSwagN(Math.min(500, swagN + 5))} />
          </View>
        ) : null}
        {perks.raffle ? (
          <View style={{ gap: 8 }}>
            {prizes.map((p, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, paddingLeft: 12, paddingRight: 6, borderRadius: rad.sm, borderWidth: 1, borderColor: c.edge }}>
                <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Prize" value={p.n} onChangeText={(v) => setPrizes(prizes.map((x, k) => (k === i ? { ...x, n: v.slice(0, 40) } : x)))} placeholder="prize · e.g. airpods, a club hoodie" placeholderTextColor={c.ph} style={{ flex: 1, minWidth: 0, height: 40, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
                <Stepper label="winners" width={22} value={String(p.c)} onMinus={() => setPrizes(prizes.map((x, k) => (k === i ? { ...x, c: Math.max(1, x.c - 1) } : x)))} onPlus={() => setPrizes(prizes.map((x, k) => (k === i ? { ...x, c: Math.min(20, x.c + 1) } : x)))} />
              </View>
            ))}
            <Pressable onPress={() => setPrizes([...prizes, { n: "", c: 1 }])} style={{ alignSelf: "flex-start", height: 34, paddingHorizontal: 12, borderRadius: rad.sm, ...polished(c), flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="plus" size={13} color={c.ink} stroke={2.4} /><T size={13} weight="semi">add a prize</T></Pressable>
            <T size={12} color={c.muted2}>free to enter from your post. you draw winners at the event, from people who checked in. you bring the prizes.</T>
          </View>
        ) : null}
      </View>
      {/* everything optional is behind one row, "more options", and each thing inside is one line like a task's
          duration and location: its name on the left, what it's set to on the right (Dec 24). it was a grid of chips
          with a "fewer" chip and a "fewer options" link both closing it */}
      <View>
        <ValueRow label={more ? "fewer options" : "more options"} value="" open={more} onPress={() => setMore(!more)} />
        {more ? (
          <>
            {/* every row opens its own fields right under itself, inside one kind of panel that ends on a line (Dec 24, last
                pass). tickets, sign-ups, the spot limit and highlights used to open somewhere else on the form */}
            {hostOrg ? <ValueRow label="tickets" value={tix && moneyReady ? `$${tixPrice}` : "none"} muted={!tix} open={!!adds.tix} onPress={() => setAdds({ ...adds, tix: !adds.tix })} /> : null}
            {hostOrg && adds.tix ? <Panel><View style={{ marginHorizontal: -16 }}>
        {hostOrg && adds.tix ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12 }}>
              <Icon name="dollar" size={15} color={c.muted2} />
              <T size={14} weight="body" color={moneyReady ? c.ink : c.muted} style={{ flex: 1 }}>{moneyReady ? (tix ? "sell tickets" : "free · tap to sell tickets") : "sell tickets"}</T>
              {moneyReady ? (
                <>
                  {tix ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Pressable hitSlop={8} accessibilityLabel="Less" onPress={() => setTixPrice(Math.max(1, tixPrice - 1))} style={{ width: 28, height: 28, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...polished(c) }}><T size={14} weight="semi">−</T></Pressable>
                      <T size={16} weight="semi" color={c.money} center style={{ minWidth: 36 }}>${tixPrice}</T>
                      <Pressable hitSlop={8} accessibilityLabel="More" onPress={() => setTixPrice(Math.min(200, tixPrice + 1))} style={{ width: 28, height: 28, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...polished(c) }}><T size={14} weight="semi">+</T></Pressable>
                    </View>
                  ) : null}
                  <Toggle on={tix} onPress={() => setTix(!tix)} label="Sell tickets" />
                </>
              ) : <Pressable accessibilityRole="button" onPress={() => setMoneyOpen(true)} style={({ pressed }) => ({ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}><Icon name="dollar" size={13} color={c.ink} /><T size={13} weight="semi">set up money</T></Pressable>}
            </View>
            {/* bring a friend: one price that covers two, so going together is the cheaper choice */}
            {tix && moneyReady ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 43, paddingRight: 12, paddingBottom: 8, marginTop: -4 }}>
                <T size={12.5} weight="semi" color={c.muted2} style={{ flex: 1 }}>{pairPrice ? "price for two" : "cheaper with a friend?"}</T>
                {pairPrice ? (
                  <>
                    <Pressable hitSlop={8} accessibilityLabel="Less for two" onPress={() => setPairPrice(Math.max(1, pairPrice - 1))} style={{ width: 28, height: 28, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...polished(c) }}><T size={14} weight="semi">−</T></Pressable>
                    <T size={15} weight="semi" color={c.money} center style={{ minWidth: 36 }}>${pairPrice}</T>
                    <Pressable hitSlop={8} accessibilityLabel="More for two" onPress={() => setPairPrice(Math.min(400, pairPrice + 1))} style={{ width: 28, height: 28, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...polished(c) }}><T size={14} weight="semi">+</T></Pressable>
                    <Pressable hitSlop={8} accessibilityLabel="No price for two" onPress={() => setPairPrice(null)}><T size={12.5} weight="bold" color={c.muted2}>off</T></Pressable>
                  </>
                ) : (
                  <Pressable accessibilityRole="button" onPress={() => setPairPrice(Math.max(1, Math.round(tixPrice * 1.6)))} style={({ pressed }) => ({ height: 28, paddingHorizontal: 10, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...polished(c), opacity: pressed ? 0.8 : 1 })}><T size={12.5} weight="bold">add a price for two</T></Pressable>
                )}
              </View>
            ) : null}
            {/* this event can take fewer ways than the club usually does: cash at the door only, say */}
            {tix && moneyReady && ((hostOrg).pay_methods ?? []).length > 1 ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, paddingLeft: 43, paddingRight: 12, paddingBottom: 8, marginTop: -4 }}>
                <T size={12.5} weight="semi" color={c.muted2}>people pay by</T>
                {(((hostOrg).pay_methods ?? []) as string[]).map((m) => {
                  const cur = tixWays ?? ((hostOrg).pay_methods as string[]);
                  const on = cur.includes(m);
                  return (
                    <Pressable key={m} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => { const next = on ? cur.filter((x) => x !== m) : [...cur, m]; if (next.length) setTixWays(next); }}
                      style={{ height: 30, paddingHorizontal: 10, borderRadius: rad.sm, ...(on ? polishedInk(c) : polished(c)), justifyContent: "center" }}>
                      <T size={12.5} weight="semi" color={on ? c.bg : c.muted2}>{m === "account" ? "student account" : m === "link" ? "school site" : m === "cash" ? "cash at the door" : "venmo"}</T>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {tix && moneyReady ? <View style={{ paddingLeft: 16, paddingRight: 12, marginTop: -6 }}><IconInput icon="send" label="Ticket link" value={tixLink} onChangeText={setTixLink} placeholder="selling somewhere else? paste the link" maxLength={200} /></View> : null}
          </>
        ) : null}
            </View></Panel> : null}
            {/* a creator sells tickets wherever they already do: a link, no money through rally */}
            {asCreator ? <ValueRow label="tickets" value={tixLink.trim() ? "link added" : "none"} muted={!tixLink.trim()} open={!!adds.tix} onPress={() => setAdds({ ...adds, tix: !adds.tix })} /> : null}
            {asCreator && adds.tix ? <Panel><IconInput icon="send" label="Ticket link" value={tixLink} onChangeText={setTixLink} placeholder="paste where tickets are sold" maxLength={190} /></Panel> : null}
            <ValueRow label="sign-ups" value={su ? `${suCap} spots` : "off"} muted={!su} open={su} onPress={() => setSu(!su)} />
            {su ? <Panel><View style={{ marginHorizontal: -16 }}>
        {su ? (
          <View style={{ gap: 8, paddingHorizontal: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <T size={13} weight="semi">{suCap} spots</T>
              <Stepper label="spots" value="" width={0} onMinus={() => setSuCap(Math.max(5, suCap - 5))} onPlus={() => setSuCap(Math.min(200, suCap + 5))} minusOff={suCap <= 5} plusOff={suCap >= 200} />
            </View>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {([["first", "first come"], ["pick", "you pick"]] as const).map(([k, l]) => (
                <Pressable key={k} onPress={() => setSuMode(k)} style={{ flex: 1, height: 34, borderRadius: rad.sm, ...pk(c, suMode === k), alignItems: "center", justifyContent: "center" }}>
                  <T size={12} weight="semi" color={suMode === k ? c.bg : c.ink}>{l}</T>
                </Pressable>
              ))}
            </View>
            <T size={12} color={c.muted}>{suMode === "first" ? `the first ${suCap} get in, the rest go on a waitlist · you can still swap people before you publish` : "everyone signs up, you choose who gets in from the sheet, then publish"}</T>
          </View>
        ) : null}
            </View></Panel> : null}
            {!su ? <ValueRow label="spot limit" value={spots ? String(spots) : "none"} muted={!spots} open={!!adds.spots} onPress={() => { const n = !adds.spots; setAdds({ ...adds, spots: n }); if (n) setSpots(spots ?? 25); }} /> : null}
            {!su && adds.spots ? <Panel><View style={{ marginHorizontal: -16 }}>
            {!su && adds.spots ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: -4 }}>
                <Label icon="people">spots</Label>
                <Stepper label="spots" value={spots ? String(spots) : "any"} onMinus={() => setSpots(spots && spots > 5 ? spots - 5 : null)} onPlus={() => setSpots(Math.min(2000, (spots ?? 0) + 5))} minusOff={!spots} />
              </View>
            ) : null}
            </View></Panel> : null}
            <ValueRow label="highlights" value={hl.length ? String(hl.length) : "add"} muted={!hl.length} open={!!adds.hl} onPress={() => setAdds({ ...adds, hl: !adds.hl })} />
            {adds.hl ? <Panel><View style={{ marginHorizontal: -16 }}>
        {adds.hl ? (<>
        {/* highlights: the little coloured tags on the poster. tap the usual ones, or write your own */}
        <View style={{ paddingLeft: 16, paddingRight: 12, paddingBottom: 12, gap: 8, marginTop: -4 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {/* the list keeps its order when you tap one (nothing jumps to the front); ones you wrote yourself go on the end */}
            {[...HL_IDEAS.slice(0, hlMore ? 20 : 6), ...hl.filter((h) => !HL_IDEAS.slice(0, hlMore ? 20 : 6).includes(h))].map((h) => {
              const on = hl.includes(h);
              return (
                <Pressable key={h} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => (on ? setHl(hl.filter((x) => x !== h)) : hl.length < 3 ? setHl([...hl, h]) : toast("three is plenty · take one off first"))}
                  style={{ height: 30, paddingLeft: 7, paddingRight: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...pk(c, on)}}>
                  <Tick on={on} />
                  <T size={13} weight="semi" color={on ? c.bg : c.ink}>{h}</T>
                </Pressable>
              );
            })}
            {/* your own: the same chip, you just type in it */}
            {(
              <View style={{ opacity: hl.length < 3 ? 1 : 0.45, height: 30, paddingLeft: 7, paddingRight: 6, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c) }}>
                <Tick on={false} plus />
                <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Your own highlight" value={hlDraft} onChangeText={(v) => setHlDraft(v.slice(0, 16).toLowerCase())} onSubmitEditing={addHl} onBlur={addHl} returnKeyType="done" editable={hl.length < 3} placeholder="your own" placeholderTextColor={c.muted2}
                  style={[{ height: 28, width: Math.max(64, hlDraft.length * 8 + 14), padding: 0, fontSize: 12.5, fontFamily: fonts.bodySemi, color: c.ink }, Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null]} />
              </View>
            )}
            <Pressable accessibilityRole="button" onPress={() => setHlMore(!hlMore)} style={{ height: 30, paddingHorizontal: 8, justifyContent: "center" }}><T size={13} weight="semi" color={c.muted2}>{hlMore ? "fewer" : "more"}</T></Pressable>
          </View>
        </View>
        </>) : null}
            </View></Panel> : null}
            <ValueRow label="take part" value={partOn && partLabel.trim() ? `${partLabel.trim()}${partSpots ? " · " + partSpots : ""}` : "off"} muted={!partOn} open={partOn} onPress={() => setPartOn(!partOn)} />
            {partOn ? <Panel><PartFields label={partLabel} setLabel={setPartLabel} spots={partSpots} setSpots={setPartSpots} ask={partAsk} setAsk={setPartAsk} /></Panel> : null}
            <ValueRow label="a video" value={clip ? "added" : "add"} muted={!clip} onPress={pickMedia} />
            {/* Dec 24, later: guests, the form link, co-hosts and comments were their own blocks under the list, each
                with a title and a line of help. they're rows in the list now; the two that need typing open under their row */}
            {su ? <ValueRow label="sign-ups close" value={closeOn ? "at a set time" : "never"} muted={!closeOn} open={closeOn} onPress={() => setCloseOn(!closeOn)} /> : null}
            {su && closeOn ? <Panel><DatePick value={closeAt} onChange={setCloseAt} onClose={() => {}} /></Panel> : null}
            <ValueRow label="guests" value={guests ? `up to ${guests}` : "none"} muted={!guests} onPress={() => setGuests(guests >= 4 ? 0 : guests + 1)} />
            <ValueRow label="sign-up form" value={form.trim() ? "added" : "add a link"} muted={!form.trim()} open={!!adds.form} onPress={() => setAdds({ ...adds, form: !adds.form })} />
            {adds.form ? (
              <Panel>
                <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Sign-up form link" value={form} onChangeText={setForm} placeholder="forms.gle/…" placeholderTextColor={c.ph} autoCapitalize="none" autoCorrect={false} autoFocus
                  style={[{ height: 46, borderRadius: rad.md, backgroundColor: c.soft, paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink }, NO_RING]} />
              </Panel>
            ) : null}
            <ValueRow label="co-hosts" value={co.length ? String(co.length) : "add"} muted={!co.length} open={!!adds.co} onPress={() => setAdds({ ...adds, co: !adds.co })} />
            {adds.co ? (
              <Panel>
                {co.map((id) => { const o = (allOrgs.data ?? []).find((x) => x.id === id); return o ? (
                  <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
                    <Avatar name={o.name} path={o.logo_path} id={o.id} size={32} square bg={o.color} />
                    <T size={14} weight="body" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
                    <Pressable accessibilityLabel={`Remove ${o.name}`} hitSlop={8} onPress={() => setCo(co.filter((x) => x !== id))}><Icon name="close" size={13} color={c.muted} /></Pressable>
                  </View>
                ) : null; })}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, height: 46, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: c.soft }}>
                  <Icon name="search" size={17} color={c.muted2} />
                  <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search for a co-host" value={coQ} onChangeText={setCoQ} placeholder="search orgs" placeholderTextColor={c.ph} style={[{ flex: 1, height: 44, fontSize: 16, fontFamily: fonts.body, color: c.ink }, NO_RING]} />
                </View>
                {coRes.map((o) => (
                  <Pressable key={o.id} onPress={() => { if (co.length >= 4) { toast("up to 4 co-hosts per event"); return; } setCo([...co, o.id]); setCoQ(""); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
                    <Avatar name={o.name} path={o.logo_path} id={o.id} size={32} square bg={o.color} />
                    <T size={14} weight="body" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
                    <Icon name="plus" size={13} color={c.ink} />
                  </Pressable>
                ))}
                {coQ.trim().length > 1 && !coRes.length ? <T size={13} color={c.muted}>nothing called that yet</T> : null}
              </Panel>
            ) : null}
            <ValueRow label="comments" value={comments === "on" ? "on" : "off"} muted={comments !== "on"} onPress={() => setComments(comments === "on" ? "off" : "on")} />
            {hostOrg ? <ValueRow label="a dj or photographer" value="find one" muted onPress={() => router.push("/talent" as never)} /> : null}
          </>
        ) : null}
      </View>
      <FormCard style={{ borderTopWidth: 0 }}>
        {(hostOrg)?.kind === "greek" ? (
          <View style={{ marginHorizontal: 16, paddingVertical: 6, borderTopWidth: 0, borderTopColor: c.div }}>
            <LineRow label="rush event" sub={rush ? "on the rush calendar for everyone rushing · whoever checks in lands on your rush list" : "put it on the rush calendar, and add whoever checks in to your rush list"}
              right={<Toggle on={rush} onPress={() => { const n = !rush; setRush(n); if (n) setSees("campus"); }} label="Rush event" />} />
          </View>
        ) : null}
        <View style={{ gap: 10, marginHorizontal: 16, paddingVertical: sees === "campus" && !rush ? 0 : 14, borderTopWidth: sees === "campus" && !rush ? 0 : 1, borderTopColor: c.div }}>
          {sees === "campus" && rush ? <T size={12} weight="body" color={c.muted} center>{rush ? "on the campus feed and the rush calendar, so people who aren't members can find it and rsvp" : "reaches followers first, then everyone as it picks up"}</T> : null}
          {rush && sees !== "campus" ? <T size={12} weight="semi" color={c.roseInk} center>people rushing won't see it unless it's campus</T> : null}
          {sees === "org" ? <T size={12} weight="body" color={c.muted} center>only {hostOrg?.name ?? "your org"}'s members see it</T> : null}
          {sees === "invite" ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 2 }}><T size={14} weight="body">who's invited</T><T size={12} weight="semi" color={c.roseInk}>{inv.length || invMembers ? `${inv.length + (invMembers ? 1 : 0)} picked` : "nobody yet"}</T></View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, borderBottomWidth: 1, borderBottomColor: c.div }}>
                <Icon name="search" size={15} color={c.muted} />
                <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search friends" value={invQ} onChangeText={setInvQ} placeholder="search people and groups" placeholderTextColor={c.ph} style={{ flex: 1, minHeight: 38, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
              </View>
              {hostOrg ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  <Pressable onPress={() => setInvMembers(!invMembers)} style={{ minHeight: 34, paddingLeft: 4, paddingRight: 12, borderRadius: rad.sm, ...pk(c, invMembers), flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{ width: 26, height: 26, borderRadius: rad.sm, ...polished(c), alignItems: "center", justifyContent: "center" }}><T size={9} weight="semi">ALL</T></View>
                    <T size={12} weight="semi" color={invMembers ? c.bg : c.ink} asis>all members of {hostOrg.name}</T>
                  </Pressable>
                </View>
              ) : null}
              {people.map((p: any, i: number) => {
                const on = inv.includes(p.id);
                return (
                  <Pressable key={p.id} onPress={() => setInv(on ? inv.filter((x) => x !== p.id) : [...inv, p.id])} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
                    <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={32} />
                    <T size={14} weight="body" asis lines={1} style={{ flex: 1 }}>{p.full_name}</T>
                    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? c.rose : c.line, backgroundColor: on ? c.rose : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={11} color={fx.cream} stroke={3} /> : null}</View>
                  </Pressable>
                );
              })}
              {!people.length ? <T size={12.5} color={c.muted}>{fq ? "no friends called that" : "add friends to invite them here"}</T> : null}
            </View>
          ) : null}
        </View>
        {cover || clip ? (
          <View style={{ gap: 12, marginHorizontal: 16, paddingVertical: 14, borderTopWidth: 0, borderTopColor: c.div }}>
            {cover || clip ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>
                {cover ? (
                  <Pressable accessibilityLabel="Remove photo" onPress={() => { setCover(null); setCoverIsFlyer(false); }}>
                    <Image source={{ uri: cover }} style={{ width: 40, height: 40, borderRadius: rad.sm }} contentFit="cover" />
                    <View style={{ position: "absolute", right: -5, top: -5, width: 18, height: 18, borderRadius: 9, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={9} color={c.bg} stroke={3} /></View>
                  </Pressable>
                ) : null}
                <View><Label icon="camera">{cover ? (coverIsFlyer ? "flyer" : "photo") : clip ? "video" : "add media"}</Label><T size={11} weight="body" color={c.muted} style={{ marginLeft: 26 }}>{cover || clip ? (coverIsFlyer ? "tap flyer to edit it" : clip ? "plays on the event, in the feed too" : "shows on the event") : "a short video gets the most looks · under a minute"}</T></View>
              </View>
              <Pressable onPress={() => setFlyAsk(true)} style={{ height: 44, paddingHorizontal: 12, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 7, ...polished(c) }}><Icon name="folder" size={14} color={c.ink} /><T size={13} weight="semi">flyer</T></Pressable>
              <Pressable onPress={pickMedia} style={{ height: 44, paddingHorizontal: 12, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 7, ...polished(c) }}><Icon name="camera" size={14} color={c.ink} /><T size={13} weight="semi">photo/video</T></Pressable>
            </View>
            ) : null}
            {clip ? <View style={{ gap: 6 }}><Clip uri={clip.uri} /><T size={13} weight="semi" color={c.muted2} onPress={() => setClip(null)}>remove video</T></View> : null}
          </View>
        ) : null}
      </FormCard>
      {/* how the post will read in the feed, before you post it: when, the name, where */}
      {title.trim().length >= 2 && when.at ? (
        <View style={{ gap: 5, paddingHorizontal: 4 }}>
          <T size={12} weight="black" color={c.muted2}>how it will look</T>
          <View style={{ borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
            {cover ? <Image source={{ uri: cover }} style={{ height: 96 }} contentFit="cover" /> : null}
            <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 3 }}>
              <T size={12.5} weight="black" color={c.muted2} asis>{`${dayLabel(when.at)} · ${timeLabel(when.at)}`}</T>
              <T size={17} weight="display" asis lines={2}>{title.trim()}</T>
              {where.place.trim() ? <T size={13.5} color={c.muted2} asis lines={1}>{where.place.trim()}</T> : null}
            </View>
          </View>
        </View>
      ) : null}
      <Sheet open={flyAsk} onClose={() => setFlyAsk(false)} title="flyer">
        <View>
          {([["camera", "i have a flyer", "add a photo of it and we fill in the event", () => { setFlyAsk(false); setTipOpen(true); }], ["edit", "make one", "a flyer with a QR code that opens this event", () => { setFlyAsk(false); setFlyOpen(true); }]] as const).map(([icon, t, sub, go]) => (
            <Pressable key={t} accessibilityRole="button" onPress={go} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, opacity: pressed ? 0.7 : 1 })}>
              <Icon name={icon} size={19} color={c.ink} />
              <View style={{ flex: 1 }}><T size={15.5} weight="bold">{t}</T><T size={12.5} color={c.muted2}>{sub}</T></View>
            </Pressable>
          ))}
        </View>
      </Sheet>
      <Sheet open={repOpen} onClose={() => setRepOpen(false)} title="repeats">
        {(() => {
          const base = when.at ?? new Date(Date.now() + 86400e3);
          const day = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][base.getDay()];
          const fill = (step: number) => { if (!when.at) setWhen({ at: base, end: null }); setSeries(true); setDates([1, 2, 3, 4].map((n) => ({ at: new Date(base.getTime() + n * step * 86400e3), t: "" }))); setRepOpen(false); };
          const rows: [string, boolean, () => void][] = [
            ["doesn't repeat", !series, () => { setSeries(false); setDates([]); setRepOpen(false); }],
            [`weekly on ${day}`, false, () => fill(7)],
            [`every other ${day}`, false, () => fill(14)],
            ["pick the dates myself", false, () => { setSeries(true); if (!dates.length) setDates([{ at: new Date(base.getTime() + 7 * 86400e3), t: "" }]); setRepOpen(false); }],
          ];
          return rows.map(([label, on, go], i) => (
            <Pressable key={label} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={go}
              style={({ pressed }) => ({ height: 52, flexDirection: "row", alignItems: "center", borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.6 : 1 })}>
              <T size={16} weight={on ? "bold" : "body"} style={{ flex: 1 }}>{label}</T>
              <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? c.ink : c.line, alignItems: "center", justifyContent: "center" }}>{on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.ink }} /> : null}</View>
            </Pressable>
          ));
        })()}
      </Sheet>
      {flyOpen ? <Suspense fallback={null}><FlyerMaker open={flyOpen} onClose={() => setFlyOpen(false)} org={hostOrg ? { name: hostOrg.name, category: hostOrg.category ?? hostOrg.kind, logo: hostOrg.logo_path ? publicUrl("media", hostOrg.logo_path) : null } : null}
        ctx={{ title: title.trim(), when: (when.at ?? new Date()).toLocaleString("en", { weekday: "short", hour: "numeric", minute: (when.at ?? new Date()).getMinutes() ? "2-digit" : undefined }).toLowerCase().replace(",", ""), place: where.place.trim(), free: food.trim() || hl.join(" · "), host: (me.data?.full_name ?? "").split(" ")[0].toLowerCase(), details: body, dates: [], link: `https://${process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app"}/f/${flyCode}` }}
        onTitle={(t) => { if (!title.trim()) setTitle(t); }} onUse={(url) => { setCover(url); setCoverIsFlyer(true); }} /></Suspense> : null}
      <MoneySetup org={hostOrg} open={moneyOpen} onClose={() => setMoneyOpen(false)} onDone={() => { setMoneyOpen(false); setMoney(true); setTix(true); qc.invalidateQueries({ queryKey: ["myOrgs"] }); }} />
      <Sheet open={laterOpen} onClose={() => setLaterOpen(false)} title="post it later" sub="only you and your officers see it until then">
        <DatePick value={later ?? new Date(Date.now() + 86400e3)} onChange={setLater} onClose={() => setLaterOpen(false)} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          {later ? <Pressable onPress={() => { setLater(null); setLaterOpen(false); }} style={{ height: 44, paddingHorizontal: 18, borderRadius: rad.md, ...pol(c, c.soft), justifyContent: "center" }}><T size={14} weight="semi">post now instead</T></Pressable> : null}
          <Pressable onPress={() => { if (!later) setLater(new Date(Date.now() + 86400e3)); setLaterOpen(false); }} style={{ flex: 1, height: 44, borderRadius: rad.md, ...pol(c, c.ink), alignItems: "center", justifyContent: "center" }}><T size={14} weight="semi" color={c.bg}>done</T></Pressable>
        </View>
      </Sheet>
    </>
  );
  return <>{frame(body_, { onBlocked: () => (title.trim().length < 2 ? nudge("title") : !when.at ? toast("pick a time") : undefined), label: later ? `schedule · ${dayLabel(later)}` : title.trim().length >= 2 && !when.at ? "pick a time" : series && dates.length ? `post ${dates.length + 1} events` : "post event", ready, busy, onPost: post, scheduled: !!later, onSchedule: () => setLaterOpen(true) })}</>;
}
