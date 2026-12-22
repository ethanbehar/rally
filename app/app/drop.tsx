import { router } from "expo-router";
import { polished, pol } from "@/lib/frost";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { PickTally, sideColors } from "@/components/DropTally";
import { dropPrompt, showDropCard } from "@/components/DropCard";
import { DropNotesRow, NoteWall, SplitBoard, answeredLine, type DropFriend } from "@/components/DropNotes";
import { PhotoWeekSheet, PotwPair, PotwDone } from "@/components/PhotoWeekSheet";
import { useMe } from "@/hooks/data";
import { FlagSheet, type FlagTarget } from "@/components/FlagSheet";
import { Avatar, Loading, Screen, T, useToast } from "@/components/ui";
import { useDailyDrop } from "@/hooks/data";
import * as api from "@/lib/api";
import { MUSIC_HINT, isMusicLink } from "@/lib/music";
import { Song } from "@/components/Song";
import { friendlyError } from "@/lib/supabase";
import { ago } from "@/lib/format";
import { fonts, useColors, rad } from "@/lib/theme";

/** Today's question, everyone's answers once you've given yours, and the week behind it. */
export default function Drop() {
  const c = useColors();
  const toast = useToast();
  const drop = useDailyDrop();
  const week = useQuery({ queryKey: ["dropWeek"], queryFn: api.dropWeek });
  const [text, setText] = useState("");
  const post = async (body: string) => { try { await api.answerDrop(body); setText(""); drop.refetch(); } catch (e) { toast(friendlyError(e)); } };
  const d = drop.data;
  const [past, setPast] = useState(false);
  const [idea, setIdea] = useState("");
  const [ideaOpen, setIdeaOpen] = useState(false);
  const [flag, setFlag] = useState<FlagTarget>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const me = useMe();
  const pair = useQuery({ queryKey: ["potwPair"], queryFn: api.potwPair, enabled: d?.kind === "vote" });
  const st = d?.potw?.status ?? null;
  const friendsToday = ((d?.friends ?? []).filter((f) => f.user)) as DropFriend[];
  dropPrompt.now = d?.prompt ?? "";
  return (
    <Screen title="daily drop">
      {d && (d.kind === "photo" || d.kind === "vote") ? (
        <View style={{ padding: 18, borderRadius: rad.lg, backgroundColor: c.butter, gap: 12 }}>
          <T size={13} weight="display" color={c.butterInk}>photo of the week</T>
          <T size={24} weight="display" asis style={{ lineHeight: 29 }}>{d.prompt}</T>
          {d.kind === "vote" ? (
            <>
              {d.theme ? <T size={13.5} color={c.butterInk} asis>{d.theme} · tap your pick</T> : null}
              {(pair.data ?? []).length === 2 ? <PotwPair pair={pair.data as any} onDone={() => { pair.refetch(); drop.refetch(); }} height={170} />
                : (st?.my_votes ?? 0) > 0 || pair.isFetched ? (st?.entries ?? 2) > 1 ? <PotwDone votes={st?.my_votes ?? 0} /> : <T size={13.5} weight="bold" color={c.butterInk}>not enough photos to vote on yet</T> : null}
            </>
          ) : (
            <>
              <T size={13.5} color={c.butterInk}>send by friday. winner is the home banner.</T>
              <Pressable onPress={() => setPhotoOpen(true)} style={({ pressed }) => ({ height: 44, borderRadius: rad.md, ...pol(c, st?.entered ? c.card : c.ink), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: pressed ? 0.8 : 1 })}>
                <Icon name="camera" size={17} color={st?.entered ? c.ink : c.bg} /><T size={15} weight="bold" color={st?.entered ? c.ink : c.bg}>{st?.entered ? "swap your photo" : "pick a photo"}</T>
              </Pressable>
            </>
          )}
        </View>
      ) : !d ? <Loading /> : (
        <View style={{ padding: 18, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, gap: 12 }}>
          <T size={13} weight="display" color={c.muted2}>today</T>
          <T size={24} weight="display" asis style={{ lineHeight: 29 }}>{d.prompt}</T>
          {d.kind === "pick" && d.options ? (
            <View style={{ gap: 8 }}>
              {d.mine && d.options.length === 2 ? <SplitBoard options={d.options} tally={d.tally} mine={d.mine} friends={friendsToday} /> : <PickTally options={d.options} tally={d.tally} mine={d.mine} friends={d.friends} onPick={post} />}
              {d.mine ? <T size={12.5} color={c.muted2}>{Object.values(d.tally ?? {}).reduce((x, y) => x + y, 0).toLocaleString()} picked</T> : <T size={12.5} color={c.muted2}>pick one to see the tally</T>}
            </View>
          ) : d.mine && d.kind === "scale" ? (
            <View style={{ gap: 8 }}>
              {(() => {
                const t = d.tally ?? {}; const tot = Object.values(t).reduce((x, y) => x + y, 0) || 1;
                const avg = Object.entries(t).reduce((x, [k, n]) => x + Number(k) * n, 0) / tot;
                const max = Math.max(1, ...Object.values(t));
                return (
                  <>
                    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 4, height: 64 }}>
                      {Array.from({ length: 10 }, (_, i) => String(i + 1)).map((k) => <View key={k} style={{ flex: 1, height: Math.max(3, ((t[k] ?? 0) / max) * 60), borderRadius: 4, backgroundColor: d.mine === k ? c.ink : c.soft }} />)}
                    </View>
                    <View style={{ flexDirection: "row" }}>{Array.from({ length: 10 }, (_, i) => <T key={i} size={11} weight="bold" color={c.muted2} center style={{ flex: 1 }}>{i + 1}</T>)}</View>
                    <T size={13} color={c.muted2}>you said {d.mine} · campus average {avg.toFixed(1)} · {tot.toLocaleString()} answers</T>
                  </>
                );
              })()}
            </View>
          ) : d.mine ? (
            <View style={{ padding: 12, borderRadius: rad.md, backgroundColor: c.soft }}><T size={11.5} weight="black" color={c.muted2}>you said</T><T size={15} asis>{d.mine}</T></View>
          ) : d.kind === "scale" ? (
            // one to ten, tap a number
            <View style={{ flexDirection: "row", gap: 4 }}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <Pressable key={n} accessibilityLabel={`${n} out of 10`} onPress={() => post(String(n))} style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: rad.sm, ...pol(c, pressed ? c.ink : c.soft), alignItems: "center", justifyContent: "center" })}>
                  {({ pressed }) => <T size={15} weight="black" color={pressed ? c.bg : c.ink}>{n}</T>}
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1, minHeight: 48, borderRadius: rad.md, backgroundColor: c.soft, justifyContent: "center", paddingHorizontal: 12 }}>
                <TextInput maxFontSizeMultiplier={1.3} value={text} onChangeText={setText} placeholder={d.kind === "song" ? "paste a song link to hear your friends'" : "answer to see your friends'"} placeholderTextColor={c.ph} maxLength={200} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
              </View>
              <Pressable accessibilityLabel="Post your answer" disabled={!text.trim()} onPress={async () => { if (d.kind === "song" && !isMusicLink(text)) { toast(`paste ${MUSIC_HINT}`); return; } try { await api.answerDrop(text.trim()); setText(""); drop.refetch(); } catch (e) { toast(friendlyError(e)); } }} style={{ width: 48, height: 48, borderRadius: rad.md, ...pol(c, text.trim() ? c.ink : c.card), alignItems: "center", justifyContent: "center" }}><Icon name="send" size={18} color={text.trim() ? c.bg : c.muted} /></Pressable>
            </View>
          )}
        </View>
      )}
      {/* today first: what your friends said (sealed until you answer) */}
      {d ? (
        <View style={{ gap: 6 }}>
          {d.kind === "vote" ? null : <T size={13} weight="bold" color={c.muted2} asis>{friendsToday.length ? `${d.kind === "photo" ? answeredLine(friendsToday).replace("answered", "sent one") : answeredLine(friendsToday)}${(d.kind === "photo" ? st?.entered : d.mine) ? "" : d.kind === "photo" ? " · send yours to see theirs" : " · answer to read theirs"}` : "your friends today"}</T>}
          {d.kind === "photo" ? <DropNotesRow friends={friendsToday} photo hidden={!st?.entered} mine={st?.mine && me.data ? { user_id: me.data.id, body: st.mine, user: { id: me.data.id, full_name: me.data.full_name, avatar_path: me.data.avatar_path ?? null } } : null} empty="no friends have sent one yet" />
            : d.kind === "vote" ? null
            : d.mine && friendsToday.length ? null : <DropNotesRow friends={friendsToday} hidden={!d.mine} empty={d.mine ? "no friends yet today. their notes land here" : d.waiting ? `${d.waiting} ${d.waiting === 1 ? "friend has" : "friends have"} answered. answer to see what they said` : undefined} />}
          {d.kind === "pick" && d.options?.length === 2 ? null : d.kind === "text" || d.kind === "pick" || d.kind === "scale" || d.kind === "song" ? d.mine && friendsToday.length ? (
            d.kind === "song" ? <FriendAnswers friends={friendsToday} kind={d.kind} options={d.options ?? null} onHold={(f) => (f.id ? setFlag({ type: "drop", id: f.id, userId: f.user_id, name: f.user.full_name }) : null)} />
            // everything but songs (which need their player): a wall of sticky notes, not a list
            : <NoteWall friends={friendsToday} format={d.kind === "scale" ? (b) => `${b} / 10` : undefined} onHold={(f) => (f.id ? setFlag({ type: "drop", id: f.id, userId: f.user_id, name: f.user.full_name }) : null)} />
          ) : null : null}
        </View>
      ) : null}
      {/* the days before, folded away */}
      <Pressable onPress={() => setPast(!past)} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10, height: 34 }}>
        <T size={13} weight="bold" color={c.muted2} style={{ flex: 1 }}>earlier this week{(week.data ?? []).length ? ` · ${(week.data ?? []).length}` : ""}</T>
        <View style={{ transform: [{ rotate: past ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={12} color={c.muted2} /></View>
      </Pressable>
      {past ? (week.data ?? []).map((w) => (
        <View key={w.day} style={{ padding: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 3 }}>
          <T size={11.5} weight="bold" color={c.faint}>{new Date(w.date).toLocaleDateString("en", { weekday: "long" }).toLowerCase()}{w.others ? ` · ${w.others} friend${w.others > 1 ? "s" : ""} answered` : ""}</T>
          <T size={15} weight="bold" asis>{w.prompt}</T>
          <T size={14} color={w.mine ? c.ink : c.muted2} asis>{w.mine ?? (/photo of the week/.test(w.prompt) ? "photo day" : "you skipped this one")}</T>
        </View>
      )) : null}
      {/* a question for a future day: it goes to the school's moderators */}
      {ideaOpen ? (
        <View style={{ gap: 8, marginTop: 8, padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <T size={14} weight="black">suggest a question</T>
          <TextInput maxFontSizeMultiplier={1.3} value={idea} onChangeText={setIdea} placeholder="the most underrated building on campus" placeholderTextColor={c.ph} maxLength={120} autoFocus style={{ minHeight: 44, borderRadius: rad.md, backgroundColor: c.bg, paddingHorizontal: 12, fontSize: 16, color: c.ink, fontFamily: fonts.body, outlineStyle: "none" } as object} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable onPress={() => { setIdeaOpen(false); setIdea(""); }} style={{ flex: 1, height: 42, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...polished(c) }}><T size={14} weight="bold">cancel</T></Pressable>
            <Pressable disabled={idea.trim().length < 3} onPress={async () => { try { await api.suggestDrop(idea); setIdea(""); setIdeaOpen(false); toast("sent to your school's moderators"); } catch (e) { toast(friendlyError(e)); } }} style={{ flex: 2, height: 42, borderRadius: rad.md, ...pol(c, idea.trim().length >= 3 ? c.ink : c.soft), alignItems: "center", justifyContent: "center" }}><T size={14} weight="bold" color={idea.trim().length >= 3 ? c.bg : c.muted2}>send it</T></Pressable>
          </View>
        </View>
      ) : (
        <Pressable onPress={() => setIdeaOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8, padding: 12, borderRadius: rad.md, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
          <Icon name="plus" size={14} color={c.ink} /><T size={14} weight="bold" style={{ flex: 1 }}>got a better question? suggest one</T>
        </Pressable>
      )}
      <FlagSheet target={flag} onClose={() => { setFlag(null); drop.refetch(); }} />
      <PhotoWeekSheet open={photoOpen} onClose={() => setPhotoOpen(false)} theme={d?.theme ?? st?.theme} onSent={() => drop.refetch()} />
    </Screen>
  );
}

/** What your friends said today: one tidy card each (face, name, when, their answer; a pick or a number as a small
 *  chip), newest first. Past six it folds to the six newest and a row of the rest's faces to open them all. */
function FriendAnswers({ friends, kind, options, onHold }: { friends: DropFriend[]; kind: string; options: string[] | null; onHold: (f: DropFriend) => void }) {
  const c = useColors();
  const [all, setAll] = useState(false);
  const shown = all ? friends : friends.slice(0, 6), more = friends.slice(6);
  // a pick takes its side's colour (the same as on the tally); a number out of ten is one plain colour
  const pill = (body: string) => (kind === "pick" && options ? sideColors(c, options.indexOf(body) === 1 ? 1 : 0) : { bg: c.tan, ink: c.tanInk });
  return (
    <View style={{ marginTop: 6, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
      {shown.map((f, i) => (
        <Pressable key={f.user_id} delayLongPress={320} onLongPress={() => onHold(f)} onPress={() => showDropCard({ user: f.user, body: f.body, shown: kind === "scale" ? `${f.body} / 10` : undefined })}
          style={({ pressed }) => ({ flexDirection: "row", gap: 10, alignItems: kind === "text" ? "flex-start" : "center", paddingVertical: 11, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
          <Avatar name={f.user.full_name} path={f.user.avatar_path} id={f.user.id} size={32} />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
              <T size={13.5} weight="black" asis lines={1} style={{ flexShrink: 1 }}>{f.user.full_name}</T>
              {f.created_at ? <T size={11.5} color={c.faint}>{ago(f.created_at)}</T> : null}
            </View>
            {kind === "text" ? <T size={15} asis style={{ lineHeight: 20 }}>{f.body}</T> : null}
            {kind === "song" ? <View style={{ marginTop: 6 }}><Song url={f.body} /></View> : null}
          </View>
          {kind === "text" || kind === "song" ? null : (
            <View style={{ maxWidth: "45%", height: 28, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", backgroundColor: pill(f.body).bg }}>
              <T size={13} weight="black" asis lines={1} color={pill(f.body).ink}>{kind === "scale" ? `${f.body} / 10` : f.body}</T>
            </View>
          )}
        </Pressable>
      ))}
      {more.length && !all ? (
        <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: c.div, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
          <View style={{ flexDirection: "row" }}>{more.slice(0, 4).map((f, i) => <View key={f.user_id} style={{ marginLeft: i ? -7 : 0, borderRadius: rad.md, borderWidth: 2, borderColor: c.soft }}><Avatar name={f.user.full_name} path={f.user.avatar_path} id={f.user.id} size={22} /></View>)}</View>
          <T size={13} weight="bold" style={{ flex: 1 }}>{more.length} more</T>
          <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={11} color={c.muted2} /></View>
        </Pressable>
      ) : null}
    </View>
  );
}

