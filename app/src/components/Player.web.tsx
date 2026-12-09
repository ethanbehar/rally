/** A video site's own player, in place. */
export function Player({ src, width, height }: { src: string; width: number; height: number }) {
  return <iframe title="video" src={src} style={{ width, height, border: 0, display: "block" }} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />;
}
