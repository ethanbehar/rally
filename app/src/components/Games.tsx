// Games in a chat: connect four and tic tac toe against one person (the board is the message; tap to move), and the
// goose race for a plan's chat, where the goose that runs the shortest picks the place.
import { PersonRide } from "@/components/GooseRide";
import { polished } from "@/lib/frost";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { ActionList, Avatar, Button, Field, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const first = (n: string) => n.split(" ")[0];
export const useGamesMyTurn = () => useQuery({ queryKey: ["gamesMyTurn"], queryFn: api.gamesMyTurn, staleTime: 30_000, refetchInterval: 90_000 });

/** A piece: the first player's is pink, the second's blue. */
function Piece({ who, size }: { who: "1" | "2"; size: number }) {
  const c = useColors();
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: who === "1" ? c.rose : c.blueInk }} />;
}

/** The board, in the chat. `v` changes with every move, so it shows the newest board. */
export function GameCard({ id, v, myId }: { id: string; v: number; myId: string }) {
  const c = useColors();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["game", id, v], queryFn: () => api.gameGet(id), staleTime: Infinity });
  const [busy, setBusy] = useState(false);
  const g = q.data;
  if (!g) return <View style={{ height: 120, maxWidth: 300, borderRadius: rad.md, backgroundColor: c.soft }} />;
  const act = async (fn: () => Promise<unknown>) => {
    if (busy) return; setBusy(true);
    try { await fn(); } catch (e) { toast(friendlyError(e)); }
    setBusy(false); qc.invalidateQueries({ queryKey: ["game", id] }); qc.invalidateQueries({ queryKey: ["messages"] }); qc.invalidateQueries({ queryKey: ["gamesMyTurn"] });
  };
  if (g.kind === "goose") return <GooseRace g={g} myId={myId} act={act} />;
  const [p1, p2] = g.players;
  const nameOf = (pid: string | null) => (pid === myId ? "you" : first(g.players.find((p) => p.id === pid)?.full_name ?? "someone"));
  const mine = g.turn === myId && !g.finished;
  const status = g.finished ? (g.draw ? "a draw" : g.winner === myId ? "you won" : `${nameOf(g.winner)} won`) : mine ? "your turn" : `${nameOf(g.turn)}'s turn`;
  const header = (
    <Row gap={8}>
      <Row gap={5}><Piece who="1" size={10} /><T size={12.5} weight="bold" asis lines={1}>{p1 ? (p1.id === myId ? "you" : first(p1.full_name)) : ""}</T></Row>
      <T size={12.5} color={c.muted2}>vs</T>
      <Row gap={5}><Piece who="2" size={10} /><T size={12.5} weight="bold" asis lines={1}>{p2 ? (p2.id === myId ? "you" : first(p2.full_name)) : ""}</T></Row>
      <View style={{ flex: 1 }} />
      <View style={{ height: 22, paddingHorizontal: 8, borderRadius: rad.sm, justifyContent: "center", backgroundColor: mine ? c.alert : c.soft }}><T size={11.5} weight="black" color={mine ? c.bg : c.muted2} asis>{status}</T></View>
    </Row>
  );
  if (g.kind === "tictactoe") {
    const s = 64;
    return (
      <View style={{ alignSelf: "flex-start", padding: 12, gap: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
        <T size={14} weight="black">tic tac toe</T>
        {header}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, width: s * 3 + 8 }}>
          {g.board.split("").map((x, i) => (
            <Pressable key={i} accessibilityLabel={`Square ${i + 1}${x === "." ? "" : ", taken"}`} disabled={!mine || x !== "." || busy} onPress={() => act(() => api.gameMove(id, i))}
              style={({ pressed }) => ({ width: s, height: s, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
              {x === "." ? null : <Piece who={x as "1" | "2"} size={34} />}
            </Pressable>
          ))}
        </View>
      </View>
    );
  }
  const cell = 32, rows = Array.from({ length: 6 }, (_, r) => g.board.slice(r * 7, r * 7 + 7));
  return (
    <View style={{ alignSelf: "flex-start", padding: 12, gap: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      <T size={14} weight="black">connect four</T>
      {header}
      <View style={{ flexDirection: "row", padding: 4, gap: 2, borderRadius: rad.sm, backgroundColor: c.soft }}>
        {Array.from({ length: 7 }, (_, col) => (
          <Pressable key={col} accessibilityLabel={`Drop in column ${col + 1}`} disabled={!mine || busy || g.board[col] !== "."} onPress={() => act(() => api.gameMove(id, col))}
            style={({ pressed }) => ({ gap: 2, borderRadius: cell / 2, backgroundColor: pressed ? c.press : "transparent" })}>
            {rows.map((r, ri) => <View key={ri} style={{ width: cell, height: cell, borderRadius: cell / 2, backgroundColor: c.bg, alignItems: "center", justifyContent: "center" }}>{r[col] === "." ? null : <Piece who={r[col] as "1" | "2"} size={cell - 6} />}</View>)}
          </Pressable>
        ))}
      </View>
      {mine ? <T size={12} color={c.muted2}>tap a column to drop your piece</T> : null}
    </View>
  );
}

function GooseRace({ g, myId, act }: { g: api.Game; myId: string; act: (fn: () => Promise<unknown>) => Promise<void> }) {
  const c = useColors();
  const ran = g.players.filter((p) => p.run != null);
  const meRan = ran.some((p) => p.id === myId);
  const best = Math.max(100, ...ran.map((p) => p.run ?? 0));
  const loser = g.players.find((p) => p.id === g.loser);
  const stake = g.stake ?? "picks the place";
  return (
    <View style={{ alignSelf: "stretch", maxWidth: 320, padding: 12, gap: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      <View>
        <T size={14} weight="black">duck race</T>
        <T size={12.5} color={c.muted2} asis>the duck that runs the shortest {stake}</T>
      </View>
      {ran.map((p) => (
        <View key={p.id} style={{ gap: 3 }}>
          <Row gap={6}><T size={12.5} weight="bold" asis style={{ flex: 1 }} lines={1}>{p.id === myId ? "you" : first(p.full_name)}</T><T size={12} color={c.muted2}>{p.run} m</T></Row>
          <View style={{ height: 30, justifyContent: "center" }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft }} />
            <View style={{ position: "absolute", left: 0, height: 6, borderRadius: 3, width: `${Math.round(((p.run ?? 0) / best) * 100)}%`, backgroundColor: g.finished && p.id === g.loser ? c.alert : c.blueInk }} />
            <View style={{ position: "absolute", left: `${Math.max(0, Math.round(((p.run ?? 0) / best) * 100) - 12)}%`, bottom: 0 }}>{(p as any).ride ? <PersonRide name={p.full_name} path={p.avatar_path} id={p.id} ride={(p as any).ride} size={22} /> : <Image source={require("../../assets/goose.png")} style={{ width: 22, height: 21 }} contentFit="contain" />}</View>
          </View>
        </View>
      ))}
      {g.finished ? <T size={14} weight="bold" asis>{loser ? `${loser.id === myId ? "your" : first(loser.full_name) + "'s"} duck ran the shortest · ${loser.id === myId ? "you" : first(loser.full_name)} ${stake}` : "it's over"}</T>
        : <T size={12.5} color={c.muted2}>{ran.length} of {Math.max(2, g.going)} {ran.length === 1 ? "duck has" : "ducks have"} run</T>}
      {!g.finished && !meRan ? <Button small label="send your duck" onPress={() => act(() => api.gooseRun(g.id))} /> : null}
      {!g.finished && meRan && g.started_by === myId && ran.length >= 2 ? <Button small kind="soft" label="call it now" onPress={() => act(() => api.gooseFinish(g.id))} /> : null}
    </View>
  );
}

/** Starting one from the chat's + menu. */
export function GameStartSheet({ open, onClose, threadId, people, myId, planChat }: { open: boolean; onClose: () => void; threadId: string; people: { id: string; full_name: string; avatar_path: string | null }[]; myId: string; planChat: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [kind, setKind] = useState<api.Game["kind"] | null>(null);
  const [stake, setStake] = useState("");
  const others = people.filter((p) => p.id && p.id !== myId);
  const close = () => { setKind(null); setStake(""); onClose(); };
  const start = async (k: api.Game["kind"], opponent?: string) => {
    try { await api.gameStart(threadId, k, opponent ?? null, k === "goose" ? stake : null); qc.invalidateQueries({ queryKey: ["messages", threadId] }); close(); }
    catch (e) { toast(friendlyError(e)); }
  };
  const pickBoard = (k: "connect4" | "tictactoe") => (others.length === 1 ? start(k, others[0].id) : setKind(k));
  return (
    <Sheet open={open} onClose={close} title={kind === "goose" ? "duck race" : kind ? "who are you playing?" : "play a game"} sub={kind === "goose" ? "everyone who's in sends their duck once. the shortest run loses" : kind ? undefined : "it goes in the chat. tap the board to move"}>
      {!kind ? (
        <ActionList items={[
          { label: "connect four", icon: "people", onPress: () => pickBoard("connect4") },
          { label: "tic tac toe", icon: "people", onPress: () => pickBoard("tictactoe") },
          ...(planChat ? [{ label: "duck race · loser picks the place", icon: "cal" as const, onPress: () => setKind("goose") }] : []),
        ]} />
      ) : kind === "goose" ? (
        <>
          <Field value={stake} onChangeText={setStake} maxLength={80} placeholder="the loser… (blank: picks the place)" />
          <Button label="start the race" onPress={() => start("goose")} />
        </>
      ) : others.map((p) => (
        <Pressable key={p.id} onPress={() => start(kind, p.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 50, paddingHorizontal: 6, borderRadius: rad.sm, backgroundColor: pressed ? c.press : "transparent" })}>
          <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={32} /><T size={15} weight="bold" asis style={{ flex: 1 }}>{p.full_name}</T>
        </Pressable>
      ))}
    </Sheet>
  );
}
