import { later } from "@/components/Later";
import { CAMPUS_COL, CampusMenu, Deck } from "@/components/CampusFrame";
import { Tag } from "@/components/Tag";
// Housing, its own part of rally: places (every address students live at, rated), landlords (scored from the places
// they run), and sublets. Places come first because that's the question people ask: "is this place okay?"
import { useQuery } from "@tanstack/react-query";
import { polished, pol } from "@/lib/frost";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { publicUrl } from "@/lib/supabase";
import { AddPlaceSheet, Again, Score, Tags } from "@/components/Housing";
import { CatBanner, exitCats, goCat, nextCat, useCampusCats } from "@/components/CampusCats";
import { RoommatesTab } from "@/components/Roommates";
import { Icon } from "@/components/Icon";
import { MapView, Marker } from "@/components/Map";
import { Empty, Loading, Row, Screen, Segmented, T } from "@/components/ui";
import { useListings } from "@/hooks/data";
import * as api from "@/lib/api";
import { fx, rad, useColors } from "@/lib/theme";

type Tab = "places" | "landlords" | "roommates" | "sublets";

export default later("housing", Housing);
function Housing() {
  const c = useColors();
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(params.tab === "landlords" || params.tab === "sublets" || params.tab === "roommates" ? params.tab : "places");
  const [sort, setSort] = useState<"top" | "cheap" | "reviewed">("top");
  const [q, setQ] = useState("");
  const [map, setMap] = useState(false);
  const [adding, setAdding] = useState(false);
  const cats = useCampusCats();
  const places = useQuery({ queryKey: ["housing", "places", sort, q], queryFn: () => api.housingPlaces(sort, q), placeholderData: (p) => p });
  const lords = useQuery({ queryKey: ["housing", "landlords"], queryFn: api.housingLandlords });
  const sublets = useListings("sublet");
  const pinned = (places.data ?? []).filter((p) => p.lat != null && p.lng != null);

  return (
    <Screen width={CAMPUS_COL} beside={<CampusMenu current="housing" />} next={() => goCat(nextCat(cats, "housing"), true)} onLeave={exitCats} hero={<CatBanner current="housing" sub="places rated by students, landlords, roommates, sublets" onBack={exitCats}
        stats={[`${(places.data ?? []).length} places`, `${(places.data ?? []).reduce((a, p) => a + p.stats.n, 0)} reviews`, ...(sublets.data?.length ? [`${sublets.data.length} sublets`] : [])]}
        action={{ label: "add a place", onPress: () => setAdding(true) }}
        tabs={{ options: [["places", "places"], ["landlords", "landlords"], ["roommates", "roommates"], ["sublets", `sublets${sublets.data?.length ? ` · ${sublets.data.length}` : ""}`]] as [Tab, string][], value: tab, onChange: setTab }} />}>
      
      {tab === "places" ? (
        <>
          {/* when to look: leases near campus go months ahead, and most people find out too late */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: c.butter }}>
            <Icon name="clock" size={16} color={c.butterInk} />
            <T size={13} weight="bold" color={c.butterInk} style={{ flex: 1 }}>places near campus sign up months ahead. start looking in the fall for next year.</T>
          </View>
          <Row gap={8}>
            <View style={{ flex: 1, height: 44, borderRadius: rad.md, backgroundColor: c.soft, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 }}>
              <Icon name="search" size={16} color={c.muted2} />
              <TextInput value={q} onChangeText={setQ} placeholder="an address, a street, a landlord" placeholderTextColor={c.ph} style={{ flex: 1, height: 44, fontSize: 15, color: c.ink }} accessibilityLabel="Search places" />
            </View>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: map }} accessibilityLabel={map ? "Show the list" : "Show the map"} onPress={() => setMap(!map)}
              style={{ width: 44, height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, map ? c.ink : c.soft)}}>
              <Icon name={map ? "list" : "map"} size={18} color={map ? c.bg : c.ink} />
            </Pressable>
          </Row>
          <Segmented options={[["top", "top rated"], ["cheap", "cheapest"], ["reviewed", "most reviewed"]]} value={sort} onChange={setSort} />
          {map ? (
            pinned.length ? (
              <View style={{ height: 380, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.soft }}>
                <MapView style={{ flex: 1 }} initialRegion={{ latitude: pinned[0].lat!, longitude: pinned[0].lng!, latitudeDelta: 0.04, longitudeDelta: 0.04 }}>
                  {pinned.map((p) => {
                    const s = p.stats.overall;
                    return (
                      <Marker key={p.id} coordinate={{ latitude: p.lat!, longitude: p.lng! }} onPress={() => router.push(`/housing/place/${p.id}` as never)}>
                        <View style={{ paddingHorizontal: 8, height: 28, borderRadius: rad.sm, justifyContent: "center", borderWidth: 2, borderColor: fx.cream,
                          backgroundColor: s == null ? c.muted2 : s >= 4 ? c.sageInk : s >= 3 ? c.butterInk : c.roseInk }}>
                          <T size={12.5} weight="black" color={fx.cream}>{s == null ? "new" : s.toFixed(1)}{api.rentRange(p.stats) ? ` · ${api.rentRange(p.stats)}` : ""}</T>
                        </View>
                      </Marker>
                    );
                  })}
                </MapView>
              </View>
            ) : <Empty quiet title="no places on the map yet" sub="places show here once they have a spot" />
          ) : places.isLoading ? <Loading /> : !(places.data ?? []).length ? (
            <Empty title={q ? `nothing matches "${q}"` : "no places yet"} sub="lived somewhere near campus? add it and rate it. it helps the next person." action="add a place" onAction={() => setAdding(true)} />
          ) : <Deck min={320}>{(places.data ?? []).map((p) => <PlaceRow key={p.id} p={p} />)}</Deck>}
        </>
      ) : tab === "roommates" ? (
        <RoommatesTab />
      ) : tab === "landlords" ? (
        lords.isLoading ? <Loading /> : !(lords.data ?? []).length ? <Empty title="no landlords yet" sub="they show up as people add places" /> : (
          <>
            <T size={12.5} color={c.muted2}>scored from every review of every place they rent out</T>
            <Deck min={320}>{(lords.data ?? []).map((l) => (
              <Pressable key={l.id} accessibilityRole="button" onPress={() => router.push(`/housing/landlord/${l.id}` as never)}
                style={({ pressed }) => ({ flexDirection: "row", gap: 12, padding: 14, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
                <Score n={l.stats.overall} />
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <T size={16} weight="black" asis lines={1}>{l.name}</T>
                  <T size={12.5} color={c.muted2} asis>{[`${l.stats.places ?? 0} ${l.stats.places === 1 ? "place" : "places"}`, `${l.stats.n} ${l.stats.n === 1 ? "review" : "reviews"}`, l.area].filter(Boolean).join(" · ")}</T>
                  <Again pct={l.stats.again} />
                  <Tags tags={l.stats.tags} max={3} />
                </View>
              </Pressable>
            ))}</Deck>
          </>
        )
      ) : (
        <>
          {sublets.isLoading ? <Loading /> : !(sublets.data ?? []).length ? <Empty title="no sublets right now" sub="leaving for a semester or the summer? list your place" /> : (sublets.data ?? []).map((l) => (
            <Pressable key={l.id} accessibilityRole="button" onPress={() => router.push("/market?kind=sublet" as never)}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight="black" asis lines={1}>{l.title}</T>
                <T size={12.5} color={c.muted2} asis lines={1}>{[l.location_name, l.available_from ? `from ${l.available_from}` : null].filter(Boolean).join(" · ")}</T>
              </View>
              <T size={15} weight="black" color={c.money}>${Math.round(l.price_cents / 100)}/mo</T>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={() => router.push("/market?kind=sublet" as never)} style={({ pressed }) => ({ height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
            <T size={14} weight="bold">list a sublet, or see photos and the map</T>
          </Pressable>
        </>
      )}
      <AddPlaceSheet open={adding} onClose={() => setAdding(false)} landlords={lords.data ?? []} />
    </Screen>
  );
}

/** A place, picture first: the building with its score and rent on it, then the facts. With no photo, the place's
 *  colour and a house. */
function PlaceRow({ p }: { p: api.HousingPlace }) {
  const c = useColors();
  const rent = api.rentRange(p.stats);
  const photo = publicUrl("media", p.photo);
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/housing/place/${p.id}` as never)}
      style={({ pressed }) => ({ borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ height: 150, backgroundColor: c.sage }}>
        {photo ? <Image source={{ uri: photo }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} />
          : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Icon name="home" size={34} color={c.sageInk} /></View>}
        <LinearGradient colors={["rgba(20,14,10,0)", "rgba(20,14,10,0.55)"]} locations={[0.45, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ position: "absolute", top: 10, left: 10 }}><Score n={p.stats.overall} size="sm" /></View>
        {p.sublets ? <Tag tone="matters" style={{ position: "absolute", top: 12, right: 10 }}>{p.sublets} sublet{p.sublets === 1 ? "" : "s"}</Tag> : null}
        <View style={{ position: "absolute", left: 12, right: 12, bottom: 10 }}>
          <T size={18} weight="display" color="#FFFDF6" asis lines={1}>{p.name ?? p.address}</T>
          {rent ? <T size={13} weight="black" color="#FFFDF6">{rent}<T size={12} weight="bold" color="rgba(255,253,246,0.85)"> /mo each</T></T> : null}
        </View>
      </View>
      <View style={{ padding: 12, gap: 5 }}>
        <T size={12.5} color={c.muted2} asis lines={1}>{[p.name ? p.address : null, p.area, p.landlord?.name, p.stats.n ? `${p.stats.n} ${p.stats.n === 1 ? "review" : "reviews"}` : "no reviews yet"].filter(Boolean).join(" · ")}</T>
        <Again pct={p.stats.again} />
        <Tags tags={p.stats.tags} max={3} />
      </View>
    </Pressable>
  );
}
