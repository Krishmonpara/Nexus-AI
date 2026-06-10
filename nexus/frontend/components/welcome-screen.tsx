"use client"

import { useEffect, useState } from "react"
import { BarChart3 } from "lucide-react"
import { ShaderAnimation } from "@/components/ui/shader-animation"
import { GlowButton } from "@/components/ui/glowing-button"
import { ShineBorder } from "@/components/ui/shine-border"
import { GooeyText } from "@/components/ui/gooey-text-morphing"

const SESSION_KEY = "nexus_welcomed"

const MORPH_TEXTS = [
  "Telemetry",
  "Intelligence",
  "Analytics",
  "Precision",
  "Control",
]

export function WelcomeScreen() {
  const [visible, setVisible] = useState(false)
  const [fading,  setFading]  = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    const alreadySeen = sessionStorage.getItem(SESSION_KEY)
    if (!alreadySeen) setVisible(true)
  }, [])

  const dismiss = () => {
    setFading(true)
    setTimeout(() => {
      setVisible(false)
      sessionStorage.setItem(SESSION_KEY, "1")
    }, 600)
  }

  if (!mounted || !visible) return null

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{
        opacity: fading ? 0 : 1,
        transition: "opacity 0.6s ease",
        pointerEvents: fading ? "none" : "auto",
      }}
    >
      {/* Shader background */}
      <div className="absolute inset-0">
        <ShaderAnimation />
      </div>

      {/* Dark vignette */}
      <div
        className="absolute inset-0"
        style={{
          background: "radial-gradient(ellipse at center, rgba(0,0,0,0.3) 0%, rgba(0,0,0,0.78) 100%)",
        }}
      />

      {/* Card */}
      <div className="relative z-10 w-full max-w-md px-6 select-none">
        <ShineBorder
          borderRadius={16}
          borderWidth={2}
          duration={8}
          color={["#f59e0b", "#fde68a", "#d97706", "#FF9E1B"]}
          className="w-full !bg-black/65 backdrop-blur-md !rounded-2xl !p-8 text-center"
        >
          {/* Logo mark */}
          <div
            className="w-14 h-14 rounded-xl flex items-center justify-center mx-auto mb-5"
            style={{
              background: "rgba(245,158,11,0.15)",
              border: "1px solid rgba(245,158,11,0.4)",
              boxShadow: "0 0 32px rgba(245,158,11,0.2)",
            }}
          >
            <BarChart3 className="w-7 h-7" style={{ color: "#f59e0b" }} strokeWidth={2} />
          </div>

          {/* Brand */}
          <div
            className="font-mono font-black tracking-widest mb-1"
            style={{
              fontSize: "clamp(2.5rem, 7vw, 4.5rem)",
              letterSpacing: "0.25em",
              color: "#ffffff",
              textShadow: "0 0 40px rgba(245,158,11,0.6), 0 0 80px rgba(245,158,11,0.2)",
            }}
          >
            NEXUS
          </div>

          {/* Gooey morphing subtitle */}
          <GooeyText
            texts={MORPH_TEXTS}
            morphTime={1.2}
            cooldownTime={2.5}
            className="h-14 mb-1"
            textClassName="font-mono font-bold tracking-[0.3em] uppercase !text-2xl !text-[#f59e0b]"
          />

          {/* Static label */}
          <div
            className="font-mono tracking-widest uppercase mb-1"
            style={{ fontSize: "0.65rem", color: "rgba(245,158,11,0.6)", letterSpacing: "0.4em" }}
          >
            Industrial Intelligence Platform
          </div>

          {/* Divider */}
          <div className="w-16 h-px mx-auto my-5" style={{ background: "rgba(245,158,11,0.3)" }} />

          {/* Tagline */}
          <div
            className="font-mono mb-8 leading-relaxed"
            style={{ fontSize: "0.75rem", color: "rgba(240,240,240,0.5)" }}
          >
            Real-time telemetry · ML ops · AI-native fleet management
          </div>

          {/* CTA */}
          <div className="flex justify-center">
            <GlowButton
              glowColor="#f59e0b"
              onClick={dismiss}
              className="font-mono font-bold tracking-widest text-sm !px-10 !h-12"
            >
              GET STARTED
            </GlowButton>
          </div>
        </ShineBorder>
      </div>
    </div>
  )
}
