"""Generuje animowany nagłówek README STYK (SVG + SMIL, bez JS i bez zewnętrznych fontów).

Użycie: python make_header.py <katalog_wyjściowy>
Tworzy styk-header-dark.svg i styk-header-light.svg.
"""

import math
import random
import sys
from pathlib import Path

W, H = 1200, 360
DUR = 10.0  # jedna pętla animacji mapy i haseł (s)

THEMES = {
    "dark": dict(
        bg0="#08161a", bg1="#0c1f33", glow_a="#2fc48a", glow_b="#2f6fe0", glow_op="0.30",
        ink="#ffffff", muted="#93aaa8", label="#46d39a",
        panel="#0e2427", panel_op="0.78", panel_edge="#22484a", grid="#16363a",
        building="#173a3d", building_edge="#24585a", roof="#1c4447",
        route="#46d39a", ghost="#4d6b6b", stop="#8fb3ff", stop_fill="#0e2427",
        done="#46d39a", on_done="#06231a", along="#46d39a", together="#8fb3ff",
        signal="#ffc21a", on_signal="#0f1a1c", walker_fill="#ffffff",
        lens="#ffffff", check="#0f1a1c",
        cell="#0f2a2d", cell2="#12333a", cell_a="#2fc48a", cell_b="#6f97f5",
        title_a="#46d39a", title_b="#8fb3ff", caption="#cfe0de",
    ),
    "light": dict(
        bg0="#f4f7f6", bg1="#e6eefc", glow_a="#46d39a", glow_b="#6f97f5", glow_op="0.28",
        ink="#0f1a1c", muted="#535f63", label="#00875a",
        panel="#ffffff", panel_op="0.92", panel_edge="#d5dddb", grid="#e9eeed",
        building="#dfe6e4", building_edge="#c0cbc8", roof="#eef2f1",
        route="#00875a", ghost="#aab6b3", stop="#2457d6", stop_fill="#ffffff",
        done="#00875a", on_done="#ffffff", along="#00875a", together="#2457d6",
        signal="#ffc21a", on_signal="#0f1a1c", walker_fill="#ffffff",
        lens="#0f1a1c", check="#ffffff",
        cell="#e3e9e7", cell2="#d9e2df", cell_a="#46d39a", cell_b="#8fb3ff",
        title_a="#00875a", title_b="#2457d6", caption="#263336",
    ),
}

SANS = "'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace"

# Trasa „Po drodze” na schemacie kampusu (prawy panel).
ROUTE = [(690, 262), (790, 262), (790, 186), (930, 186), (930, 112), (1060, 112), (1060, 172), (1122, 172)]
STOPS = [(790, 224), (860, 186), (1000, 112)]
GHOST = [(690, 262), (1122, 262), (1122, 172)]
BUILDINGS = [
    (700, 88, 78, 40), (700, 140, 78, 34), (802, 88, 116, 36), (802, 134, 116, 42),
    (705, 196, 70, 52), (802, 198, 116, 52), (942, 124, 106, 46), (942, 184, 150, 62),
    (1072, 88, 72, 40),
]
T_START, T_END = 0.06, 0.62  # ułamki pętli: marsz od startu do celu


def seg_len(a, b):
    return math.hypot(b[0] - a[0], b[1] - a[1])


def route_len(points):
    return sum(seg_len(points[i], points[i + 1]) for i in range(len(points) - 1))


def frac_at(points, target):
    """Ułamek długości trasy, na którym leży punkt ``target`` (leży na jednym z odcinków)."""
    total, acc = route_len(points), 0.0
    for i in range(len(points) - 1):
        a, b = points[i], points[i + 1]
        L = seg_len(a, b)
        # czy target leży na odcinku a-b
        cross = (b[0] - a[0]) * (target[1] - a[1]) - (b[1] - a[1]) * (target[0] - a[0])
        within = min(a[0], b[0]) - 0.1 <= target[0] <= max(a[0], b[0]) + 0.1 and min(a[1], b[1]) - 0.1 <= target[1] <= max(a[1], b[1]) + 0.1
        if abs(cross) < 1e-6 and within:
            return (acc + seg_len(a, target)) / total
        acc += L
    raise ValueError(target)


def d_of(points):
    return "M" + " L".join(f"{x} {y}" for x, y in points)


def kt(*times):
    return ";".join(f"{t:.4f}" for t in times)


