"use client"
// A canvas over a Leaflet map that is redrawn every frame, for the wind and swell animations.
// It is taken away as soon as the map is zoomed or panned and comes back, rebuilt for the new
// view and faded in, once the map has been still for VIEW_SETTLE_MS: drawing through a gesture
// shows a field over ground the screen has already moved off. The mobile overlays do the same.

import { useEffect } from "react"
import { useMap } from "react-leaflet"
import L from "leaflet"
import type { MapViewState } from "@/lib/map/project-lng-lat"
import { VIEW_SETTLE_MS } from "@/lib/map/view-change"
import { MAX_FRAME_SECONDS } from "@/lib/weather/velocity-frame"

type Size = { width: number; height: number }

/** Draws one frame on a cleared canvas, in CSS pixels from the map's top-left corner. */
export type DrawFrame = (
  context: CanvasRenderingContext2D,
  frame: { dtSeconds: number; timeSeconds: number },
) => void

/** Builds the drawing for one view of the map: what stays the same until the map next moves. */
export type MapScene = (view: MapViewState, size: Size) => DrawFrame

/**
 * @param scene what to draw, or null for no canvas. A new function rebuilds it, so memoise it.
 * @param opacity the canvas's opacity once faded in.
 */
export function useMapCanvas(scene: MapScene | null, opacity: number, fadeInMs: number) {
  const map = useMap()

  useEffect(() => {
    if (!scene) return
    const canvas = L.DomUtil.create("canvas", "leaflet-zoom-hide", map.getPanes().overlayPane)
    canvas.style.pointerEvents = "none"
    const context = canvas.getContext("2d")
    if (!context) {
      canvas.remove()
      return
    }

    let draw: DrawFrame | null = null
    let moving = false
    // When the map last came to rest; null until the next frame has stamped it.
    let stillSince: number | null = -Infinity
    let fadeStartedAt = 0
    let last: number | null = null
    let pixelRatio = 1

    function clear() {
      context!.setTransform(1, 0, 0, 1, 0, 0)
      context!.clearRect(0, 0, canvas.width, canvas.height)
      context!.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    }

    function build(): DrawFrame | null {
      const { x: width, y: height } = map.getSize()
      if (width === 0 || height === 0) return null
      pixelRatio = window.devicePixelRatio || 1
      canvas.width = width * pixelRatio
      canvas.height = height * pixelRatio
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0, 0]))
      const { lat, lng } = map.getCenter()
      // The shared maths counts zoom on 512 px tiles, Leaflet on 256 px ones.
      const view = { center: [lng, lat], zoom: map.getZoom() - 1, bearing: 0, pitch: 0 }
      return scene!(view as MapViewState, { width, height })
    }

    function hide() {
      moving = true
      draw = null
      clear()
    }

    function settle() {
      moving = false
      draw = null
      stillSince = null
      clear()
    }

    function tick(now: number) {
      frame = requestAnimationFrame(tick)
      const dtSeconds = last === null ? 0 : Math.min((now - last) / 1000, MAX_FRAME_SECONDS)
      last = now
      if (moving) return
      stillSince ??= now
      if (!draw) {
        if (now - stillSince < VIEW_SETTLE_MS) return
        draw = build()
        if (!draw) return
        fadeStartedAt = now
      }
      clear()
      draw(context!, { dtSeconds, timeSeconds: now / 1000 })
      canvas.style.opacity = String(opacity * Math.min(1, (now - fadeStartedAt) / fadeInMs))
    }

    map.on("movestart zoomstart", hide)
    map.on("moveend zoomend resize", settle)
    let frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      map.off("movestart zoomstart", hide)
      map.off("moveend zoomend resize", settle)
      canvas.remove()
    }
  }, [map, scene, opacity, fadeInMs])
}
