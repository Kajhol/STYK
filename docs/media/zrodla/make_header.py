"""Generuje animowany nagłówek README STYK (SVG + SMIL, bez JS i bez zewnętrznych fontów).

Użycie: python make_header.py <katalog_wyjściowy>
Tworzy styk-header-dark.svg i styk-header-light.svg na podstawie prawdziwej
geometrii budynków 3D kampusu Politechniki Śląskiej z backend/app/campus/campus_map.json.
"""

import json
import math
import sys
from pathlib import Path

W, H = 1200, 380
DUR = 14.0  # jedna pętla animacji: Scena 1 (Po drodze 3D) -> Scena 2 (Wspólne zainteresowania)

# Prawy panel z mapą 3D kampusu
PX, PY, PW, PH = 612, 28, 552, 324
MAP_X0, MAP_Y0, MAP_X1, MAP_Y1 = 626, 84, 1146, 314

# Parametry projekcji 3D (spójne z frontend/src/components/domain/campus3d.ts)
Z_EXAGGERATION = 1.25
YAW_DEG = 72.0
PITCH_DEG = 48.0
SUN_LEN = math.hypot(-0.62, -0.58)
SUN_X = -0.62 / SUN_LEN
SUN_Y = -0.58 / SUN_LEN

HIGHLIGHT_BUILDINGS = {"B35", "B41", "B27"}

THEMES = {
    "dark": dict(
        bg0="#07171a",
        bg1="#0d2536",
        frame_edge="#1b4348",
        glow_a="#2fc48a",
        glow_b="#2f6fe0",
        glow_op="0.28",
        ink="#ffffff",
        muted="#9eb7b5",
        soft_ink="#d6e6e4",
        pill_bg="#103632",
        pill_edge="#25675a",
        pill_text="#46d39a",
        bar_track="#15353a",
        card="#0d2226",
        card_op="0.90",
        card_edge="#265456",
        panel="#0b1d21",
        panel_op="0.94",
        panel_edge="#22484a",
        grid="#143236",
        park="#123029",
        pitch="#15382e",
        water="#102e42",
        road_major="#193d42",
        road_minor="#133035",
        shadow="#050e10",
        shadow_op="0.48",
        wall_light="#245357",
        wall_mid="#193d41",
        wall_dark="#112b2f",
        roof="#2b6166",
        roof_edge="#3a7b80",
        roof_hi="#1d5b4f",
        roof_hi_edge="#46d39a",
        roof_blue="#16355e",
        roof_blue_edge="#8fb3ff",
        route="#46d39a",
        route_halo="#0b1d21",
        ghost="#587a7b",
        stop="#8fb3ff",
        stop_fill="#0b1d21",
        done="#46d39a",
        on_done="#06231a",
        along="#46d39a",
        along_bg="#10362b",
        together="#8fb3ff",
        together_bg="#14294a",
        tag_blue_bg="#2457d6",
        neutral_pill_bg="#122b30",
        neutral_pill_edge="#2a575b",
        signal="#ffc21a",
        on_signal="#0f1a1c",
        walker_fill="#ffffff",
        lens="#ffffff",
        check="#0f1a1c",
        tag_bg="#08161a",
        tag_edge="#2a5a5c",
        title_a="#46d39a",
        title_b="#8fb3ff",
    ),
    "light": dict(
        bg0="#f4f8f7",
        bg1="#e6eefc",
        frame_edge="#cdd9d7",
        glow_a="#46d39a",
        glow_b="#6f97f5",
        glow_op="0.24",
        ink="#0f1a1c",
        muted="#455256",
        soft_ink="#263336",
        pill_bg="#ddf2e8",
        pill_edge="#a8dec4",
        pill_text="#005c3d",
        bar_track="#d5e0de",
        card="#ffffff",
        card_op="0.94",
        card_edge="#cfd8d6",
        panel="#e9eeec",
        panel_op="0.96",
        panel_edge="#cbd5d2",
        grid="#dbe2e0",
        park="#d6e7db",
        pitch="#c4decb",
        water="#b9d7ea",
        road_major="#ffffff",
        road_minor="#f4f7f6",
        shadow="#0f1a1c",
        shadow_op="0.14",
        wall_light="#dfe6e4",
        wall_mid="#c0cbc8",
        wall_dark="#97a5a2",
        roof="#f8faf9",
        roof_edge="#b7c4c1",
        roof_hi="#ddf2e8",
        roof_hi_edge="#00875a",
        roof_blue="#e2e9fb",
        roof_blue_edge="#2457d6",
        route="#00875a",
        route_halo="#e9eeec",
        ghost="#8ea09c",
        stop="#2457d6",
        stop_fill="#ffffff",
        done="#00875a",
        on_done="#ffffff",
        along="#00875a",
        along_bg="#ddf2e8",
        together="#2457d6",
        together_bg="#e2e9fb",
        tag_blue_bg="#2457d6",
        neutral_pill_bg="#ffffff",
        neutral_pill_edge="#c5d0cd",
        signal="#ffc21a",
        on_signal="#0f1a1c",
        walker_fill="#ffffff",
        lens="#0f1a1c",
        check="#ffffff",
        tag_bg="#ffffff",
        tag_edge="#c5d0cd",
        title_a="#00875a",
        title_b="#2457d6",
    ),
}

SANS = "'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif"

T_START, T_END = 0.05, 0.36  # Scena 1: marsz po trasie w 0.00 -> 0.54


def load_campus():
    campus_path = Path(__file__).resolve().parents[3] / "backend" / "app" / "campus" / "campus_map.json"
    with campus_path.open("r", encoding="utf-8") as f:
        return json.load(f)


def seg_len(a, b):
    return math.hypot(b[0] - a[0], b[1] - a[1])


def route_len(points):
    return sum(seg_len(points[i], points[i + 1]) for i in range(len(points) - 1))


def point_at_frac(points, frac):
    total = route_len(points)
    target = max(0.0, min(1.0, frac)) * total
    acc = 0.0
    for i in range(len(points) - 1):
        a, b = points[i], points[i + 1]
        L = seg_len(a, b)
        if acc + L >= target or i == len(points) - 2:
            t = 0.0 if L < 1e-9 else (target - acc) / L
            t = max(0.0, min(1.0, t))
            return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        acc += L
    return points[-1]


