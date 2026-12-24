// Part of the posting sheet (app/compose.tsx). Split out of one 1,500-line file on Dec 20.
import { postPollSet } from "@/components/PostPoll";
import { polished, pol, picked as pk, cardFill } from "@/lib/frost";
import { rulesOk } from "@/components/RulesCheck";
import { showDone } from "@/components/DoneOverlay";
import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View, ScrollView } from "react-native";
import { Chip, Hair } from "@/components/compose/kit";
import { Icon } from "@/components/Icon";
import { Avatar, Row, Sheet, T, useToast } from "@/components/ui";
import { useMe, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { RIDE_WORDS } from "@/lib/pins";
import { LISTING, guessType, type PType } from "@/lib/postType";
import { friendlyError, uploadImage, uploadVideo } from "@/lib/supabase";
import * as ImagePicker from "expo-image-picker";
import { fonts, useColors, rad } from "@/lib/theme";
import { Audience, HeadRow, HostMenu, NO_RING, PTYPES, SERVICE_GUESS, afterPost, pickPhotos } from "./shared";
import type { FormProps } from "./shared";
import { Choice } from "./kit";


export function PostForm({ frame, report, restore, setKind }: FormProps) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const school = useSchool();
  const me = useMe();
  const lp = useLocalSearchParams<{ what?: string; name?: string }>();
  const start: PType | null = lp.what === "service" || lp.what === "place" || lp.what === "deal" || lp.what === "sell" ? lp.what : lp.what === "idea" ? "wish" : null;
  const [type, setType] = useState<PType>(start ?? "ask");
  const [chosen, setChosen] = useState(!!start);   // picked by hand: stop guessing
  const [title, setTitle] = useState(restore?.kind === "post" ? restore.title : lp.name ? String(lp.name).slice(0, 80) : "");
  const [body, setBody] = useState(restore?.kind === "post" ? restore.body : "");
  const [where, setWhere] = useState("");
  const [price, setPrice] = useState("");
  const [minutes, setMinutes] = useState("");
  // the kind of service: guessed from the words until you pick one yourself (Dec 22)
  const [svcCat, setSvcCat] = useState<api.ServiceCategory | null>(null);
  const svcGuess = SERVICE_GUESS.find(([re]) => re.test(`${title} ${body}`))?.[1] ?? "other";
  const [trade, setTrade] = useState<string | null>(null);   // sell: what you would take in trade, instead of (or as well as) money
  const bodyRef = useRef<import("react").ComponentRef<typeof TextInput>>(null);   // return in the headline drops you into the details
  const [photo, setPhoto] = useState<string | null>(null);
  const [clip, setClip] = useState<{ uri: string; mime?: string | null } | null>(null);   // a short video instead of a photo (ordinary posts only)
  const [sending, setSending] = useState("");   // what the post button says while a big file goes up
  const [busy, setBusy] = useState(false);
  const [interest, setInterest] = useState<string | null>(null);
  const [whereOpen, setWhereOpen] = useState(false);
  const mineInt = ((me.data)?.interests ?? []) as string[];
  useEffect(() => { report({ title, body }); }, [title, body, report]);
  // as you type, the type follows your words until you pick one yourself
  useEffect(() => { if (chosen) return; const g = guessType(`${title} ${body}`); if (g) setType(g); }, [title, body, chosen]);
  // "$15" in the words fills the price, until you type one yourself
  const priceTyped = useRef(false);
  useEffect(() => { if (priceTyped.current) return; const m = /\$\s?(\d+(?:\.\d{1,2})?)/.exec(`${title} ${body}`); if (m) setPrice(m[1]); }, [title, body]);
  const T_ = PTYPES.find((x) => x.key === type)!;
  const listing = LISTING.includes(type);
  const schoolName = (school.data)?.short_name ?? "your school";
  const shout = type === "shoutout";
  const free = /\bfree\b/i.test(`${title} ${body}`);
  const ready = shout ? title.trim().length >= 2 && body.trim().length >= 4 : type === "place" || type === "deal" ? title.trim().length >= 2 && body.trim().length >= 3 : type === "sell" ? title.trim().length >= 3 && (price.trim() !== "" || !!trade?.trim()) : title.trim().length >= 3;
  const done = (msg: string, link?: string) => { report({ title: "", body: "" }); const [t1, ...rest] = msg.split(" · "); showDone({ title: t1 === "posted" ? "posted" : t1, sub: rest.join(" · ") || "it's on home", action: link ? { label: "see it", onPress: () => router.push(link as never) } : undefined }); afterPost(); };
  // one post per tap: the checks before posting take a moment, and a second tap in that moment would post twice
  const going = useRef(false);
  const post = async () => { if (going.current) return; going.current = true; try { await postNow(); } finally { going.current = false; } };
  const postNow = async () => {
    if (!(await rulesOk())) return;   // the first time only: what a mod checks for, and go back or post
    if (RIDE_WORDS.test(title + " " + body)) { toast("ride posts aren't allowed on rally"); return; }
    setBusy(true);
    try {
      if (shout) {
        await api.shoutoutPost(title.trim(), where.trim() || null, body.trim());
        qc.invalidateQueries({ queryKey: ["shoutouts"] });
        done("posted · it's on home", "/shoutouts");
      } else if (type === "sell") {
        const photo_paths = photo ? [await uploadImage("media", photo, "listings")] : [];
        await api.createListing({ kind: "item", title: title.trim(), price_cents: Math.round(Number(price || 0) * 100), trade_for: trade?.trim() || null, category: "other", description: body.trim() || undefined, location_name: where.trim() || undefined, photo_paths });
        qc.invalidateQueries({ queryKey: ["listings"] });
        done("listed · it's on the market", "/market");
      } else if (type === "service") {
        const cat = svcCat ?? svcGuess;
        const photo_paths = photo ? [await uploadImage("media", photo, "listings")] : [];   // the picture was picked but never saved before
        const id = await api.createService({ photo_paths, title: title.trim(), description: body.trim() || undefined, category: cat, price_cents: Math.round(Number(price || 0) * 100), duration_min: Math.min(480, Math.max(10, Number(minutes || 30))), location_name: where.trim() || undefined });
        qc.invalidateQueries({ queryKey: ["services"] });
        done("listed · people can book you from campus", `/service/${id}`);
      } else if (type === "wish") {
        const id = await api.wishPost(title.trim().slice(0, 100), body.trim(), "other", true);
        qc.invalidateQueries({ queryKey: ["wishes"] });
        done("it's on the campus wishlist · people can upvote it now", `/wish/${id}`);
      } else if (type === "place" || type === "deal") {
        await api.suggestCampus(type, `${title.trim()}${where.trim() ? ` · ${where.trim()}` : ""}\n${body.trim()}`);
        done("added · a moderator approves it, usually within a day or two. we'll let you know when it's up");
      } else {
        const tag: api.PostTag = type === "psa" ? "headsup" : type === "opening" ? "opportunity" : "ask";
        if (clip) setSending("uploading the video…");
        const path = clip ? await uploadVideo(clip.uri, "posts", clip.mime) : photo ? await uploadImage("media", photo, "posts") : null;
        const made = await api.postToCampus(tag, title, body, path, interest);
        // the poll goes on once the post exists; if it can't, the post still stands
        if (pollOpts.length >= 2) await postPollSet(made.id, pollOpts).catch(() => toast("posted, but the poll didn't save"));
        qc.invalidateQueries({ queryKey: ["feed"] }); qc.invalidateQueries({ queryKey: ["taggedPosts"] }); qc.invalidateQueries({ queryKey: ["pageCounts"] });
        done(type === "opening" ? "posted · it's on opportunities too" : "posted", `/post/${made.id}`);
      }
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); setSending(""); }
  };
  const dest = type === "sell" ? "the market" : type === "service" ? "campus · help" : type === "wish" ? "the campus wishlist" : type === "place" ? "campus · places" : type === "deal" ? "campus · deals" : interest ? interest.toLowerCase() : `everyone at ${schoolName}`;
  // a quick poll: only on a plain post (a question or news), two to four options
  const [poll, setPoll] = useState<string[] | null>(null);
  const plain = type === "ask" || type === "psa" || type === "opening";
  const pollOpts = plain && poll ? poll.map((x) => x.trim()).filter(Boolean) : [];
  const [kindsOpen, setKindsOpen] = useState(false);
  const moreKind = !(["ask", "psa", "shoutout", "sell"] as string[]).includes(type) && (chosen || !!title || !!body);
  const label = type === "sell" || type === "service" ? "list it" : type === "wish" ? "add to the wishlist" : type === "place" || type === "deal" ? "add to campus" : "post";
  // flat, like the other forms: the headline big, the details under it with no line or card between (Dec 21)
  const box = {} as const;
  const input = (h: number) => [{ minHeight: h, paddingHorizontal: 16, fontSize: 15.5, fontFamily: fonts.body, color: c.ink }, NO_RING];
  const body_ = (
    <>
      {/* the same slim "posting as" line as the event and task forms, so all three start the same way (Dec 22) */}
      {/* the same top as an event or a task: who is posting, then a line (Dec 22) */}
      {/* the same first row as every tab: who it's from, and who sees it (the pill opens where it goes) */}
      <HeadRow left={<HostMenu fixed />} right={<Audience label={dest} title="where it goes" onPress={() => setWhereOpen(true)} />} />
      <Hair inset={0} />
      {/* the words */}
      <View style={{ ...box, overflow: "hidden" }}>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel={shout ? "Who you're thanking" : "Headline"} value={title} onChangeText={(v) => setTitle(v.slice(0, shout ? 60 : 100))} placeholder={chosen || title || body ? T_.ph : "what's up?"} placeholderTextColor={c.ph}
          returnKeyType="next" blurOnSubmit={false} onSubmitEditing={() => bodyRef.current?.focus()}
          style={[{ minHeight: 46, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 2, fontSize: 21, fontFamily: fonts.displayBold, color: c.ink }, NO_RING]} />
        {shout || type === "place" || type === "deal" || type === "sell" || type === "service" ? (
          <>
            <Hair />
            <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Where" value={where} onChangeText={(v) => setWhere(v.slice(0, 80))} placeholderTextColor={c.ph}
              placeholder={shout ? "where they work or how you know them (optional)" : type === "place" || type === "deal" ? "where · an address or a building" : type === "sell" ? "pickup spot (optional)" : "where · e.g. Folsom Library (optional)"} style={input(46)} />
          </>
        ) : null}
        {type === "sell" || type === "service" ? (
          <>
            <Hair />
            <View style={{ flexDirection: "row" }}>
              <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Price in dollars" value={price} onChangeText={(v) => { priceTyped.current = true; setPrice(v.replace(/[^0-9.]/g, "").slice(0, 7)); }} keyboardType="decimal-pad" placeholder={type === "sell" ? "price $ (0 if free)" : "price $"} placeholderTextColor={c.ph} style={[...input(46), { flex: 1 }]} />
              {type === "sell" ? (
                <Pressable accessibilityRole="switch" accessibilityState={{ checked: trade !== null }} onPress={() => setTrade(trade === null ? "" : null)} style={{ paddingHorizontal: 16, justifyContent: "center", borderLeftWidth: 1, borderLeftColor: c.div }}>
                  <T size={13.5} weight="bold" color={c.roseInk}>{trade === null ? "or trade" : "no trade"}</T>
                </Pressable>
              ) : null}
              {type === "service" ? <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Minutes" value={minutes} onChangeText={(v) => setMinutes(v.replace(/\D/g, "").slice(0, 3))} keyboardType="number-pad" placeholder="how long · minutes" placeholderTextColor={c.ph} style={[...input(46), { flex: 1, borderLeftWidth: 1, borderLeftColor: c.div }]} /> : null}
            </View>
            {type === "service" ? (
              <>
                <Hair />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6, paddingHorizontal: 12, paddingVertical: 9 }}>
                  {api.SERVICE_CATEGORIES.map((k) => <Choice key={k} label={k} on={(svcCat ?? svcGuess) === k} onPress={() => setSvcCat(k)} />)}
                </ScrollView>
              </>
            ) : null}
            {type === "sell" && trade !== null ? (
              <>
                <Hair />
                <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="What you would trade for" value={trade} onChangeText={(v) => setTrade(v.slice(0, 80))} placeholder="what would you take? e.g. a desk lamp" placeholderTextColor={c.ph} style={input(46)} />
              </>
            ) : null}
          </>
        ) : null}
        {shout || type === "place" || type === "deal" || type === "sell" || type === "service" ? <Hair /> : null}
        <TextInput ref={bodyRef} maxFontSizeMultiplier={1.3} accessibilityLabel={shout ? "What they did" : "Details"} value={body} onChangeText={(v) => setBody(v.slice(0, shout ? 280 : 1000))} placeholder={chosen || title || body ? T_.details : "a question, news, a thank-you, something you're selling or offering"} placeholderTextColor={c.ph} multiline
          style={[{ minHeight: 80, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10, fontSize: 15.5, fontFamily: fonts.body, color: c.ink, textAlignVertical: "top" }, NO_RING]} />
      </View>
      {/* under the words: the photo button, then what kind of post it is as one row of chips. one tap picks a kind,
          a second tap on it clears it. nothing has to be picked before you can post (Dec 24: the kinds used to hide
          behind "add a type", and who-sees-it sat here too; that is the pill at the top now) */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, minHeight: 36 }}>
          {shout || type === "wish" || type === "place" || type === "deal" || photo || clip ? null : (
            <Pressable accessibilityRole="button" accessibilityLabel="Add a photo" onPress={async () => {
              if (type === "sell" || type === "service") { const got = await pickPhotos(1); if (got[0]) setPhoto(got[0]); return; }
              const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], quality: 0.85 });
              if (r.canceled) return;
              const a = r.assets[0];
              if (a.type === "video" || /^video\//.test(a.mimeType ?? "")) {
                if ((a.duration ?? 0) > 61_000) { toast("keep the video under a minute"); return; }
                if ((a.fileSize ?? 0) > 50 * 1024 * 1024) { toast("that video is too big · trim it or record at a lower quality"); return; }
                setClip({ uri: a.uri, mime: a.mimeType });
              } else setPhoto(a.uri);
            }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 6, opacity: pressed ? 0.6 : 1 })}>
              <Icon name="camera" size={18} color={c.roseInk} />
            </Pressable>
          )}
        {plain ? (
          <Pressable accessibilityRole="button" accessibilityState={{ selected: !!poll }} accessibilityLabel={poll ? "Remove the poll" : "Add a poll"} onPress={() => setPoll(poll ? null : ["", ""])}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: poll ? c.ink : "transparent", opacity: pressed ? 0.6 : 1 })}>
            <Icon name="poll" size={17} color={poll ? c.bg : c.roseInk} />{poll ? <T size={13} weight="semi" color={c.bg}>poll</T> : null}
          </Pressable>
        ) : null}
      </View>
      {plain && poll ? (
        <View style={{ gap: 6, paddingHorizontal: 6 }}>
          {poll.map((o, i) => (
            <TextInput key={i} maxFontSizeMultiplier={1.3} accessibilityLabel={`Option ${i + 1}`} value={o} onChangeText={(v) => setPoll(poll.map((y, k) => (k === i ? v.slice(0, 60) : y)))} placeholder={`option ${i + 1}`} placeholderTextColor={c.ph}
              style={[{ height: 42, borderRadius: rad.sm, backgroundColor: c.soft, paddingHorizontal: 12, fontSize: 15.5, fontFamily: fonts.body, color: c.ink }, NO_RING]} />
          ))}
          {poll.length < 4 ? <Pressable hitSlop={6} onPress={() => setPoll([...poll, ""])}><T size={13} weight="bold" color={c.roseInk}>add an option</T></Pressable> : null}
        </View>
      ) : null}
      {/* four kinds that fit on one line, words only, and "more" for the rest (a service, a wish, a place, a deal,
          an opening). the kind it guessed from your words shows picked too; tapping one you picked lets go of it and
          the form goes back to a plain post */}
      <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 2 }}>
        {(["ask", "psa", "shoutout", "sell"] as PType[]).map((k) => {
          const on = k === type && (chosen || !!title || !!body);
          return <Choice key={k} grow label={({ ask: "question", psa: "news" } as Record<string, string>)[k] ?? k} on={on} onPress={() => { if (on && chosen) { setChosen(false); setType(guessType(`${title} ${body}`) ?? "ask"); } else { setType(k); setChosen(true); } }} />;
        })}
        <Choice grow label={moreKind ? T_.label : "more"} on={moreKind} onPress={() => setKindsOpen(true)} />
      </View>
      <Sheet open={kindsOpen} onClose={() => setKindsOpen(false)} title="what is it?">
        <View>
          {PTYPES.filter((x) => !["ask", "psa", "shoutout", "sell"].includes(x.key)).map((x) => (
            <Pressable key={x.key} accessibilityRole="radio" accessibilityState={{ selected: chosen && x.key === type }} onPress={() => { if (chosen && x.key === type) { setChosen(false); setType(guessType(`${title} ${body}`) ?? "ask"); } else { setType(x.key); setChosen(true); } setKindsOpen(false); }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, opacity: pressed ? 0.7 : 1 })}>
              <Icon name={x.icon} size={18} color={c.ink} />
              <T size={15.5} weight={chosen && x.key === type ? "black" : "bold"} asis style={{ flex: 1 }}>{x.label}</T>
              {chosen && x.key === type ? <Icon name="check" size={16} color={c.ink} stroke={2.6} /> : null}
            </Pressable>
          ))}
        </View>
      </Sheet>
      {/* a PSA about something happening right now (free food, lost and found) can sit on the map for a few hours, and
          free stuff on the map shows up in "free right now" on home */}
      {type === "psa" ? (
        <Pressable accessibilityRole="button" onPress={() => setKind?.("pin")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: c.soft, opacity: pressed ? 0.8 : 1 })}>
          <Icon name="pin" size={16} color={c.butterInk} />
          <View style={{ flex: 1 }}><T size={14} weight="black" color={c.butterInk}>{free ? "free right now?" : "happening right now?"}</T><T size={12.5} color={c.butterInk}>{free ? "drop it on the map · it shows in free right now on home, and ends on its own" : "put it on the map for a few hours instead"}</T></View>
          <Icon name="chevron" size={12} color={c.butterInk} />
        </Pressable>
      ) : null}
      {shout || type === "wish" || type === "place" || type === "deal" ? null : (
        <View style={{ gap: 6 }}>
          <Row gap={6}>
            {clip ? (
              <View>
                <View style={{ width: 64, height: 64, borderRadius: rad.md, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="film" size={20} color={c.bg} /></View>
                <Pressable hitSlop={8} accessibilityLabel="Remove video" onPress={() => setClip(null)} style={{ position: "absolute", right: -6, top: -6, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.card, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={9} color={c.bg} stroke={3} /></Pressable>
              </View>
            ) : null}
            {photo ? (
              <View>
                <Image source={{ uri: photo }} style={{ width: 64, height: 64, borderRadius: rad.md }} />
                <Pressable hitSlop={8} accessibilityLabel="Remove photo" onPress={() => setPhoto(null)} style={{ position: "absolute", right: -6, top: -6, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.card, ...pol(c, c.ink), alignItems: "center", justifyContent: "center" }}><Icon name="close" size={9} color={c.bg} stroke={3} /></Pressable>
              </View>
            ) : null}
          </Row>
        </View>
      )}
      <Sheet open={whereOpen} onClose={() => setWhereOpen(false)} title={listing ? "where it goes" : "where should it go?"} sub={listing ? "listings stay up on the campus page" : undefined}>
        <View style={{ gap: 8 }}>
          {listing ? (
            <T size={14} color={c.muted2}>{type === "sell" ? "it goes on the market, where people message you about it." : type === "service" ? "it goes under help on campus, where people book a time with you." : type === "wish" ? "it goes on the campus wishlist without your name, for everyone to upvote." : type === "opening" ? "it goes in the feed and on opportunities." : "a moderator checks it, usually within a day or two, then it's on the campus page."}</T>
          ) : (
            <>
              {[null, ...mineInt].map((n) => {
                const on = interest === n;
                return (
                  <Pressable key={n ?? "all"} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { setInterest(n); setWhereOpen(false); }}
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
                    <View style={{ flex: 1 }}>
                      <T size={15} weight="bold" asis>{n ? n.toLowerCase() : `everyone at ${schoolName}`}</T>
                      <T size={12.5} color={c.muted2}>{n ? "in the feed, and on its interest page" : "the campus feed"}</T>
                    </View>
                    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 0 : 1.5, borderColor: c.grey1, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
                  </Pressable>
                );
              })}
              {!mineInt.length ? <T size={12.5} color={c.muted2}>pick interests on your profile to post to their pages too</T> : null}
            </>
          )}
        </View>
      </Sheet>
    </>
  );
  return <>{frame(body_, { onBlocked: () => toast(type === "sell" && title.trim().length >= 3 ? "add a price (0 if it's free), or what you'd trade for" : shout ? "say who, and what they did" : "say a bit more first"), label, ready, busy, onPost: post, scheduled: false, onSchedule: () => toast("posts go up right away") })}</>;
}
