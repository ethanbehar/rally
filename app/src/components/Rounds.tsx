// Shared bits for club applications: the rounds as steps, and how the deadline reads.
import { View } from "react-native";
import { Icon } from "@/components/Icon";
import { Row, T } from "@/components/ui";
import type * as api from "@/lib/api";
import { useColors } from "@/lib/theme";

export const appDay = (iso: string) => new Date(iso).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();
export const appTime = (iso: string) => new Date(iso).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(" ", "");
export const dueLine = (cy: Pick<api.Cycle, "state" | "closes_at">) =>
  cy.state === "open" ? (cy.closes_at ? `due ${appDay(cy.closes_at)}` : "open now") : cy.state === "closed" ? "applications closed" : cy.state === "draft" ? "not open yet" : "done";

/** The rounds as a row of steps: done, where you are, still to come. */
export function RoundSteps({ rounds, at, done }: { rounds: api.CycleRound[]; at: number; done?: boolean }) {
  const c = useColors();
  return (
    <Row gap={4} style={{ alignItems: "flex-start" }}>
      {rounds.map((r, i) => {
        const past = done || i < at, here = !done && i === at;
        return (
          <View key={r.id} style={{ flex: 1, gap: 6 }}>
            <View style={{ height: 5, borderRadius: 3, backgroundColor: past ? c.ink : here ? c.rose : c.soft }} />
            <Row gap={4}>
              {r.kind === "interview" ? <Icon name="chat" size={11} color={here ? c.pinkInk : c.muted2} /> : null}
              <T size={11.5} weight={here ? "black" : "bold"} color={here ? c.ink : c.muted2} lines={2} style={{ flex: 1 }}>{r.title}</T>
            </Row>
          </View>
        );
      })}
    </Row>
  );
}

