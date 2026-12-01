// Stripe on the web. The phone build uses Stripe's native card sheet; here the same two calls
// (initPaymentSheet / presentPaymentSheet) open Stripe's web Payment Element in a sheet of our own,
// so the rest of the app doesn't need to know which one it is talking to.
import type { ReactNode } from "react";

type Err = { code: string; message: string } | undefined;
let PK = "";
let clientSecret: string | null = null;
let customerSession: string | null = null;
let stripeJs: Promise<any> | null = null;

export function StripeProvider({ children, publishableKey }: { children: ReactNode; publishableKey?: string; merchantIdentifier?: string; urlScheme?: string }) {
  PK = publishableKey ?? "";
  return <>{children}</>;
}

function loadStripe(): Promise<any> {
  if (!stripeJs) {
    stripeJs = new Promise((resolve, reject) => {
      const w = window as any;
      if (w.Stripe) return resolve(w.Stripe(PK));
      const s = document.createElement("script");
      s.src = "https://js.stripe.com/v3";            // Stripe requires its script to come from here
      s.onload = () => resolve(w.Stripe(PK));
      s.onerror = () => { stripeJs = null; reject(new Error("couldn't reach stripe · check your connection")); };
      document.head.appendChild(s);
    });
  }
  return stripeJs;
}

const css = (el: HTMLElement, style: Partial<CSSStyleDeclaration>) => { Object.assign(el.style, style); return el; };

function present(): Promise<{ error: Err }> {
  return new Promise(async (resolve) => {
    const dark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const col = dark ? { bg: "#211a16", card: "#30271f", ink: "#F3EBE3", muted: "#A8968A", line: "#5a4b40", rose: "#EDA3AA" } : { bg: "#faf6ee", card: "#fffdf6", ink: "#4E4440", muted: "#6E5A50", line: "#E5C9C2", rose: "#9A565C" };
    const scrim = css(document.createElement("div"), { position: "fixed", inset: "0", background: "rgba(40,20,10,0.4)", zIndex: "9998", opacity: "0", transition: "opacity .25s ease" });
    const sheet = css(document.createElement("div"), { position: "fixed", left: "0", right: "0", bottom: "0", zIndex: "9999", maxHeight: "92%", overflowY: "auto", background: col.bg, borderRadius: "24px 24px 0 0", padding: "10px 16px calc(24px + env(safe-area-inset-bottom))", boxSizing: "border-box", transform: "translateY(100%)", transition: "transform .42s cubic-bezier(0.16,1,0.3,1)", fontFamily: "Figtree_500Medium, system-ui, sans-serif", color: col.ink });
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-label", "Card details");
    const handle = css(document.createElement("div"), { width: "40px", height: "5px", borderRadius: "3px", background: col.line, margin: "0 auto 14px" });
    const title = css(document.createElement("div"), { fontFamily: "Outfit_700Bold, system-ui, sans-serif", fontSize: "22px", letterSpacing: "-0.5px", marginBottom: "4px" });
    title.textContent = "hold it on your card";
    const sub = css(document.createElement("div"), { fontSize: "13px", lineHeight: "18px", color: col.muted, marginBottom: "14px" });
    sub.textContent = "nothing is charged now. the money is held, and only taken when you confirm the task is done.";
    const test = css(document.createElement("div"), { display: PK.startsWith("pk_test") ? "block" : "none", fontSize: "12.5px", lineHeight: "18px", padding: "8px 10px", borderRadius: "10px", background: dark ? "#3D3220" : "#FFF0C4", color: dark ? "#F2CF85" : "#8A5A12", marginBottom: "12px" });
    test.textContent = "test mode · use card 4242 4242 4242 4242, any future date, any 3 digits";
    const mount = css(document.createElement("div"), { minHeight: "120px" });
    const msg = css(document.createElement("div"), { fontSize: "13px", color: col.rose, minHeight: "18px", margin: "10px 0 6px" });
    msg.setAttribute("role", "alert");
    const pay = css(document.createElement("button"), { width: "100%", height: "50px", border: "0", borderRadius: "14px", background: col.ink, color: col.bg, fontFamily: "Figtree_700Bold, system-ui, sans-serif", fontSize: "15px", cursor: "pointer" }) as HTMLButtonElement;
    pay.textContent = "hold the money";
    pay.disabled = true; pay.style.opacity = "0.5";
    const cancel = css(document.createElement("button"), { width: "100%", height: "44px", border: "0", background: "transparent", color: col.muted, fontFamily: "Figtree_700Bold, system-ui, sans-serif", fontSize: "14px", cursor: "pointer", marginTop: "4px" }) as HTMLButtonElement;
    cancel.textContent = "cancel";
    sheet.append(handle, title, sub, test, mount, msg, pay, cancel);
    document.body.append(scrim, sheet);
    requestAnimationFrame(() => { scrim.style.opacity = "1"; sheet.style.transform = "none"; });

    let done = false;
    const close = (error: Err) => {
      if (done) return;
      done = true;
      scrim.style.opacity = "0"; sheet.style.transform = "translateY(100%)";
      setTimeout(() => { scrim.remove(); sheet.remove(); }, 380);
      resolve({ error });
    };
    const canceled = () => close({ code: "Canceled", message: "canceled" });
    scrim.onclick = canceled;
    cancel.onclick = canceled;

    try {
      const stripe = await loadStripe();
      const elements = stripe.elements({
        clientSecret,
        ...(customerSession ? { customerSessionClientSecret: customerSession } : {}),
        appearance: { theme: dark ? "night" : "stripe", variables: { colorPrimary: col.ink, colorBackground: col.card, colorText: col.ink, colorDanger: col.rose, borderRadius: "12px", fontFamily: "system-ui, sans-serif" } },
      });
      const el = elements.create("payment", { layout: "tabs" });
      el.mount(mount);
      el.on("ready", () => { pay.disabled = false; pay.style.opacity = "1"; });
      el.on("loaderror", (e: any) => { msg.textContent = (e?.error?.message ?? "couldn't load the card form").toLowerCase(); });
      pay.onclick = async () => {
        pay.disabled = true; pay.style.opacity = "0.6"; pay.textContent = "holding…"; msg.textContent = "";
        const { error } = await stripe.confirmPayment({ elements, redirect: "if_required", confirmParams: { return_url: window.location.origin + "/" } });
        if (error) { msg.textContent = (error.message ?? "that card didn't go through").toLowerCase(); pay.disabled = false; pay.style.opacity = "1"; pay.textContent = "hold the money"; return; }
        close(undefined);
      };
    } catch (e) {
      msg.textContent = e instanceof Error ? e.message : "couldn't load the card form";
    }
  });
}

export function useStripe() {
  return {
    initPaymentSheet: async (o: { paymentIntentClientSecret?: string; customerSessionClientSecret?: string | null }): Promise<{ error: Err }> => {
      if (!PK) return { error: { code: "Failed", message: "payments aren't switched on yet" } };
      if (!o?.paymentIntentClientSecret) return { error: { code: "Failed", message: "couldn't start the payment" } };
      clientSecret = o.paymentIntentClientSecret;
      customerSession = o.customerSessionClientSecret ?? null;
      return { error: undefined };
    },
    presentPaymentSheet: present,
  };
}
