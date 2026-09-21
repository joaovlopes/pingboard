"use client";

import { useEffect, useState } from "react";
import { relTime } from "@/lib/format";

/**
 * "há 3 horas" que continua correto com a página aberta. O primeiro render usa
 * o horário do servidor (igual ao HTML, sem erro de hidratação) e logo em
 * seguida passa a usar o relógio do navegador.
 */
export function LiveTime({ iso, initialNowMs }: { iso: string; initialNowMs: number }) {
  const [now, setNow] = useState(initialNowMs);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  return <time dateTime={iso}>{relTime(iso, now)}</time>;
}
