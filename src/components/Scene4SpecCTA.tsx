import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  Award,
  Gem,
  Maximize2,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { RealEstateConfig, SpecIconName } from "../types/config";
import { clamp, formatVietnameseNumber, TIMELINE } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface Scene4SpecCTAProps {
  config: RealEstateConfig;
}

function renderSpecIcon(icon: SpecIconName, color: string) {
  const props = { size: 30, color, strokeWidth: 2.1 };
  switch (icon) {
    case "maximize":
      return <Maximize2 {...props} />;
    case "shield":
      return <ShieldCheck {...props} />;
    case "gem":
      return <Gem {...props} />;
    case "trending-up":
      return <TrendingUp {...props} />;
    default:
      return <Award {...props} />;
  }
}

export const Scene4SpecCTA: React.FC<Scene4SpecCTAProps> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const { start, end, counterStart, counterDuration, ctaStart } = TIMELINE.scene4;

  const sceneOpacity = interpolate(
    frame,
    [start - 6, start + 20, end - 14, end],
    [0, 1, 1, 1],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  if (sceneOpacity <= 0.005) {
    return null;
  }

  const headerSpring = spring({
    frame: Math.max(0, frame - start),
    fps,
    config: { damping: 16, stiffness: 115 },
  });
  const headerY = interpolate(headerSpring, [0, 1], [34, 0]);

  // Glowing CTA Button entrance & continuous ambient pulse
  const ctaSpring = spring({
    frame: Math.max(0, frame - ctaStart),
    fps,
    config: { damping: 13, stiffness: 140, mass: 0.85 },
  });
  const ctaScale = interpolate(ctaSpring, [0, 1], [0.84, 1]);
  const ctaY = interpolate(ctaSpring, [0, 1], [44, 0]);
  const ctaOpacity = interpolate(frame, [ctaStart, ctaStart + 14], [0, 1], clamp);

  // Repeating specular light sweep across the glowing CTA button
  const ctaCycle = Math.max(0, frame - ctaStart);
  const ctaSweepPos = interpolate(
    ctaCycle % 72,
    [8, 52],
    [-40, 155],
    { ...clamp, easing: Easing.inOut(Easing.quad) }
  );
  const ctaGlowPulse = 0.72 + 0.28 * Math.sin(ctaCycle * 0.14);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity: sceneOpacity,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "118px 62px 110px 62px",
      }}
    >
      {/* Subtle Luxury Golden Ambient Spotlight */}
      <div
        style={{
          position: "absolute",
          top: -120,
          left: "50%",
          width: 920,
          height: 920,
          marginLeft: -460,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(245, 196, 81, 0.16) 0%, rgba(245, 196, 81, 0.04) 44%, rgba(6, 11, 20, 0) 72%)",
          pointerEvents: "none",
        }}
      />

      {/* Top Brand + Headline Header */}
      <div
        style={{
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          transform: `translateY(${headerY}px)`,
          opacity: headerSpring,
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 24px",
            borderRadius: 999,
            background: "rgba(245, 196, 81, 0.14)",
            border: "1px solid rgba(245, 196, 81, 0.48)",
            marginBottom: 20,
          }}
        >
          <Sparkles size={18} color={config.theme.primaryGold} />
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 19,
              fontWeight: 700,
              letterSpacing: "0.26em",
              color: config.theme.brightGold,
            }}
          >
            {config.specs.sectionBadge}
          </span>
        </div>

        <h2
          style={{
            margin: 0,
            fontFamily: FONTS.display,
            fontSize: 64,
            fontWeight: 900,
            letterSpacing: "0.04em",
            lineHeight: 1.08,
            backgroundImage:
              "linear-gradient(180deg, #FFFFFF 0%, #FFF7DC 58%, #E5B44A 100%)",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
            filter: "drop-shadow(0 10px 26px rgba(0, 0, 0, 0.72))",
          }}
        >
          {config.specs.headline}
        </h2>

        <p
          style={{
            margin: "16px 0 0 0",
            fontFamily: FONTS.body,
            fontSize: 24,
            fontWeight: 500,
            letterSpacing: "0.06em",
            color: "rgba(226, 232, 240, 0.84)",
          }}
        >
          {config.specs.subheadline}
        </p>
      </div>

      {/* Minimalist Luxury Spec Cards with Animated Counters */}
      <div
        style={{
          width: "100%",
          display: "flex",
          flexDirection: "column",
          gap: 26,
          marginTop: 12,
        }}
      >
        {config.specs.items.map((item, idx) => {
          const itemStart = start + 14 + idx * 14;
          const cardSpring = spring({
            frame: Math.max(0, frame - itemStart),
            fps,
            config: { damping: 15, stiffness: 125, mass: 0.85 },
          });
          const cardX = interpolate(cardSpring, [0, 1], [56, 0]);
          const cardOpacity = interpolate(
            frame,
            [itemStart, itemStart + 14],
            [0, 1],
            clamp
          );

          // Smooth Counter Animation
          const itemCounterStart = counterStart + idx * 10;
          const counterProgress = interpolate(
            frame,
            [itemCounterStart, itemCounterStart + counterDuration],
            [0, 1],
            {
              ...clamp,
              easing: Easing.bezier(0.16, 1, 0.3, 1),
            }
          );

          const currentValue = item.value * counterProgress;
          const formattedNumber = formatVietnameseNumber(
            currentValue,
            item.decimals
          );

          // Subtle gold glint as the counter locks in
          const cardGlint = interpolate(
            frame,
            [itemCounterStart + counterDuration - 16, itemCounterStart + counterDuration + 26],
            [-40, 150],
            clamp
          );

          const isHighlightPrice = item.id === "price";

          return (
            <div
              key={item.id}
              style={{
                position: "relative",
                overflow: "hidden",
                display: "flex",
                alignItems: "center",
                gap: 28,
                padding: "32px 34px",
                borderRadius: 30,
                background: isHighlightPrice
                  ? "linear-gradient(135deg, rgba(34, 28, 16, 0.84) 0%, rgba(14, 20, 34, 0.88) 100%)"
                  : "linear-gradient(135deg, rgba(15, 24, 42, 0.82) 0%, rgba(9, 15, 28, 0.86) 100%)",
                backdropFilter: "blur(24px)",
                WebkitBackdropFilter: "blur(24px)",
                border: isHighlightPrice
                  ? "1.5px solid rgba(245, 196, 81, 0.62)"
                  : "1.5px solid rgba(255, 255, 255, 0.16)",
                boxShadow: isHighlightPrice
                  ? "0 24px 60px rgba(0, 0, 0, 0.56), 0 0 42px rgba(245, 196, 81, 0.16), inset 0 1px 0 rgba(255, 245, 210, 0.3)"
                  : "0 20px 50px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.18)",
                opacity: cardOpacity,
                transform: `translateX(${cardX}px)`,
              }}
            >
              {/* Specular Glint Sweep */}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: `linear-gradient(115deg, transparent ${cardGlint - 18}%, rgba(255, 242, 198, 0.16) ${cardGlint}%, transparent ${cardGlint + 18}%)`,
                  pointerEvents: "none",
                }}
              />

              {/* Left Icon Vessel */}
              <div
                style={{
                  width: 74,
                  height: 74,
                  borderRadius: 22,
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: isHighlightPrice
                    ? "rgba(245, 196, 81, 0.2)"
                    : "rgba(255, 255, 255, 0.06)",
                  border: isHighlightPrice
                    ? "1.5px solid rgba(245, 196, 81, 0.65)"
                    : "1px solid rgba(245, 196, 81, 0.35)",
                  boxShadow: "0 0 24px rgba(245, 196, 81, 0.14)",
                }}
              >
                {renderSpecIcon(item.icon, config.theme.primaryGold)}
              </div>

              {/* Right Text + Animated Counter Value */}
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontFamily: FONTS.display,
                    fontSize: 20,
                    fontWeight: 700,
                    letterSpacing: "0.2em",
                    textTransform: "uppercase",
                    color: "rgba(203, 213, 225, 0.78)",
                  }}
                >
                  {item.label}
                </div>

                <div
                  style={{
                    marginTop: 6,
                    fontFamily: FONTS.display,
                    fontSize: isHighlightPrice ? 58 : 48,
                    fontWeight: 900,
                    lineHeight: 1.12,
                    fontVariantNumeric: "tabular-nums",
                    color: isHighlightPrice ? config.theme.brightGold : "#FFFFFF",
                    textShadow: isHighlightPrice
                      ? "0 0 28px rgba(245, 196, 81, 0.42)"
                      : "0 4px 18px rgba(0, 0, 0, 0.5)",
                  }}
                >
                  {item.prefix}
                  {formattedNumber}
                  {item.suffix}
                </div>

                <div
                  style={{
                    marginTop: 8,
                    fontFamily: FONTS.body,
                    fontSize: 21,
                    fontWeight: 400,
                    color: "rgba(203, 213, 225, 0.82)",
                  }}
                >
                  {item.note}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Glowing CTA Button + Brand Contact Footer */}
      <div
        style={{
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          opacity: ctaOpacity,
          transform: `translateY(${ctaY}px) scale(${ctaScale})`,
        }}
      >
        {/* Glowing Champagne-Gold CTA Pill */}
        <div
          style={{
            position: "relative",
            width: "100%",
            overflow: "hidden",
            borderRadius: 999,
            padding: "30px 40px",
            background:
              "linear-gradient(135deg, #FFE492 0%, #F5C451 48%, #D99B26 100%)",
            boxShadow: `0 18px 46px rgba(0, 0, 0, 0.55), 0 0 ${Math.round(42 * ctaGlowPulse)}px rgba(245, 196, 81, ${(0.65 * ctaGlowPulse).toFixed(2)}), 0 0 ${Math.round(88 * ctaGlowPulse)}px rgba(245, 196, 81, ${(0.32 * ctaGlowPulse).toFixed(2)}), inset 0 2px 1px rgba(255, 255, 255, 0.72)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 18,
          }}
        >
          {/* Animated Specular Light Sweep across CTA */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `linear-gradient(112deg, transparent ${ctaSweepPos - 18}%, rgba(255, 255, 255, 0.78) ${ctaSweepPos}%, transparent ${ctaSweepPos + 18}%)`,
              pointerEvents: "none",
            }}
          />

          <PhoneCall size={30} color="#0A1220" strokeWidth={2.6} />
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 30,
              fontWeight: 900,
              letterSpacing: "0.1em",
              color: "#09101D",
            }}
          >
            {config.specs.cta.buttonText}
          </span>
        </div>

        {/* Hotline & Subtext */}
        <div
          style={{
            marginTop: 26,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.display,
              fontSize: 36,
              fontWeight: 800,
              letterSpacing: "0.16em",
              color: "#FFFFFF",
              textShadow: "0 0 22px rgba(245, 196, 81, 0.35)",
            }}
          >
            HOTLINE: {config.specs.cta.hotline}
          </div>
          <div
            style={{
              fontFamily: FONTS.body,
              fontSize: 21,
              fontWeight: 400,
              color: "rgba(203, 213, 225, 0.78)",
              textAlign: "center",
            }}
          >
            {config.specs.cta.subtext}
          </div>
          <div
            style={{
              marginTop: 12,
              fontFamily: FONTS.display,
              fontSize: 17,
              fontWeight: 700,
              letterSpacing: "0.32em",
              color: "rgba(245, 196, 81, 0.72)",
            }}
          >
            {config.project.brandName} • {config.project.brandTag}
          </div>
        </div>
      </div>
    </div>
  );
};
