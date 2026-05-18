"use client";

import { useEffect } from "react";

function setFavicon(href: string) {
  const existingIcons = document.querySelectorAll<HTMLLinkElement>(
    'link[rel="icon"], link[rel="shortcut icon"]'
  );
  existingIcons.forEach((icon) => {
    icon.parentNode?.removeChild(icon);
  });

  const link = document.createElement("link");
  link.rel = "icon";
  link.type = "image/png";
  link.href = `${href}?v=${Date.now()}`;
  document.head.appendChild(link);
}

export function ThemeAwareFavicon() {
  useEffect(() => {
    const root = document.documentElement;

    const update = () => {
      const isDark = root.classList.contains("dark");
      setFavicon(isDark ? "/favicon-dark.png" : "/favicon-light.png");
    };

    update();

    const observer = new MutationObserver(update);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => observer.disconnect();
  }, []);

  return null;
}
