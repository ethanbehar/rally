// The goose is always going somewhere. A small one rides along the bottom of the home banner: it comes in from the
// left once when the page opens and stops near the right. Which ride depends on the school, or on the season.
import { Image } from "expo-image";
import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, View } from "react-native";
import Svg, { Circle, Ellipse, Line, Path, Rect } from "react-native-svg";
import { Avatar } from "./ui";
import { useIsDark, fx } from "@/lib/theme";

export const RIDES = ["bike", "buggy", "boat", "plane", "rocket", "run"] as const;
export type Ride = (typeof RIDES)[number];
export const RIDE_LABEL: Record<Ride | "none" | "season", string> = { season: "by the season", bike: "bike", buggy: "beach buggy", boat: "boat", plane: "plane", rocket: "rocket", run: "running", none: "no duck" };
const BROWN = "#6B5048";
/** dec–feb the plane (going home for break), spring the bike, summer the boat, fall the buggy. */
export const seasonRide = (d = new Date()): Ride => { const m = d.getMonth(); return m === 11 || m < 2 ? "plane" : m < 5 ? "bike" : m < 8 ? "boat" : "buggy"; };

/** One ride, drawn 120 wide and 84 tall. The goose's own picture sits in it. */
function RideArt({ ride, h, rider, ink: INK = BROWN, big = 1 }: { ride: Ride; h: number; rider?: (size: number) => React.ReactNode; /** the outline colour: a lighter one on a dark page */ ink?: string; /** how much bigger than the duck's head the rider is drawn: a face needs more room than a logo */ big?: number }) {
  const u = h / 84, w = 120 * u;
  // someone else in the seat (a profile picture, an org's logo): a round one sits where the goose's head would be.
  // a bigger one grows from the middle sideways and mostly upward, so it sits in the same seat
  const goose = (x: number, y: number, s: number) => rider ? <View style={{ position: "absolute", left: (x + s * 0.08 - s * 0.44 * (big - 1)) * u, top: (y - s * 0.02 - s * 0.88 * (big - 1) * 0.7) * u }}>{rider(Math.round(s * 0.88 * big * u))}</View> : <Image source={require("../../assets/goose.png")} style={{ position: "absolute", left: x * u, top: y * u, width: s * (400 / 388) * u, height: s * u }} contentFit="contain" />;
  const sw = 3;
  const wheel = (cx: number, cy: number, r: number) => (<><Circle cx={cx} cy={cy} r={r} fill="#fffdf6" stroke={INK} strokeWidth={sw} /><Circle cx={cx} cy={cy} r={2.4} fill={INK} /></>);
  const svg = (children: React.ReactNode) => <Svg width={w} height={h} viewBox="0 0 120 84" style={{ position: "absolute", left: 0, top: 0 }}>{children}</Svg>;
  return (
    <View style={{ width: w, height: h }}>
      {ride === "bike" ? (<>
        {svg(<>{wheel(26, 66, 15)}<Path d="M26 66 L48 40 L78 60 M48 40 L45 32 M40 32 h12" stroke={INK} strokeWidth={sw} fill="none" strokeLinecap="round" strokeLinejoin="round" /></>)}
        {goose(62, 2, 46)}
        {svg(<><Path d="M60 42 H112 L107 66 H65 Z" fill="#EBD7C3" stroke={INK} strokeWidth={sw} strokeLinejoin="round" />{wheel(88, 70, 12)}</>)}
      </>) : ride === "buggy" ? (<>
        {goose(44, 0, 46)}
        {svg(<><Path d="M14 44 H104 Q112 44 110 54 L108 62 H12 Q8 52 14 44 Z" fill="#F3B9A6" stroke={INK} strokeWidth={sw} strokeLinejoin="round" /><Path d="M30 44 L36 26 M92 44 L86 26 M36 26 H86" stroke={INK} strokeWidth={sw} fill="none" strokeLinecap="round" />{wheel(32, 66, 13)}{wheel(90, 66, 13)}</>)}
      </>) : ride === "boat" ? (<>
        {goose(40, 4, 44)}
        {svg(<><Path d="M10 46 H110 L98 68 H24 Z" fill="#E3E9EF" stroke={INK} strokeWidth={sw} strokeLinejoin="round" /><Line x1={28} y1={46} x2={28} y2={10} stroke={INK} strokeWidth={sw} strokeLinecap="round" /><Path d="M28 12 L8 40 H28 Z" fill="#F6E7CC" stroke={INK} strokeWidth={sw} strokeLinejoin="round" /><Path d="M2 74 q8 -7 16 0 q8 7 16 0 q8 -7 16 0 q8 7 16 0 q8 -7 16 0 q8 7 16 0 q8 -7 16 0" stroke="#6699a4" strokeWidth={sw} fill="none" strokeLinecap="round" /></>)}
      </>) : ride === "plane" ? (<>
        {goose(50, 0, 40)}
        {svg(<><Path d="M10 46 Q14 36 30 36 H96 Q114 38 114 48 Q112 60 92 60 H30 Q10 60 10 46 Z" fill="#fffdf6" stroke={INK} strokeWidth={sw} strokeLinejoin="round" /><Path d="M40 52 L22 74 H44 L62 54 Z" fill="#E3E9EF" stroke={INK} strokeWidth={sw} strokeLinejoin="round" /><Path d="M12 44 L4 26 H18 L26 38" fill="#F3B9A6" stroke={INK} strokeWidth={sw} strokeLinejoin="round" /><Circle cx={76} cy={47} r={3.4} fill="#E3E9EF" stroke={INK} strokeWidth={2} /><Circle cx={92} cy={47} r={3.4} fill="#E3E9EF" stroke={INK} strokeWidth={2} /></>)}
      </>) : ride === "rocket" ? (<>
        {svg(<><Path d="M4 44 q10 -6 18 0 q-8 6 -18 0 Z" fill="#E0A23A" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" /><Path d="M22 30 H84 Q110 34 116 44 Q110 54 84 58 H22 Z" fill="#fffdf6" stroke={INK} strokeWidth={sw} strokeLinejoin="round" /><Path d="M24 30 L10 16 H34 L44 30 M24 58 L10 72 H34 L44 58" fill="#F3B9A6" stroke={INK} strokeWidth={sw} strokeLinejoin="round" /></>)}
        <View style={{ position: "absolute", left: (60 - 15 * (big - 1)) * u, top: (28 - 15 * (big - 1)) * u, width: 30 * big * u, height: 30 * big * u, borderRadius: 15 * big * u, backgroundColor: fx.denimSoft, borderWidth: big > 1 ? Math.max(1.2, 2.4 * u) : 2.4, borderColor: INK, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
          {rider ? rider(Math.round(30 * big * u)) : ( // the picture is a head on a long neck with the beak at the far right: bigger and moved left, head and beak in the middle of the window
            <Image source={require("../../assets/goose.png")} style={{ position: "absolute", left: -14 * big * u, top: 3.5 * big * u, width: 42 * big * u, height: 40.7 * big * u }} contentFit="contain" />)}
        </View>
      </>) : (<>
        {goose(40, 0, 50)}
        {svg(<><Ellipse cx={62} cy={56} rx={26} ry={15} fill="#fffdf6" stroke={INK} strokeWidth={sw} /><Path d="M54 68 L44 80 h10 M70 68 L80 78 h-10" stroke="#E0A23A" strokeWidth={sw} fill="none" strokeLinecap="round" strokeLinejoin="round" /><Path d="M10 44 h16 M4 54 h18 M12 64 h12" stroke={INK} strokeWidth={2.4} strokeLinecap="round" /><Rect x={0} y={0} width={0} height={0} /></>)}
      </>)}
    </View>
  );
}

/** A ride with someone other than the goose in it, standing still (the caller moves it). */
export function RideWith({ ride, height = 54, rider }: { ride: Ride; height?: number; rider: (size: number) => React.ReactNode }) { return <RideArt ride={ride} h={height} rider={rider} />; }

export function GooseRide({ ride, height = 54, play = true }: { ride: Ride; height?: number; /** ride in once (off: just sits there) */ play?: boolean }) {
  const x = useRef(new Animated.Value(play ? 0 : 1)).current;
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!play) return;
    x.setValue(0);
    Animated.timing(x, { toValue: 1, duration: 1700, delay: 500, easing: Easing.bezier(0.2, 0.8, 0.25, 1), useNativeDriver: Platform.OS !== "web" }).start();
    Animated.sequence([Animated.delay(500), Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 170, useNativeDriver: Platform.OS !== "web" }), Animated.timing(bob, { toValue: 0, duration: 170, useNativeDriver: Platform.OS !== "web" }),
    ]), { iterations: 5 })]).start();
  }, [ride, play]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    // a cream edge all round, like a sticker, so it reads on a bright photo and a dark one
    <Animated.View pointerEvents="none" accessibilityLabel={`The duck, ${RIDE_LABEL[ride]}`} style={[{ transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-260, 0] }) }, { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -2.5] }) }] },
      Platform.OS === "web" ? ({ filter: "drop-shadow(1.5px 0 0 #fffdf6) drop-shadow(-1.5px 0 0 #fffdf6) drop-shadow(0 1.5px 0 #fffdf6) drop-shadow(0 -1.5px 0 #fffdf6) drop-shadow(0 3px 5px rgba(40,20,10,0.3))" } as object) : null]}>
      <RideArt ride={ride} h={height} />
    </Animated.View>
  );
}

/** Someone's profile picture sitting in the ride they picked (on their profile, and wherever people are ranked or
 *  raced). With no ride picked, it's just their picture. `size` is the picture's size without a ride. */
export function PersonRide({ name, path, id, ride, size = 32 }: { name: string; path: string | null | undefined; id?: string; ride?: string | null; size?: number }) {
  const dark = useIsDark();
  if (!ride || !(RIDES as readonly string[]).includes(ride)) return <Avatar name={name} path={path} id={id} size={size} />;
  return <View accessibilityLabel={`${name}, ${RIDE_LABEL[ride as Ride]}`}><RideArt ride={ride as Ride} h={Math.round(size * 1.25)} big={1.25} ink={dark ? "#d9c7b8" : undefined} rider={(s) => <Avatar name={name} path={path} id={id} size={s} />} /></View>;
}
