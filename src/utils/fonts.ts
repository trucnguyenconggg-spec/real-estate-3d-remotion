import { loadFont as loadBeVietnamPro } from "@remotion/google-fonts/BeVietnamPro";
import { loadFont as loadMontserrat } from "@remotion/google-fonts/Montserrat";

const beVietnam = loadBeVietnamPro("normal", {
  weights: ["500", "600", "700", "800", "900"],
  subsets: ["vietnamese", "latin"],
});

const montserrat = loadMontserrat("normal", {
  weights: ["500", "600", "700", "800", "900"],
  subsets: ["vietnamese", "latin"],
});

export const FONTS = {
  // Be Vietnam Pro first so all Vietnamese diacritics stay crisp at weight 800-900
  display: `${beVietnam.fontFamily}, ${montserrat.fontFamily}, sans-serif`,
  body: `${beVietnam.fontFamily}, sans-serif`,
  numeric: `${montserrat.fontFamily}, ${beVietnam.fontFamily}, sans-serif`,
};
