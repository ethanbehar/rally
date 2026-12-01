// The website's map lives in src/components/Map.web.tsx; anything importing the phone library
// directly gets the same thing.
export { MapView as default, Marker, Callout } from "../src/components/Map.web";
