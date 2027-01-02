/** Scrolls a page's own box. React Native's scroll views put their own scrollTo on the element, which reads other names and
 *  quietly goes to the top, so this always asks the browser's. */
export const scrollBox = (el: Element, top: number, smooth?: boolean) => (Element.prototype.scrollTo as (o: ScrollToOptions) => void).call(el, { top, behavior: smooth ? "smooth" : "auto" });
