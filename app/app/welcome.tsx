import SiteHome from "@/components/site/Home";
import { SiteHead } from "@/components/site/SiteHead";

/** The front page at /welcome too (older links point here); search engines are told "/" is the real address. */
export default function Welcome() {
  return <><SiteHead /><SiteHome /></>;
}
