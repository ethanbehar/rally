import { View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { SitePage } from "@/components/Site";
import { T } from "@/components/ui";
import { useColors } from "@/lib/theme";

const GROUPS: [string, [IconName, string, string][]][] = [
  ["what's happening", [
    ["cal", "the campus feed", "every public event at your school, newest first, with the friends who saved it."],
    ["megaphone", "updates from hosts", "save an event and you hear about room changes and cancellations right away."],
    ["check", "check-in at the door", "hosts show a 4-digit code; you tap it in. no sign-in sheets."],
    ["camera", "recaps and stories", "photos from last night's event, and what your friends are up to for the next 24 hours."],
  ]],
  ["your people", [
    ["chat", "chats that stay organized", "direct messages, groups, a space for your class year, and a channel for every org. replies, reactions, polls and folders."],
    ["map", "the friends map", "see which friends are out, plus pins for free food, pickup games and lost-and-found."],
    ["cap", "class schedules", "add your classes once so friends can see when you're free."],
    ["star", "the daily drop", "one question a day. answer it to see what your friends said."],
  ]],
  ["getting things done", [
    ["dollar", "paid tasks", "post what you need, a student nearby claims it, and the money is released when you confirm."],
    ["tool", "services you can book", "tutoring, haircuts, photos: pick an open time and it's booked."],
    ["box", "move-out swap and housing", "sell what you're not taking, and find or list a sublet."],
    ["pin", "study spots", "where to work, how busy it is, and which friends are there."],
  ]],
];

export default function Features() {
  const c = useColors();
  return (
    <SitePage title="everything rally does" lead="one app instead of a dozen group chats, flyers and spreadsheets.">
      {GROUPS.map(([group, items]) => (
        <View key={group} style={{ gap: 14 }}>
          <T size={26} weight="display">{group}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {items.map(([icon, title, body]) => (
              <View key={title} style={{ width: "48%", minWidth: 250, flexGrow: 1, padding: 18, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 6 }}>
                <Icon name={icon} size={22} color={c.roseInk} />
                <T size={18} weight="display">{title}</T>
                <T size={15} color={c.muted2} style={{ lineHeight: 22 }}>{body}</T>
              </View>
            ))}
          </View>
        </View>
      ))}
    </SitePage>
  );
}
