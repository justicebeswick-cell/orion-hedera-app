import { useEffect, useState } from "react";

const QUERY = "(min-width: 700px) and (orientation: landscape)";

export function unfoldedHomeMatches() {
  return typeof window !== "undefined" && window.matchMedia(QUERY).matches;
}

/** Wide landscape Home, including iPhone Duo unfolded. Phone and folded stay single-column. */
export function useUnfoldedHome() {
  const [unfolded, setUnfolded] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(QUERY);
    const update = () => setUnfolded(media.matches);
    update();
    media.addEventListener("change", update);
    window.addEventListener("resize", update);
    return () => {
      media.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return unfolded;
}
