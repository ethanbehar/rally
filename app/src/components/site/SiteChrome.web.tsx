// The website's frame on the web: nav and footer around every public page.
import { useSiteScroll } from "@/lib/siteScroll";
import { router } from "expo-router";
import { useState, type MouseEvent, type ReactNode } from "react";
import { SITE_CSS } from "./siteStyle";

import { fx } from "@/lib/theme";
export const COMPANY = "Sidetask LLC";
export const ADDRESS = ["595 New Loudon Rd", "Box 114", "Latham, NY 12110"];
export const CONTACT = "hello@rallyu.app";

/** A link that moves within the site without a full page load, and still works as a normal link. */
export function Go({ to, className, children, label }: { to: string; className?: string; children: ReactNode; label?: string }) {
  const onClick = (e: MouseEvent) => { if (to.startsWith("mailto:") || e.metaKey || e.ctrlKey) return; e.preventDefault(); router.push(to as never); };
  return <a href={to} className={className} onClick={onClick} aria-label={label}>{children}</a>;
}

const LINKS: [string, string][] = [["/features", "what it does"], ["/clubs", "clubs"], ["/for-orgs", "for officers"], ["/schools", "schools on rally"]];
export function Nav() {
  const [open, setOpen] = useState(false);
  return (
    <nav className="nav" aria-label="Rally">
      <Go to="/welcome" className="brand" label="Rally home"><img src="/goose.png" alt="" /><span>rally</span></Go>
      {LINKS.map(([to, label]) => <Go key={to} to={to} className="l">{label}</Go>)}
      <Go to="/sign-in" className="btn small">sign in</Go>
      {/* on a phone the links fold into a menu */}
      <button type="button" className="menu" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" /></svg>
      </button>
      {open ? <div className="drop">{LINKS.map(([to, label]) => <Go key={to} to={to}>{label}</Go>)}<Go to="/join">bring rally to your school</Go></div> : null}
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="cols">
          <div className="lead">
            <p style={{ fontFamily: "RallyDisplay, sans-serif", fontWeight: 900, fontSize: 30, letterSpacing: "-0.04em" }}>rally</p>
            <p style={{ marginTop: 8, color: fx.inkMid }}>the campus app for events, clubs, friends and deals. made by students in Troy, New York.</p>
            <p style={{ marginTop: 14, fontSize: 14, color: fx.inkFaint }}>Rally is a product of {COMPANY}.<br />{ADDRESS.join(", ")}</p>
            <a href={`mailto:${CONTACT}`} style={{ marginTop: 8 }}>{CONTACT}</a>
          </div>
          <div><h4>rally</h4><Go to="/features">what it does</Go><Go to="/for-orgs">for clubs</Go><Go to="/for-businesses">for local businesses</Go><Go to="/schools">schools on rally</Go><Go to="/clubs">clubs</Go><Go to="/visit">look around a campus</Go><Go to="/join">bring it to your school</Go></div>
          <div><h4>company</h4><Go to="/about">about</Go><Go to="/safety">safety</Go><Go to="/contact">contact</Go><Go to="/support">help</Go></div>
          <div><h4>legal</h4><Go to="/privacy">privacy policy</Go><Go to="/terms">terms of use</Go><Go to="/delete-account">delete your account</Go></div>
        </div>
        <small>© {new Date().getFullYear()} {COMPANY}. Rally and rallyu.app are owned and operated by {COMPANY}.</small>
      </div>
    </footer>
  );
}

/** A whole public page: the stylesheet, the nav on the kraft wall, your content, the footer. */
export function SiteShell({ children, head }: { children: ReactNode; head?: ReactNode }) {
  useSiteScroll();
  return (
    <div className="rs">
      <style dangerouslySetInnerHTML={{ __html: SITE_CSS }} />
      <div className="wall"><div className="wrap"><Nav />{head}</div></div>
      {children}
      <Footer />
    </div>
  );
}
