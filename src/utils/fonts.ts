import { loadFont as loadBeVietnamPro } from "@remotion/google-fonts/BeVietnamPro";
import { loadFont as loadMontserrat } from "@remotion/google-fonts/Montserrat";

const beVietnam = loadBeVietnamPro("normal", {
  weights: ["400", "500", "600", "700", "800"],
  subsets: ["vietnamese", "latin"],
});

const montserrat = loadMontserrat("normal", {
  weights: ["500", "600", "700", "800", "900"],
  subsets: ["vietnamese", "latin"],
});

export const FONTS = {
  display: `${montserrat.fontFamily}, ${beVietnam.fontFamily}, sans-serif`,
  body: `${beVietnam.fontFamily}, sans-serif`,
};