def frac_at(points, target):
    total = route_len(points)
    acc = 0.0
    for i in range(len(points) - 1):
        a, b = points[i], points[i + 1]
        L = seg_len(a, b)
        cross = (b[0] - a[0]) * (target[1] - a[1]) - (b[1] - a[1]) * (target[0] - a[0])
        within = (
            min(a[0], b[0]) - 0.5 <= target[0] <= max(a[0], b[0]) + 0.5
            and min(a[1], b[1]) - 0.5 <= target[1] <= max(a[1], b[1]) + 0.5
        )
        if L > 1e-6 and abs(cross) / L < 0.5 and within:
            return (acc + seg_len(a, target)) / total
        acc += L
    best_i = min(range(len(points)), key=lambda idx: seg_len(points[idx], target))
    return route_len(points[: best_i + 1]) / total if best_i > 0 else 0.0


def d_of(points):
    return "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in points)


def kt(*times):
    return ";".join(f"{t:.4f}" for t in times)


def signed_area(ring):
    a = 0.0
    for i in range(len(ring)):
        x0, y0 = ring[i]
        x1, y1 = ring[(i + 1) % len(ring)]
        a += x0 * y1 - x1 * y0
    return a / 2.0


def normalize_ring(ring, clockwise):
    if len(ring) < 3:
        return ring
    is_cw = signed_area(ring) > 0
    return ring if is_cw == clockwise else list(reversed(ring))


class Projector3D:
    def __init__(self, focus_pts, yaw_deg=YAW_DEG, pitch_deg=PITCH_DEG):
        yaw = math.radians(yaw_deg)
        pitch = math.radians(pitch_deg)
        self.cosY = math.cos(yaw)
        self.sinY = math.sin(yaw)
        self.cosP = math.cos(pitch)
        self.sinP = math.sin(pitch)

        xs = [p[0] for p in focus_pts]
        ys = [p[1] for p in focus_pts]
        self.cx = (min(xs) + max(xs)) / 2.0
        self.cy = (min(ys) + max(ys)) / 2.0

        rotated = []
        for x, y in focus_pts:
            rx, ry = self._rot(x, y)
            rotated.append((rx, ry * self.cosP))

        pad_x = 34.0
        pad_y = 28.0
        x0 = min(p[0] for p in rotated) - pad_x
        x1 = max(p[0] for p in rotated) + pad_x
        y0 = min(p[1] for p in rotated) - pad_y - 34.0
        y1 = max(p[1] for p in rotated) + pad_y

        vw = MAP_X1 - MAP_X0
        vh = MAP_Y1 - MAP_Y0
        want = vw / vh
        if (x1 - x0) / max(1.0, y1 - y0) > want:
            h = (x1 - x0) / want
            c = (y0 + y1) / 2.0
            y0, y1 = c - h / 2.0, c + h / 2.0
        else:
            w = (y1 - y0) * want
            c = (x0 + x1) / 2.0
            x0, x1 = c - w / 2.0, c + w / 2.0

        self.x0 = x0
        self.y0 = y0
        self.k = vw / max(1.0, x1 - x0)

    def _rot(self, x, y):
        dx = x - self.cx
        dy = y - self.cy
        return dx * self.cosY - dy * self.sinY, dx * self.sinY + dy * self.cosY

    def project(self, x, y, z=0.0):
        rx, ry = self._rot(x, y)
        sx = MAP_X0 + (rx - self.x0) * self.k
        sy = MAP_Y0 + (ry * self.cosP - z * Z_EXAGGERATION * self.sinP - self.y0) * self.k
        return (sx, sy)

    def depth(self, x, y):
        return self._rot(x, y)[1]

    def rotate_dir(self, nx, ny):
        return (nx * self.cosY - ny * self.sinY, nx * self.sinY + ny * self.cosY)

    def unrotate_dir(self, rx, ry):
        return (rx * self.cosY + ry * self.sinY, -rx * self.sinY + ry * self.cosY)


def ring_to_path(ring, proj, z=0.0):
    if not ring:
        return ""
    pts = [proj.project(x, y, z) for x, y in ring]
    return "M" + " L".join(f"{sx:.1f} {sy:.1f}" for sx, sy in pts) + " Z"


def intersects_panel(pts_2d, margin=45.0):
    if not pts_2d:
        return False
    xs = [p[0] for p in pts_2d]
    ys = [p[1] for p in pts_2d]
    return not (
        max(xs) < PX - margin
        or min(xs) > PX + PW + margin
        or max(ys) < PY - margin
        or min(ys) > PY + PH + margin
    )


def build_walls(ring, height_m, proj, clockwise):
    if height_m <= 0.1 or len(ring) < 3:
        return []
    norm = normalize_ring(ring, clockwise)
    walls = []
    n = len(norm)
    for i in range(n):
        ax, ay = norm[i]
        bx, by = norm[(i + 1) % n]
        ex, ey = bx - ax, by - ay
        length = math.hypot(ex, ey)
        if length < 0.05:
            continue
        rnx, rny = proj.rotate_dir(ey / length, -ex / length)
        if rny <= 0.01:
            continue
        dot = rnx * SUN_X + rny * SUN_Y
        shade = "light" if dot > 0.2 else ("dark" if dot < -0.25 else "mid")
        a0 = proj.project(ax, ay, 0.0)
        b0 = proj.project(bx, by, 0.0)
        b1 = proj.project(bx, by, height_m)
        a1 = proj.project(ax, ay, height_m)
        mid_depth = (proj.depth(ax, ay) + proj.depth(bx, by)) / 2.0
        d = f"M{a0[0]:.1f} {a0[1]:.1f} L{b0[0]:.1f} {b0[1]:.1f} L{b1[0]:.1f} {b1[1]:.1f} L{a1[0]:.1f} {a1[1]:.1f} Z"
        walls.append((mid_depth, shade, d))
    walls.sort(key=lambda w: w[0])
    return walls


def mass_depth(ring, proj):
    if not ring:
        return 0.0
    ds = [proj.depth(x, y) for x, y in ring]
    return (sum(ds) / len(ds)) * 0.65 + max(ds) * 0.35


