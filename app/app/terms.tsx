import { View } from "react-native";
import { Screen, T } from "@/components/ui";

// Starter terms. Have a lawyer review before launch (payments, tasks and liability especially).
const S: [string, string][] = [
  ["who can use rally", "current students with a school email. one account per person. use your real name and a photo of yourself."],
  ["tasks", "tasks are agreements between two students. the poster's card is held when they post and charged when they confirm (or automatically 2 hours after the task is marked done). Rally doesn't employ either side. no rides, nothing illegal, nothing unsafe."],
  ["payouts", "cashing out requires the verified check and a connected bank account through Stripe."],
  ["community rules", "no harassment, hate, threats, scams, or pretending to be someone else. we remove content and accounts that break these rules."],
  ["your content", "you own what you post. you give Rally permission to show it to the people it's meant for."],
  ["changes", "we'll tell you in the app before these terms change in a way that matters."],
];

export default function Terms() {
  return (
    <Screen title="terms">
      {S.map(([h, b]) => (<View key={h} style={{ gap: 4 }}><T size={17} weight="display">{h}</T><T size={15}>{b}</T></View>))}
    </Screen>
  );
}
