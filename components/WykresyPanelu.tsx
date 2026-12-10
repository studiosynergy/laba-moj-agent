"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Dzien } from "@/lib/panel";

// Lekcja 11, W2: wykresy dzień po dniu (Recharts działa tylko w przeglądarce).
// Dostaje gotowe liczby z serwera — żadnych kluczy ani zapytań do bazy.

const krotko = (d: string) => d.slice(8, 10) + "." + d.slice(5, 7);
const liczba = (n: number) => n.toLocaleString("pl-PL");

function Wykres({ tytul, zrodlo, children }: { tytul: string; zrodlo: string; children: React.ReactElement }) {
  return (
    <figure className="wykres">
      <figcaption>
        <strong>{tytul}</strong>
        <small>{zrodlo}</small>
      </figcaption>
      <div className="wykres-pole">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

const os = { stroke: "var(--tekst-2)", fontSize: 12, tickLine: false, axisLine: false } as const;
const podpowiedz = {
  contentStyle: { background: "var(--karta)", border: "1px solid var(--ramka)", borderRadius: 12, color: "var(--tekst)" },
  labelFormatter: (d: unknown) => krotko(String(d)),
  formatter: (v: unknown) => liczba(Number(v)),
};

export default function WykresyPanelu({ dni }: { dni: Dzien[] }) {
  return (
    <div className="wykresy">
      <Wykres tytul="Aktywni użytkownicy i rozmowy" zrodlo="api_usage + conversations, dzień w czasie polskim">
        <BarChart data={dni} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--ramka)" />
          <XAxis dataKey="dzien" tickFormatter={krotko} {...os} />
          <YAxis allowDecimals={false} {...os} />
          <Tooltip {...podpowiedz} cursor={{ fill: "var(--drugi-hover-tlo)" }} />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          <Bar dataKey="uzytkownicy" name="Użytkownicy" fill="var(--fiolet)" radius={[6, 6, 0, 0]} />
          <Bar dataKey="rozmowy" name="Rozmowy" fill="var(--szalwia-d)" radius={[6, 6, 0, 0]} />
        </BarChart>
      </Wykres>
      <Wykres tytul="Tokeny" zrodlo="api_usage: input_tokens i output_tokens">
        <AreaChart data={dni} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--ramka)" />
          <XAxis dataKey="dzien" tickFormatter={krotko} {...os} />
          <YAxis {...os} width={72} tickFormatter={(v: number) => liczba(v)} />
          <Tooltip {...podpowiedz} />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          <Area type="monotone" dataKey="wejscie" name="Wejściowe" stackId="t" stroke="var(--fiolet-d)" fill="var(--fiolet)" fillOpacity={0.35} />
          <Area type="monotone" dataKey="wyjscie" name="Wyjściowe" stackId="t" stroke="var(--szalwia-d)" fill="var(--szalwia)" fillOpacity={0.6} />
        </AreaChart>
      </Wykres>
    </div>
  );
}