def build_campus_masses(buildings, proj):
    masses = []
    sh_ux, sh_uy = proj.unrotate_dir(-SUN_X * 0.52, -SUN_Y * 0.52)

    for b in buildings:
        bid = b["id"]
        highlighted = bid in HIGHLIGHT_BUILDINGS
        parts = b.get("parts") or []

        if parts:
            for part in parts:
                poly = part["polygon"]
                h = max(0.0, float(part.get("height_m") or 0.0))
                projected_check = [proj.project(x, y, 0.0) for x, y in poly] + [
                    proj.project(x, y, h) for x, y in poly
                ]
                if not intersects_panel(projected_check, margin=48.0):
                    continue
                sh_ring = [[x + h * sh_ux, y + h * sh_uy] for x, y in poly]
                masses.append(
                    dict(
                        bid=bid,
                        highlighted=highlighted,
                        height_m=h,
                        depth=mass_depth(poly, proj),
                        shadow_d=ring_to_path(sh_ring, proj, 0.0) if h > 0.5 else None,
                        walls=build_walls(poly, h, proj, True),
                        roof_d=ring_to_path(poly, proj, h),
                    )
                )
            continue

        poly = b["polygon"]
        holes = b.get("holes") or []
        h = max(0.0, float(b.get("height_m") or 0.0))
        projected_check = [proj.project(x, y, 0.0) for x, y in poly] + [
            proj.project(x, y, h) for x, y in poly
        ]
        if not intersects_panel(projected_check, margin=48.0):
            continue
        sh_rings = [[[x + h * sh_ux, y + h * sh_uy] for x, y in ring] for ring in [poly, *holes]]
        walls = build_walls(poly, h, proj, True)
        for hole in holes:
            walls.extend(build_walls(hole, h, proj, False))
        walls.sort(key=lambda w: w[0])
        roof_d = " ".join(ring_to_path(ring, proj, h) for ring in [poly, *holes] if ring)
        shadow_d = " ".join(ring_to_path(r, proj, 0.0) for r in sh_rings if r) if h > 0.5 else None
        masses.append(
            dict(
                bid=bid,
                highlighted=highlighted,
                height_m=h,
                depth=mass_depth(poly, proj),
                shadow_d=shadow_d,
                walls=walls,
                roof_d=roof_d,
            )
        )

    masses.sort(key=lambda m: (round(m["depth"], 1), m["height_m"]))
    return masses


def building_roof_center(buildings, bid, proj, extra_z=0.0):
    b = next(item for item in buildings if item["id"] == bid)
    parts = b.get("parts") or []
    if parts:
        poly = max(parts, key=lambda p: len(p["polygon"]))["polygon"]
        h = float(max(parts, key=lambda p: len(p["polygon"])).get("height_m") or 0.0)
    else:
        poly = b["polygon"]
        h = float(b.get("height_m") or 0.0)
    cx = sum(p[0] for p in poly) / len(poly)
    cy = sum(p[1] for p in poly) / len(poly)
    return proj.project(cx, cy, h + extra_z)


def pill_box(a, x, y, text, bg, edge, fg, pad_x=9, h=20, font_size=11, anchor="middle"):
    w = len(text) * (font_size * 0.58) + pad_x * 2
    if anchor == "middle":
        rx = x - w / 2.0
        tx = x
    elif anchor == "start":
        rx = x
        tx = x + w / 2.0
    else:
        rx = x - w
        tx = x - w / 2.0
    ry = y - h / 2.0
    a(f'<rect x="{rx:.1f}" y="{ry:.1f}" width="{w:.1f}" height="{h}" rx="{h / 2:.1f}" fill="{bg}" stroke="{edge}" stroke-width="1"/>')
    a(f'<text x="{tx:.1f}" y="{y + font_size * 0.35:.1f}" text-anchor="middle" font-family="{SANS}" font-size="{font_size}" font-weight="700" fill="{fg}">{text}</text>')