def build(theme: str) -> str:
    c = THEMES[theme]
    rnd = random.Random(7)
    L = route_len(ROUTE)
    t_stops = [T_START + (T_END - T_START) * frac_at(ROUTE, s) for s in STOPS]
    out = []
    a = out.append
    a(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" '
      f'aria-label="STYK: to, co dla Ciebie jest codziennością, dla kogoś innego może być rozwiązaniem problemu">')
    a("<defs>")
    a(f'<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{c["bg0"]}"/><stop offset="1" stop-color="{c["bg1"]}"/></linearGradient>')
    a(f'<radialGradient id="ga" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="{c["glow_a"]}" stop-opacity="{c["glow_op"]}"/><stop offset="1" stop-color="{c["glow_a"]}" stop-opacity="0"/></radialGradient>')
    a(f'<radialGradient id="gb" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="{c["glow_b"]}" stop-opacity="{c["glow_op"]}"/><stop offset="1" stop-color="{c["glow_b"]}" stop-opacity="0"/></radialGradient>')
    a(f'<linearGradient id="title" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{c["title_a"]}"/><stop offset="1" stop-color="{c["title_b"]}"/>'
      f'<animate attributeName="x1" values="0;-0.6;0" dur="8s" repeatCount="indefinite"/><animate attributeName="x2" values="1;0.4;1" dur="8s" repeatCount="indefinite"/></linearGradient>')
    a(f'<clipPath id="frame"><rect width="{W}" height="{H}" rx="18"/></clipPath>')
    a('<clipPath id="panelclip"><rect x="650" y="36" width="510" height="268" rx="16"/></clipPath>')
    # Pisanie haseł: dwa zdania na zmianę, każde w swoim prostokącie przycinającym.
    TW = 488
    a(f'<clipPath id="typeA"><rect x="60" y="178" width="0" height="34"><animate attributeName="width" values="0;{TW};{TW};0;0" keyTimes="{kt(0, 0.2, 0.42, 0.47, 1)}" dur="{DUR}s" repeatCount="indefinite"/></rect></clipPath>')
    a(f'<clipPath id="typeB"><rect x="60" y="178" width="0" height="34"><animate attributeName="width" values="0;0;{TW};{TW};0;0" keyTimes="{kt(0, 0.5, 0.7, 0.92, 0.97, 1)}" dur="{DUR}s" repeatCount="indefinite"/></rect></clipPath>')
    a("</defs>")

    a('<g clip-path="url(#frame)">')
    a(f'<rect width="{W}" height="{H}" fill="url(#bg)"/>')
    # Aura jak w nagłówku aplikacji: zielona z lewej, niebieska z prawej, powoli dryfuje.
    a('<ellipse cx="180" cy="40" rx="420" ry="260" fill="url(#ga)"><animate attributeName="cx" values="180;260;180" dur="14s" repeatCount="indefinite"/></ellipse>')
    a('<ellipse cx="1000" cy="300" rx="460" ry="280" fill="url(#gb)"><animate attributeName="cx" values="1000;900;1000" dur="16s" repeatCount="indefinite"/></ellipse>')

    # ---------- Lewa strona: znak, nazwa, hasła, statusy ----------
    a(f'<text x="60" y="62" font-family="{MONO}" font-size="14" letter-spacing="2" fill="{c["label"]}">// HACKATHON · „NIE MARNUJ — PODAJ DALEJ”</text>')

    # Znak STYK: dwa kręgi zjeżdżają się, wspólne pole i ptaszek pojawiają się po zetknięciu.
    s = 3.2  # skala znaku 36x24 -> ~115x77
    ox, oy = 56, 74
    def P(x, y):
        return f"{ox + x * s:.1f} {oy + y * s:.1f}"
    r = 9.6 * s
    cy = oy + 12 * s
    ax, bx = ox + 12 * s, ox + 24 * s
    a(f'<circle cx="{ax - 26:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="none" stroke="{c["along"]}" stroke-width="{2.2 * s * 0.55:.1f}">'
      f'<animate attributeName="cx" values="{ax - 26:.1f};{ax:.1f}" dur="1.1s" begin="0.2s" fill="freeze" calcMode="spline" keySplines="0.2 0 0.2 1"/></circle>')
    a(f'<circle cx="{bx + 26:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="none" stroke="{c["together"]}" stroke-width="{2.2 * s * 0.55:.1f}">'
      f'<animate attributeName="cx" values="{bx + 26:.1f};{bx:.1f}" dur="1.1s" begin="0.2s" fill="freeze" calcMode="spline" keySplines="0.2 0 0.2 1"/></circle>')
    lens = f"M{P(18, 4.5)} A{9.6 * s:.1f} {9.6 * s:.1f} 0 0 1 {P(18, 19.5)} A{9.6 * s:.1f} {9.6 * s:.1f} 0 0 1 {P(18, 4.5)} Z"
    a(f'<path d="{lens}" fill="{c["lens"]}" opacity="0"><animate attributeName="opacity" values="0;1" dur="0.35s" begin="1.25s" fill="freeze"/></path>')
    chk = f"M{P(15.6, 12.3)} L{P(17.4, 14.1)} L{P(20.4, 9.9)}"
    a(f'<path d="{chk}" fill="none" stroke="{c["check"]}" stroke-width="{1.5 * s:.1f}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="40" stroke-dashoffset="40">'
      f'<animate attributeName="stroke-dashoffset" values="40;0" dur="0.45s" begin="1.5s" fill="freeze"/></path>')

    a(f'<text x="196" y="150" font-family="{SANS}" font-size="104" font-weight="800" letter-spacing="6" fill="url(#title)">STYK</text>')

    # Hasła pisane na żywo (textLength trzyma stałą szerokość niezależnie od fontu).
    a(f'<g clip-path="url(#typeA)"><text x="60" y="203" font-family="{MONO}" font-size="22" textLength="{TW}" lengthAdjust="spacingAndGlyphs">'
      f'<tspan fill="{c["ink"]}">Idziesz i tak? </tspan><tspan fill="{c["along"]}">Zabierz coś po drodze.</tspan></text></g>')
    a(f'<g clip-path="url(#typeB)"><text x="60" y="203" font-family="{MONO}" font-size="22" textLength="{TW}" lengthAdjust="spacingAndGlyphs">'
      f'<tspan fill="{c["ink"]}">Uczysz się i tak? </tspan><tspan fill="{c["together"]}">Ktoś może dołączyć.</tspan></text></g>')
    xs = [60, 60 + TW, 60 + TW, 60, 60, 60 + TW, 60 + TW, 60, 60]
    a(f'<rect x="60" y="183" width="11" height="25" fill="{c["signal"]}">'
      f'<animate attributeName="x" values="{";".join(str(x + 4) for x in xs)}" keyTimes="{kt(0, 0.2, 0.42, 0.47, 0.5, 0.7, 0.92, 0.97, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
      f'<animate attributeName="opacity" values="1;1;0;0" keyTimes="0;0.5;0.5;1" dur="1s" repeatCount="indefinite" calcMode="discrete"/></rect>')

    a(f'<circle cx="66" cy="246" r="4.5" fill="{c["along"]}"><animate attributeName="opacity" values="1;0.25;1" dur="1.8s" repeatCount="indefinite"/></circle>')
    a(f'<circle cx="66" cy="246" r="4.5" fill="none" stroke="{c["along"]}" stroke-width="1.5"><animate attributeName="r" values="4.5;11" dur="1.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.8;0" dur="1.8s" repeatCount="indefinite"/></circle>')
    a(f'<text x="82" y="251" font-family="{MONO}" font-size="13" letter-spacing="1.5" fill="{c["muted"]}">POLICZONE NA ŻYWO · BEZ HARDKODU</text>')
    a(f'<text x="60" y="276" font-family="{MONO}" font-size="13" letter-spacing="1.5" fill="{c["muted"]}">PO DRODZE · RAZEM · JESZCZE RAZ · PROJEKTY</text>')
    a(f'<text x="60" y="301" font-family="{MONO}" font-size="13" letter-spacing="1.5" fill="{c["muted"]}">KAMPUS POLITECHNIKI ŚLĄSKIEJ · TRASY DIJKSTRĄ</text>')

    # ---------- Prawa strona: schemat kampusu z trasą „Po drodze” ----------
    a(f'<rect x="650" y="36" width="510" height="268" rx="16" fill="{c["panel"]}" fill-opacity="{c["panel_op"]}" stroke="{c["panel_edge"]}"/>')
    a('<g clip-path="url(#panelclip)">')
    for gx in range(650 + 24, 1160, 24):
        a(f'<line x1="{gx}" y1="36" x2="{gx}" y2="304" stroke="{c["grid"]}" stroke-width="1"/>')
    for gy in range(36 + 24, 304, 24):
        a(f'<line x1="650" y1="{gy}" x2="1160" y2="{gy}" stroke="{c["grid"]}" stroke-width="1"/>')
    for (x, y, w, h) in BUILDINGS:
        a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="5" fill="{c["building"]}" stroke="{c["building_edge"]}"/>')
        a(f'<rect x="{x + 5}" y="{y + 5}" width="{w - 10}" height="{max(h - 16, 6)}" rx="3" fill="{c["roof"]}" opacity="0.7"/>')
    a("</g>")

    # Nagłówek panelu i licznik minut.
    a(f'<text x="672" y="65" font-family="{MONO}" font-size="12" letter-spacing="1.5" fill="{c["muted"]}">PO DRODZE · NORMALNIE 8 MIN'
      f'<animate attributeName="opacity" values="1;0;1" keyTimes="{kt(0, T_END + 0.08, 0.99)}" dur="{DUR}s" repeatCount="indefinite" calcMode="discrete"/></text>')
    a(f'<text x="672" y="65" font-family="{MONO}" font-size="12" letter-spacing="1.5" fill="{c["along"]}" opacity="0">Z PRZYSTANKAMI 14 MIN · 3 PROŚBY'
      f'<animate attributeName="opacity" values="0;1;0" keyTimes="{kt(0, T_END + 0.08, 0.99)}" dur="{DUR}s" repeatCount="indefinite" calcMode="discrete"/></text>')
    a(f'<rect x="948" y="47" width="196" height="28" rx="14" fill="{c["signal"]}"/>')
    counter_times = [0] + t_stops + [1]
    labels = ["+0 min", "+2 min", "+4 min", "+6 min"]
    for i, lab in enumerate(labels):
        on0, on1 = counter_times[i], counter_times[i + 1]
        vals, keys = [], []
        if on0 > 0:
            vals += ["0", "1"]; keys += [0, on0]
        else:
            vals += ["1"]; keys += [0]
        if on1 < 1:
            vals += ["0"]; keys += [on1]
        a(f'<text x="1046" y="66" text-anchor="middle" font-family="{SANS}" font-size="15" font-weight="800" fill="{c["on_signal"]}" opacity="{1 if i == 0 else 0}">{lab} z 8 min zapasu'
          f'<animate attributeName="opacity" values="{";".join(vals)}" keyTimes="{kt(*keys)}" dur="{DUR}s" repeatCount="indefinite" calcMode="discrete"/></text>')

    # Trasa „normalnie” (przerywana) i z przystankami (rysowana na żywo).
    a(f'<path d="{d_of(GHOST)}" fill="none" stroke="{c["ghost"]}" stroke-width="3" stroke-dasharray="6 7" stroke-linecap="round" opacity="0.8"/>')
    fade = f'<animate attributeName="opacity" values="0;1;1;0;0" keyTimes="{kt(0, 0.04, 0.93, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
    a(f'<g opacity="0">{fade}')
    a(f'<path d="{d_of(ROUTE)}" fill="none" stroke="{c["route"]}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="{L:.1f}" stroke-dashoffset="{L:.1f}">'
      f'<animate attributeName="stroke-dashoffset" values="{L:.1f};{L:.1f};0;0" keyTimes="{kt(0, T_START, T_END, 1)}" dur="{DUR}s" repeatCount="indefinite"/></path>')
    a("</g>")

    # Start i cel.
    sx, sy = ROUTE[0]
    ex, ey = ROUTE[-1]
    a(f'<circle cx="{sx}" cy="{sy}" r="7" fill="{c["panel"]}" stroke="{c["route"]}" stroke-width="3"/>')
    a(f'<text x="{sx - 6}" y="{sy + 26}" font-family="{MONO}" font-size="11" fill="{c["caption"]}">DS „Strzecha”</text>')
    a(f'<text x="{ex + 22}" y="{ey - 22}" text-anchor="end" font-family="{MONO}" font-size="11" fill="{c["caption"]}">Wydział AEiI</text>')

    # Przystanki: prośby czekają (pulsujące), po przejściu stają się „wzięte” i wyskakuje +2 min.
    for i, ((x, y), t) in enumerate(zip(STOPS, t_stops), start=1):
        a(f'<circle cx="{x}" cy="{y}" r="9" fill="none" stroke="{c["stop"]}" stroke-width="2"><animate attributeName="r" values="9;17" dur="1.6s" begin="{i * 0.3:.1f}s" repeatCount="indefinite"/>'
          f'<animate attributeName="opacity" values="0.9;0" dur="1.6s" begin="{i * 0.3:.1f}s" repeatCount="indefinite"/></circle>')
        a(f'<circle cx="{x}" cy="{y}" r="10" fill="{c["stop_fill"]}" stroke="{c["stop"]}" stroke-width="2.5"/>')
        a(f'<text x="{x}" y="{y + 4.5}" text-anchor="middle" font-family="{SANS}" font-size="12" font-weight="800" fill="{c["stop"]}">{i}</text>')
        on = f'<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, t, t + 0.01, 0.93, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        a(f'<g opacity="0">{on}<circle cx="{x}" cy="{y}" r="11" fill="{c["done"]}"/>'
          f'<path d="M{x - 4.5} {y + 0.5} L{x - 1} {y + 4} L{x + 5} {y - 4}" fill="none" stroke="{c["on_done"]}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>')
        # chip +2 min unosi się i znika
        up = y > 130
        cy0 = y - 22 if up else y + 34
        a(f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, t, t + 0.01, t + 0.08, t + 0.12, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
          f'<animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 {-14 if up else 10};0 {-14 if up else 10}" keyTimes="{kt(0, t, t + 0.12, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
          f'<rect x="{x - 26}" y="{cy0 - 13}" width="52" height="20" rx="10" fill="{c["signal"]}"/>'
          f'<text x="{x}" y="{cy0 + 1.5}" text-anchor="middle" font-family="{SANS}" font-size="12" font-weight="800" fill="{c["on_signal"]}">+2 min</text></g>')

    # Idący punkt.
    a(f'<circle r="8" fill="{c["walker_fill"]}" stroke="{c["route"]}" stroke-width="3.5" opacity="0">{fade}'
      f'<animateMotion path="{d_of(ROUTE)}" keyPoints="0;0;1;1" keyTimes="{kt(0, T_START, T_END, 1)}" calcMode="linear" dur="{DUR}s" repeatCount="indefinite"/></circle>')

    # Cel: dwa kręgi zjeżdżają się w „styk” i pojawia się podpis.
    r2 = 15
    def ring(color, dx_from):
        return (f'<circle cy="{ey}" r="{r2}" fill="none" stroke="{color}" stroke-width="3.5" cx="{ex + dx_from}" opacity="0">'
                f'<animate attributeName="cx" values="{ex + dx_from};{ex + dx_from};{ex + (6 if dx_from > 0 else -6)};{ex + (6 if dx_from > 0 else -6)}" keyTimes="{kt(0, T_END, T_END + 0.06, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
                f'<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, T_END - 0.01, T_END, 0.93, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/></circle>')
    a(ring(c["along"], -24))
    a(ring(c["together"], 24))
    lens2 = f"M{ex} {ey - 13.6:.1f} A{r2} {r2} 0 0 1 {ex} {ey + 13.6:.1f} A{r2} {r2} 0 0 1 {ex} {ey - 13.6:.1f} Z"
    a(f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, T_END + 0.06, T_END + 0.08, 0.93, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
      f'<path d="{lens2}" fill="{c["lens"]}"/><path d="M{ex - 4} {ey + 0.5} L{ex - 1} {ey + 3.5} L{ex + 4} {ey - 3.5}" fill="none" stroke="{c["check"]}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>')
    a(f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, T_END + 0.08, T_END + 0.11, 0.93, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
      f'<text x="1144" y="290" text-anchor="end" font-family="{SANS}" font-size="15" font-weight="700" fill="{c["ink"]}">Styk! Oboje klikacie „tak”.</text></g>')

    # ---------- Pasek u dołu: punkty kampusu migoczą w kolorach trybów ----------
    size, gap = 9, 3
    cols = W // (size + gap) + 1
    for row in range(3):
        for col in range(cols):
            x = col * (size + gap) + 2
            y = 322 + row * (size + gap)
            base = c["cell"] if rnd.random() < 0.6 else c["cell2"]
            if rnd.random() < 0.13:
                hi = c["cell_a"] if rnd.random() < 0.5 else c["cell_b"]
                dur = rnd.uniform(2.4, 5.0)
                beg = rnd.uniform(0, 5)
                a(f'<rect x="{x}" y="{y}" width="{size}" height="{size}" rx="2" fill="{base}">'
                  f'<animate attributeName="fill" values="{base};{hi};{base}" dur="{dur:.1f}s" begin="{beg:.1f}s" repeatCount="indefinite"/></rect>')
            else:
                a(f'<rect x="{x}" y="{y}" width="{size}" height="{size}" rx="2" fill="{base}"/>')
    a("</g>")
    a("</svg>")
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    dest = Path(sys.argv[1])
    for theme in THEMES:
        (dest / f"styk-header-{theme}.svg").write_text(build(theme), encoding="utf-8", newline="\n")
        print(dest / f"styk-header-{theme}.svg")
