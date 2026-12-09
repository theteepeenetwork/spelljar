// Light / Dark / Match my device, and the in-app "Reduce motion" setting.
import { useEffect } from "react";
import type { Theme } from "../data/types";

export function useTheme(theme: Theme, reduceMotion: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => { root.dataset.theme = theme === "device" ? (mq.matches ? "dark" : "light") : theme; };
    apply();
    if (theme !== "device") return;
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => { document.documentElement.dataset.reduceMotion = String(reduceMotion); }, [reduceMotion]);
}