def build(theme: str, campus: dict) -> str:
    c = THEMES[theme]

    routes = {(r["from_place_id"], r["to_place_id"]): r["path"] for r in campus["routes"]}
    raw_a = routes[("akademik", "sklep")]
    raw_b = routes[("sklep", "wydzial")]
    raw_route = raw_a + raw_b[1:]
    raw_ghost = routes[("akademik", "wydzial")]

    proj = Projector3D(raw_route + raw_ghost)
    route_pts = [proj.project(x, y, 0.0) for x, y in raw_route]
    ghost_pts = [proj.project(x, y, 0.0) for x, y in raw_ghost]

    stop1_raw = raw_a[-1]  # Żabka przy Mrowisku
    stop2_raw = point_at_frac(raw_b, 0.44)  # przy akademikach
    stop3_raw = point_at_frac(raw_b, 0.80)  # podejście pod AEiI
    stop_pts = [proj.project(x, y, 0.0) for x, y in (stop1_raw, stop2_raw, stop3_raw)]

    L = route_len(route_pts)
    t_stops = [T_START + (T_END - T_START) * frac_at(route_pts, s) for s in stop_pts]

    masses = build_campus_masses(campus["buildings"], proj)
    terrain = campus["terrain"]

    # Punkty dla Sceny 2 (łączenia osób o podobnych zainteresowaniach na tym samym kampusie 3D):
    # B41 (Mrowisko / lewo) <-> B27 (AEiI / prawo) — oba wyraźnie widoczne na makiecie 3D
    ax_p, ay_p = building_roof_center(campus["buildings"], "B41", proj, extra_z=2.0)
    bx_p, by_p = building_roof_center(campus["buildings"], "B27", proj, extra_z=2.0)
    mx_p, my_p = (ax_p + bx_p) / 2.0, min(ay_p, by_p) - 58.0
    arc_d = f"M{ax_p:.1f} {ay_p:.1f} Q{mx_p:.1f} {my_p:.1f} {bx_p:.1f} {by_p:.1f}"
    arc_rev = f"M{bx_p:.1f} {by_p:.1f} Q{mx_p:.1f} {my_p:.1f} {ax_p:.1f} {ay_p:.1f}"
    mid_arc_x = 0.25 * ax_p + 0.5 * mx_p + 0.25 * bx_p
    mid_arc_y = 0.25 * ay_p + 0.5 * my_p + 0.25 * by_p
    arc_len = 380.0

    out = []
    a = out.append
    a(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" '
        f'aria-label="STYK: Po drodze, Razem i łączenie osób o podobnych zainteresowaniach na makiecie 3D kampusu Politechniki Śląskiej">'
    )
    a("<defs>")
    a(f'<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{c["bg0"]}"/><stop offset="1" stop-color="{c["bg1"]}"/></linearGradient>')
    a(f'<radialGradient id="ga" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="{c["glow_a"]}" stop-opacity="{c["glow_op"]}"/><stop offset="1" stop-color="{c["glow_a"]}" stop-opacity="0"/></radialGradient>')
    a(f'<radialGradient id="gb" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="{c["glow_b"]}" stop-opacity="{c["glow_op"]}"/><stop offset="1" stop-color="{c["glow_b"]}" stop-opacity="0"/></radialGradient>')
    a(
        f'<linearGradient id="title" x1="0" y1="0" x2="1" y2="0">'
        f'<stop offset="0" stop-color="{c["title_a"]}"/><stop offset="1" stop-color="{c["title_b"]}"/>'
        f'<animate attributeName="x1" values="0;-0.5;0" dur="9s" repeatCount="indefinite"/>'
        f'<animate attributeName="x2" values="1;0.5;1" dur="9s" repeatCount="indefinite"/></linearGradient>'
    )
    a(f'<linearGradient id="fusion" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{c["along"]}"/><stop offset="1" stop-color="{c["together"]}"/></linearGradient>')
    a(f'<clipPath id="frame"><rect width="{W}" height="{H}" rx="20"/></clipPath>')
    a(f'<clipPath id="panelclip"><rect x="{PX}" y="{PY}" width="{PW}" height="{PH}" rx="18"/></clipPath>')
    a("</defs>")

    a('<g clip-path="url(#frame)">')
    a(f'<rect width="{W}" height="{H}" fill="url(#bg)"/>')
    a('<ellipse cx="180" cy="40" rx="430" ry="260" fill="url(#ga)"><animate attributeName="cx" values="180;250;180" dur="14s" repeatCount="indefinite"/></ellipse>')
    a('<ellipse cx="1000" cy="310" rx="460" ry="280" fill="url(#gb)"><animate attributeName="cx" values="1000;910;1000" dur="16s" repeatCount="indefinite"/></ellipse>')

    # =========================================================================
    # LEWA KOLUMNA: hackathon, marka STYK, rotujący przekaz produktowy, pasje
    # =========================================================================
    a(f'<rect x="48" y="30" width="336" height="26" rx="13" fill="{c["pill_bg"]}" stroke="{c["pill_edge"]}"/>')
    a(f'<circle cx="64" cy="43" r="4" fill="{c["along"]}"><animate attributeName="opacity" values="1;0.35;1" dur="2.2s" repeatCount="indefinite"/></circle>')
    a(f'<text x="76" y="47.5" font-family="{SANS}" font-size="11.5" font-weight="700" letter-spacing="1.2" fill="{c["pill_text"]}">HACKATHON · „NIE MARNUJ — PODAJ DALEJ”</text>')

    # Znak STYK: dwa kręgi zjeżdżają się, wspólne pole i ptaszek pojawiają się po zetknięciu.
    s = 2.9
    ox, oy = 46, 70
    def P(x, y):
        return f"{ox + x * s:.1f} {oy + y * s:.1f}"
    r = 9.6 * s
    cy_logo = oy + 12 * s
    ax_l, bx_l = ox + 12 * s, ox + 24 * s
    a(
        f'<circle cx="{ax_l - 22:.1f}" cy="{cy_logo:.1f}" r="{r:.1f}" fill="none" stroke="{c["along"]}" stroke-width="3.6">'
        f'<animate attributeName="cx" values="{ax_l - 22:.1f};{ax_l:.1f}" dur="1.0s" begin="0.15s" fill="freeze" calcMode="spline" keySplines="0.2 0 0.2 1"/></circle>'
    )
    a(
        f'<circle cx="{bx_l + 22:.1f}" cy="{cy_logo:.1f}" r="{r:.1f}" fill="none" stroke="{c["together"]}" stroke-width="3.6">'
        f'<animate attributeName="cx" values="{bx_l + 22:.1f};{bx_l:.1f}" dur="1.0s" begin="0.15s" fill="freeze" calcMode="spline" keySplines="0.2 0 0.2 1"/></circle>'
    )
    lens = f"M{P(18, 4.5)} A{r:.1f} {r:.1f} 0 0 1 {P(18, 19.5)} A{r:.1f} {r:.1f} 0 0 1 {P(18, 4.5)} Z"
    a(f'<path d="{lens}" fill="{c["lens"]}" opacity="0"><animate attributeName="opacity" values="0;1" dur="0.35s" begin="1.1s" fill="freeze"/></path>')
    chk = f"M{P(15.6, 12.3)} L{P(17.4, 14.1)} L{P(20.4, 9.9)}"
    a(
        f'<path d="{chk}" fill="none" stroke="{c["check"]}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="40" stroke-dashoffset="40">'
        f'<animate attributeName="stroke-dashoffset" values="40;0" dur="0.4s" begin="1.35s" fill="freeze"/></path>'
    )
    a(f'<text x="174" y="136" font-family="{SANS}" font-size="84" font-weight="800" letter-spacing="4" fill="url(#title)">STYK</text>')

    # 3 płynne nagłówki produktowe (zsynchronizowane ze scenami na mapie 3D, bez terminalowego kursora).
    a(
        f'<g opacity="1">'
        f'<animate attributeName="opacity" values="1;1;0;0;1" keyTimes="{kt(0, 0.34, 0.37, 0.97, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -4;0 6;0 0" keyTimes="{kt(0, 0.34, 0.37, 0.97, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<text x="48" y="182" font-family="{SANS}" font-size="20" font-weight="700">'
        f'<tspan fill="{c["ink"]}">Idziesz i tak? </tspan><tspan fill="{c["along"]}">Zabierz coś po drodze.</tspan></text></g>'
    )
    a(
        f'<g opacity="0">'
        f'<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, 0.35, 0.38, 0.51, 0.54, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<animateTransform attributeName="transform" type="translate" values="0 6;0 6;0 0;0 0;0 -4;0 6" keyTimes="{kt(0, 0.35, 0.38, 0.51, 0.54, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<text x="48" y="182" font-family="{SANS}" font-size="20" font-weight="700">'
        f'<tspan fill="{c["ink"]}">Robisz coś na kampusie? </tspan><tspan fill="{c["together"]}">Ktoś może dołączyć.</tspan></text></g>'
    )
    a(
        f'<g opacity="0">'
        f'<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, 0.53, 0.56, 0.96, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<animateTransform attributeName="transform" type="translate" values="0 6;0 6;0 0;0 0;0 -4;0 6" keyTimes="{kt(0, 0.53, 0.56, 0.96, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<text x="48" y="182" font-family="{SANS}" font-size="18.5" font-weight="700">'
        f'<tspan fill="{c["ink"]}">Podobne pasje obok? </tspan><tspan fill="{c["together"]}">Łączymy, choć o sobie nie wiecie.</tspan></text></g>'
    )

    # 3-segmentowy pasek postępu
    a(f'<rect x="48" y="198" width="132" height="3.5" rx="1.75" fill="{c["bar_track"]}"/>')
    a(
        f'<rect x="48" y="198" width="132" height="3.5" rx="1.75" fill="{c["along"]}">'
        f'<animate attributeName="opacity" values="1;1;0.25;0.25;1" keyTimes="{kt(0, 0.35, 0.37, 0.98, 1)}" dur="{DUR}s" repeatCount="indefinite"/></rect>'
    )
    a(f'<rect x="188" y="198" width="104" height="3.5" rx="1.75" fill="{c["bar_track"]}"/>')
    a(
        f'<rect x="188" y="198" width="104" height="3.5" rx="1.75" fill="{c["together"]}" opacity="0.25">'
        f'<animate attributeName="opacity" values="0.25;0.25;1;1;0.25;0.25" keyTimes="{kt(0, 0.35, 0.37, 0.53, 0.55, 1)}" dur="{DUR}s" repeatCount="indefinite"/></rect>'
    )
    a(f'<rect x="300" y="198" width="212" height="3.5" rx="1.75" fill="{c["bar_track"]}"/>')
    a(
        f'<rect x="300" y="198" width="212" height="3.5" rx="1.75" fill="url(#fusion)" opacity="0.25">'
        f'<animate attributeName="opacity" values="0.25;0.25;1;1;0.25" keyTimes="{kt(0, 0.53, 0.55, 0.97, 1)}" dur="{DUR}s" repeatCount="indefinite"/></rect>'
    )

    # Stała karta o ludziach z podobnymi zainteresowaniami, którzy o sobie nie wiedzą
    a(f'<rect x="48" y="218" width="530" height="68" rx="14" fill="{c["card"]}" fill-opacity="{c["card_op"]}" stroke="{c["card_edge"]}" stroke-width="1.2"/>')
    a(f'<circle cx="71" cy="252" r="6.5" fill="none" stroke="{c["along"]}" stroke-width="2.2"/>')
    a(f'<circle cx="78.5" cy="252" r="6.5" fill="none" stroke="{c["together"]}" stroke-width="2.2"/>')
    a(
        f'<circle cx="74.75" cy="252" r="9" fill="none" stroke="{c["together"]}" stroke-width="1.5">'
        f'<animate attributeName="r" values="9;16" dur="2.2s" repeatCount="indefinite"/>'
        f'<animate attributeName="opacity" values="0.75;0" dur="2.2s" repeatCount="indefinite"/></circle>'
    )
    a(f'<text x="98" y="245" font-family="{SANS}" font-size="14.5" font-weight="700" fill="{c["ink"]}">Obok są osoby o podobnych zainteresowaniach —</text>')
    a(f'<text x="98" y="266" font-family="{SANS}" font-size="13.5" font-weight="500" fill="{c["soft_ink"]}">często nawet o tym nie wiedzą. STYK naturalnie je łączy.</text>')

    # 4 produktowe pigułki
    pills = [
        ("Po drodze", c["along_bg"], c["along"], c["along"]),
        ("Razem", c["together_bg"], c["together"], c["together"]),
        ("Wspólne pasje", c["neutral_pill_bg"], c["neutral_pill_edge"], c["ink"]),
        ("Projekty", c["neutral_pill_bg"], c["neutral_pill_edge"], c["ink"]),
    ]
    px_cur = 48.0
    for text, pbg, pedge, pfg in pills:
        pw = len(text) * 7.6 + 26
        a(f'<rect x="{px_cur:.1f}" y="304" width="{pw:.1f}" height="28" rx="14" fill="{pbg}" stroke="{pedge}" stroke-width="1.2"/>')
        a(f'<text x="{px_cur + pw / 2:.1f}" y="322.5" text-anchor="middle" font-family="{SANS}" font-size="13" font-weight="700" fill="{pfg}">{text}</text>')
        px_cur += pw + 10

    # =========================================================================
    # PRAWA KOLUMNA: prawdziwa makieta 3D kampusu Politechniki Śląskiej
    # =========================================================================
    a(f'<rect x="{PX}" y="{PY}" width="{PW}" height="{PH}" rx="18" fill="{c["panel"]}" fill-opacity="{c["panel_op"]}" stroke="{c["panel_edge"]}" stroke-width="1.2"/>')
    a('<g clip-path="url(#panelclip)">')

    # Siatka podłoża 3D co 50 m
    grid_segs = []
    for gx in range(50, 1200, 50):
        p0 = proj.project(gx, 400, 0.0)
        p1 = proj.project(gx, 1250, 0.0)
        if intersects_panel([p0, p1], margin=20):
            grid_segs.append(f"M{p0[0]:.1f} {p0[1]:.1f} L{p1[0]:.1f} {p1[1]:.1f}")
    for gy in range(400, 1250, 50):
        p0 = proj.project(50, gy, 0.0)
        p1 = proj.project(1200, gy, 0.0)
        if intersects_panel([p0, p1], margin=20):
            grid_segs.append(f"M{p0[0]:.1f} {p0[1]:.1f} L{p1[0]:.1f} {p1[1]:.1f}")
    if grid_segs:
        a(f'<path d="{" ".join(grid_segs)}" fill="none" stroke="{c["grid"]}" stroke-width="1" opacity="0.7"/>')

    def terrain_polys(polys):
        ds = []
        for ring in polys:
            pts = [proj.project(x, y, 0.0) for x, y in ring]
            if intersects_panel(pts, margin=25):
                ds.append("M" + " L".join(f"{px:.1f} {py:.1f}" for px, py in pts) + " Z")
        return " ".join(ds)

    def terrain_lines(lines):
        ds = []
        for line in lines:
            pts = [proj.project(x, y, 0.0) for x, y in line]
            if intersects_panel(pts, margin=25):
                ds.append("M" + " L".join(f"{px:.1f} {py:.1f}" for px, py in pts))
        return " ".join(ds)

    parks_d = terrain_polys(terrain.get("parks", []))
    if parks_d:
        a(f'<path d="{parks_d}" fill="{c["park"]}" opacity="0.75"/>')
    pitches_d = terrain_polys(terrain.get("pitches", []))
    if pitches_d:
        a(f'<path d="{pitches_d}" fill="{c["pitch"]}" opacity="0.75"/>')
    water_d = terrain_polys(terrain.get("water_polys", []))
    if water_d:
        a(f'<path d="{water_d}" fill="{c["water"]}" opacity="0.8"/>')
    roads_minor_d = terrain_lines(terrain.get("roads_minor", []))
    if roads_minor_d:
        a(f'<path d="{roads_minor_d}" fill="none" stroke="{c["road_minor"]}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>')
    roads_major_d = terrain_lines(terrain.get("roads_major", []))
    if roads_major_d:
        a(f'<path d="{roads_major_d}" fill="none" stroke="{c["road_major"]}" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>')

    # Bryły budynków 3D (malowane od najdalszych do najbliższych)
    wall_fill = {"light": c["wall_light"], "mid": c["wall_mid"], "dark": c["wall_dark"]}
    for m in masses:
        if m["shadow_d"]:
            a(f'<path d="{m["shadow_d"]}" fill="{c["shadow"]}" fill-opacity="{c["shadow_op"]}"/>')
    for m in masses:
        for _, shade, wd in m["walls"]:
            a(f'<path d="{wd}" fill="{wall_fill[shade]}" stroke="{c["roof_edge"]}" stroke-width="0.4" stroke-linejoin="round"/>')
        rf = c["roof_hi"] if m["highlighted"] else c["roof"]
        re = c["roof_hi_edge"] if m["highlighted"] else c["roof_edge"]
        rw = "1.2" if m["highlighted"] else "0.7"
        a(f'<path d="{m["roof_d"]}" fill="{rf}" stroke="{re}" stroke-width="{rw}" stroke-linejoin="round"/>')

    # -------------------------------------------------------------------------
    # SCENA 1 (0.00 -> 0.54): „Po drodze” po prawdziwym kampusie 3D
    # -------------------------------------------------------------------------
    a(f'<g opacity="1"><animate attributeName="opacity" values="1;1;0;0;1" keyTimes="{kt(0, 0.50, 0.54, 0.97, 1)}" dur="{DUR}s" repeatCount="indefinite"/>')
    a(f'<path d="{d_of(ghost_pts)}" fill="none" stroke="{c["ghost"]}" stroke-width="2.6" stroke-dasharray="6 6" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>')
    fade_s1 = f'<animate attributeName="opacity" values="0;1;1;0;0" keyTimes="{kt(0, 0.03, 0.50, 0.54, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
    a(f'<g opacity="0">{fade_s1}')
    a(
        f'<path d="{d_of(route_pts)}" fill="none" stroke="{c["route_halo"]}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" opacity="0.7" '
        f'stroke-dasharray="{L:.1f}" stroke-dashoffset="{L:.1f}">'
        f'<animate attributeName="stroke-dashoffset" values="{L:.1f};{L:.1f};0;0" keyTimes="{kt(0, T_START, T_END, 1)}" dur="{DUR}s" repeatCount="indefinite"/></path>'
    )
    a(
        f'<path d="{d_of(route_pts)}" fill="none" stroke="{c["route"]}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round" '
        f'stroke-dasharray="{L:.1f}" stroke-dashoffset="{L:.1f}">'
        f'<animate attributeName="stroke-dashoffset" values="{L:.1f};{L:.1f};0;0" keyTimes="{kt(0, T_START, T_END, 1)}" dur="{DUR}s" repeatCount="indefinite"/></path>'
    )
    a("</g>")

    sx, sy = route_pts[0]
    ex, ey = route_pts[-1]
    a(f'<circle cx="{sx:.1f}" cy="{sy:.1f}" r="6.5" fill="{c["panel"]}" stroke="{c["route"]}" stroke-width="3"/>')
    pill_box(a, sx + 14, sy + 20, "DS „Strzecha”", c["tag_bg"], c["tag_edge"], c["soft_ink"], anchor="start")
    pill_box(a, ex + 8, ey - 32, "Wydział AEiI", c["tag_bg"], c["tag_edge"], c["soft_ink"], anchor="end")
    pill_box(a, stop_pts[0][0], stop_pts[0][1] + 22, "Żabka", c["tag_bg"], c["tag_edge"], c["soft_ink"], anchor="middle")

    for i, ((x, y), t) in enumerate(zip(stop_pts, t_stops), start=1):
        a(
            f'<circle cx="{x:.1f}" cy="{y:.1f}" r="8.5" fill="none" stroke="{c["stop"]}" stroke-width="2">'
            f'<animate attributeName="r" values="8.5;16" dur="1.6s" begin="{i * 0.3:.1f}s" repeatCount="indefinite"/>'
            f'<animate attributeName="opacity" values="0.9;0" dur="1.6s" begin="{i * 0.3:.1f}s" repeatCount="indefinite"/></circle>'
        )
        a(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="9.5" fill="{c["stop_fill"]}" stroke="{c["stop"]}" stroke-width="2.4"/>')
        a(f'<text x="{x:.1f}" y="{y + 4:.1f}" text-anchor="middle" font-family="{SANS}" font-size="11.5" font-weight="800" fill="{c["stop"]}">{i}</text>')
        on = f'<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, t, t + 0.01, 0.50, 0.54, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        a(
            f'<g opacity="0">{on}<circle cx="{x:.1f}" cy="{y:.1f}" r="10.5" fill="{c["done"]}"/>'
            f'<path d="M{x - 4.2:.1f} {y + 0.5:.1f} L{x - 1:.1f} {y + 3.8:.1f} L{x + 4.8:.1f} {y - 3.8:.1f}" fill="none" stroke="{c["on_done"]}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>'
        )
        cy0 = y - 22
        a(
            f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, t, t + 0.01, t + 0.06, t + 0.10, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
            f'<animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -13;0 -13" keyTimes="{kt(0, t, t + 0.10, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
            f'<rect x="{x - 25:.1f}" y="{cy0 - 12:.1f}" width="50" height="19" rx="9.5" fill="{c["signal"]}"/>'
            f'<text x="{x:.1f}" y="{cy0 + 1.5:.1f}" text-anchor="middle" font-family="{SANS}" font-size="11.5" font-weight="800" fill="{c["on_signal"]}">+2 min</text></g>'
        )

    a(
        f'<circle r="7.5" fill="{c["walker_fill"]}" stroke="{c["route"]}" stroke-width="3.2" opacity="0">'
        f'<animate attributeName="opacity" values="0;1;1;0;0" keyTimes="{kt(0, 0.03, T_END + 0.01, T_END + 0.03, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<animateMotion path="{d_of(route_pts)}" keyPoints="0;0;1;1" keyTimes="{kt(0, T_START, T_END, 1)}" calcMode="linear" dur="{DUR}s" repeatCount="indefinite"/></circle>'
    )

    r2 = 13.5
    for dx_from, col in ((-22, c["along"]), (22, c["together"])):
        dx_to = 5.5 if dx_from > 0 else -5.5
        a(
            f'<circle cy="{ey:.1f}" r="{r2:.1f}" fill="none" stroke="{col}" stroke-width="3.2" cx="{ex + dx_from:.1f}" opacity="0">'
            f'<animate attributeName="cx" values="{ex + dx_from:.1f};{ex + dx_from:.1f};{ex + dx_to:.1f};{ex + dx_to:.1f}" keyTimes="{kt(0, T_END, T_END + 0.05, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
            f'<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, T_END - 0.01, T_END, 0.50, 0.54, 1)}" dur="{DUR}s" repeatCount="indefinite"/></circle>'
        )
    lens2 = f"M{ex:.1f} {ey - 12.2:.1f} A{r2:.1f} {r2:.1f} 0 0 1 {ex:.1f} {ey + 12.2:.1f} A{r2:.1f} {r2:.1f} 0 0 1 {ex:.1f} {ey - 12.2:.1f} Z"
    a(
        f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, T_END + 0.05, T_END + 0.07, 0.50, 0.54, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<path d="{lens2}" fill="{c["lens"]}"/><path d="M{ex - 3.6:.1f} {ey + 0.4:.1f} L{ex - 0.8:.1f} {ey + 3.2:.1f} L{ex + 3.8:.1f} {ey - 3.2:.1f}" fill="none" stroke="{c["check"]}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>'
    )
    # Faza 1: 0.00 -> 0.54 (marsz: 0.05 -> 0.36, finał: 0.36 -> 0.50, przejście: 0.50 -> 0.54)
    # W 0.43 -> 0.50 widoczne już „Styk! Oboje klikacie „tak”.” i pełna zieleń trasy.
    T_STYK_SHOW = T_END + 0.05
    a(
        f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, T_STYK_SHOW, T_STYK_SHOW + 0.02, 0.50, 0.54, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<rect x="{PX + PW - 234}" y="{PY + PH - 38}" width="218" height="26" rx="13" fill="{c["tag_bg"]}" stroke="{c["along"]}" stroke-width="1.2"/>'
        f'<text x="{PX + PW - 125}" y="{PY + PH - 20.5}" text-anchor="middle" font-family="{SANS}" font-size="12.5" font-weight="700" fill="{c["ink"]}">Styk! Oboje klikacie „tak”.</text></g>'
    )
    a("</g>")  # /Scena 1

    # -------------------------------------------------------------------------
    # SCENA 2 (0.54 -> 1.00): Łączenie osób o podobnych zainteresowaniach na 3D
    # -------------------------------------------------------------------------
    # Poprawka czytelności Sceny 2: przygaszenie mapy tła w Scenie 2 (0.54 -> 0.99), aby łuk i punkty były główne,
    # bez zasłaniania 3D brył.
    a(
        f'<rect x="{PX}" y="{PY}" width="{PW}" height="{PH}" fill="{c["panel"]}" opacity="0">'
        f'<animate attributeName="opacity" values="0;0;0.34;0.34;0;0" keyTimes="{kt(0, 0.54, 0.57, 0.96, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/></rect>'
    )
    a(f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, 0.54, 0.57, 0.96, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/>')
    # Delikatne przygaszenie tła mapy, żeby łuk zainteresowań i dwa budynki wyszły na pierwszy plan
    for cx_w, cy_w, col in ((ax_p, ay_p, c["along"]), (bx_p, by_p, c["together"])):
        a(
            f'<circle cx="{cx_w:.1f}" cy="{cy_w:.1f}" r="6" fill="none" stroke="{col}" stroke-width="2">'
            f'<animate attributeName="r" values="6;24" dur="2.0s" repeatCount="indefinite"/>'
            f'<animate attributeName="opacity" values="0.85;0" dur="2.0s" repeatCount="indefinite"/></circle>'
        )
        a(f'<circle cx="{cx_w:.1f}" cy="{cy_w:.1f}" r="6" fill="{col}" stroke="{c["panel"]}" stroke-width="2"/>')

    pill_box(a, ax_p, ay_p + 24, "Fotografia", c["tag_bg"], c["along"], c["ink"], pad_x=11, h=23, font_size=11.5)
    pill_box(a, bx_p - 6, by_p - 26, "Spacer w naturze", c["tag_bg"], c["together"], c["ink"], pad_x=11, h=23, font_size=11.5)

    # Wstęp (0.56 -> 0.72): jeszcze o sobie nie wiedzą...
    a(
        f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, 0.56, 0.58, 0.70, 0.74, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<path d="M{ax_p:.1f} {ay_p:.1f} L{bx_p:.1f} {by_p:.1f}" fill="none" stroke="{c["ghost"]}" stroke-width="2.2" stroke-dasharray="5 5" opacity="0.9"/>'
        f'<rect x="{(ax_p + bx_p) / 2 - 88:.1f}" y="{(ay_p + by_p) / 2 - 12:.1f}" width="176" height="24" rx="12" fill="{c["tag_bg"]}" stroke="{c["panel_edge"]}" stroke-width="1.2"/>'
        f'<text x="{(ax_p + bx_p) / 2:.1f}" y="{(ay_p + by_p) / 2 + 4:.1f}" text-anchor="middle" font-family="{SANS}" font-size="11.5" font-weight="600" fill="{c["muted"]}">Jeszcze o sobie nie wiedzą...</text></g>'
    )

    # Połączenie łukiem ponad dachami 3D (0.68 -> 0.96)
    a(
        f'<path d="{arc_d}" fill="none" stroke="url(#fusion)" stroke-width="4.2" stroke-linecap="round" '
        f'stroke-dasharray="{arc_len:.0f}" stroke-dashoffset="{arc_len:.0f}">'
        f'<animate attributeName="stroke-dashoffset" values="{arc_len:.0f};{arc_len:.0f};0;0" keyTimes="{kt(0, 0.68, 0.79, 1)}" dur="{DUR}s" repeatCount="indefinite"/></path>'
    )
    a(
        f'<circle r="5.5" fill="{c["along"]}" stroke="{c["walker_fill"]}" stroke-width="2" opacity="0">'
        f'<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, 0.67, 0.69, 0.79, 0.81, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<animateMotion path="{arc_d}" keyPoints="0;0;0.5;0.5" keyTimes="{kt(0, 0.68, 0.79, 1)}" calcMode="linear" dur="{DUR}s" repeatCount="indefinite"/></circle>'
    )
    a(
        f'<circle r="5.5" fill="{c["together"]}" stroke="{c["walker_fill"]}" stroke-width="2" opacity="0">'
        f'<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, 0.67, 0.69, 0.79, 0.81, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<animateMotion path="{arc_rev}" keyPoints="0;0;0.5;0.5" keyTimes="{kt(0, 0.68, 0.79, 1)}" calcMode="linear" dur="{DUR}s" repeatCount="indefinite"/></circle>'
    )

    # Znak STYK na środku łuku + podpis
    a(f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, 0.78, 0.81, 0.96, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/>')
    a(f'<circle cx="{mid_arc_x:.1f}" cy="{mid_arc_y:.1f}" r="20" fill="{c["panel"]}" stroke="{c["panel_edge"]}" stroke-width="1.5"/>')
    a(f'<circle cx="{mid_arc_x - 5.5:.1f}" cy="{mid_arc_y:.1f}" r="12" fill="none" stroke="{c["along"]}" stroke-width="2.6"/>')
    a(f'<circle cx="{mid_arc_x + 5.5:.1f}" cy="{mid_arc_y:.1f}" r="12" fill="none" stroke="{c["together"]}" stroke-width="2.6"/>')
    lens_m = f"M{mid_arc_x:.1f} {mid_arc_y - 10.6:.1f} A12 12 0 0 1 {mid_arc_x:.1f} {mid_arc_y + 10.6:.1f} A12 12 0 0 1 {mid_arc_x:.1f} {mid_arc_y - 10.6:.1f} Z"
    a(f'<path d="{lens_m}" fill="{c["lens"]}"/>')
    a(f'<path d="M{mid_arc_x - 3:.1f} {mid_arc_y + 0.5:.1f} L{mid_arc_x - 0.8:.1f} {mid_arc_y + 2.8:.1f} L{mid_arc_x + 3.4:.1f} {mid_arc_y - 2.6:.1f}" fill="none" stroke="{c["check"]}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>')
    a(f'<rect x="{PX + 18}" y="{PY + PH - 38}" width="{PW - 36}" height="26" rx="13" fill="{c["tag_bg"]}" stroke="{c["together"]}" stroke-width="1.2"/>')
    a(f'<text x="{PX + PW / 2:.1f}" y="{PY + PH - 20.5}" text-anchor="middle" font-family="{SANS}" font-size="12.5" font-weight="700" fill="{c["ink"]}">STYK łączy pasje: Fotografia w naturze · oboje klikają „tak”.</text>')
    a("</g>")
    a("</g>")  # /Scena 2

    # Pasek nagłówka mapy nad bryłami (przełączany między Sceną 1 i Sceną 2)
    a(f'<rect x="{PX}" y="{PY}" width="{PW}" height="46" fill="{c["panel"]}" fill-opacity="0.88"/>')
    a(
        f'<g opacity="1"><animate attributeName="opacity" values="1;1;0;0;1" keyTimes="{kt(0, 0.50, 0.54, 0.97, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<text x="{PX + 18}" y="{PY + 28}" font-family="{SANS}" font-size="11.5" font-weight="700" letter-spacing="1.1" fill="{c["muted"]}">PO DRODZE · NORMALNIE 8 MIN'
        f'<animate attributeName="opacity" values="1;0;1" keyTimes="{kt(0, T_END + 0.04, 0.99)}" dur="{DUR}s" repeatCount="indefinite" calcMode="discrete"/></text>'
        f'<text x="{PX + 18}" y="{PY + 28}" font-family="{SANS}" font-size="11.5" font-weight="700" letter-spacing="1.1" fill="{c["along"]}" opacity="0">Z PRZYSTANKAMI 14 MIN · 3 PROŚBY'
        f'<animate attributeName="opacity" values="0;1;0" keyTimes="{kt(0, T_END + 0.04, 0.99)}" dur="{DUR}s" repeatCount="indefinite" calcMode="discrete"/></text>'
        f'<rect x="{PX + PW - 208}" y="{PY + 10}" width="190" height="27" rx="13.5" fill="{c["signal"]}"/>'
    )
    counter_times = [0.0] + t_stops + [1.0]
    for i, lab in enumerate(["+0 min", "+2 min", "+4 min", "+6 min"]):
        on0, on1 = counter_times[i], counter_times[i + 1]
        vals, keys = [], []
        if on0 > 0:
            vals += ["0", "1"]
            keys += [0.0, on0]
        else:
            vals += ["1"]
            keys += [0.0]
        if on1 < 1:
            vals += ["0"]
            keys += [on1]
        a(
            f'<text x="{PX + PW - 113}" y="{PY + 28}" text-anchor="middle" font-family="{SANS}" font-size="13.5" font-weight="800" fill="{c["on_signal"]}" opacity="{1 if i == 0 else 0}">{lab} z 8 min zapasu'
            f'<animate attributeName="opacity" values="{";".join(vals)}" keyTimes="{kt(*keys)}" dur="{DUR}s" repeatCount="indefinite" calcMode="discrete"/></text>'
        )
    a("</g>")

    a(
        f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, 0.54, 0.57, 0.96, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<text x="{PX + 18}" y="{PY + 28}" font-family="{SANS}" font-size="11.5" font-weight="700" letter-spacing="1.1" fill="{c["together"]}">WSPÓLNE ZAINTERESOWANIA · KAMPUS 3D</text>'
        f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="{kt(0, 0.78, 0.81, 0.96, 0.99, 1)}" dur="{DUR}s" repeatCount="indefinite"/>'
        f'<rect x="{PX + PW - 166}" y="{PY + 10}" width="148" height="27" rx="13.5" fill="{c["tag_blue_bg"]}"/>'
        f'<text x="{PX + PW - 92}" y="{PY + 28}" text-anchor="middle" font-family="{SANS}" font-size="12.5" font-weight="800" fill="#ffffff">STYK PASJI · 2 OSOBY</text></g></g>'
    )

    a("</g>")  # /panelclip
    a(f'<rect x="0.5" y="0.5" width="{W - 1}" height="{H - 1}" rx="20" fill="none" stroke="{c["frame_edge"]}"/>')
    a("</g>")
    a("</svg>")
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    dest = Path(sys.argv[1])
    campus_data = load_campus()
    for theme in THEMES:
        out_path = dest / f"styk-header-{theme}.svg"
        out_path.write_text(build(theme, campus_data), encoding="utf-8", newline="\n")
        print(out_path)
