/*
This file puts the language menu of langSelect.ts into the React app top bar, so the landing page and the app share
one menu with the same look and keyboard handling.
Edit this file when the way the menu is mounted changes. Do not copy this file.
*/

import { useEffect, useRef } from "react";
import { createLangSelect } from "./langSelect";

export function LangSelect() {
  const host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const menu = createLangSelect();
    host.current!.append(menu);
    return () => menu.remove();
  }, []);
  return <span ref={host} className="lang-select-host" />;
}
