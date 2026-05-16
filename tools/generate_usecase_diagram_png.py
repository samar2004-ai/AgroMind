from __future__ import annotations

from pathlib import Path
from typing import Iterable

from PIL import Image, ImageDraw, ImageFont


def _load_font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    win_fonts = Path("C:/Windows/Fonts")
    preferred = "arialbd.ttf" if bold else "arial.ttf"
    fallback = "segoeui.ttf"
    try:
        return ImageFont.truetype(str(win_fonts / preferred), size=size)
    except Exception:
        try:
            return ImageFont.truetype(str(win_fonts / fallback), size=size)
        except Exception:
            return ImageFont.load_default()


def _wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont, max_width: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        bbox = draw.textbbox((0, 0), candidate, font=font)
        width = bbox[2] - bbox[0]
        if width <= max_width or not current:
            current = candidate
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def _draw_centered_text(
    draw: ImageDraw.ImageDraw,
    box: tuple[int, int, int, int],
    text: str,
    font: ImageFont.ImageFont,
    color: str,
) -> None:
    x1, y1, x2, y2 = box
    max_w = max(40, (x2 - x1) - 30)
    lines = _wrap_text(draw, text, font, max_w)
    line_h = draw.textbbox((0, 0), "Ag", font=font)[3] + 4
    total_h = line_h * len(lines)
    y = y1 + ((y2 - y1) - total_h) // 2
    for line in lines:
        w = draw.textbbox((0, 0), line, font=font)[2]
        x = x1 + ((x2 - x1) - w) // 2
        draw.text((x, y), line, font=font, fill=color)
        y += line_h


def _draw_actor(
    draw: ImageDraw.ImageDraw,
    center_x: int,
    top_y: int,
    label: str,
    line_color: str,
    text_font: ImageFont.ImageFont,
    text_color: str,
) -> tuple[int, int]:
    head_r = 22
    head_cx, head_cy = center_x, top_y + head_r
    draw.ellipse(
        (head_cx - head_r, head_cy - head_r, head_cx + head_r, head_cy + head_r),
        outline=line_color,
        width=3,
    )
    body_top = head_cy + head_r
    body_bottom = body_top + 70
    draw.line((center_x, body_top, center_x, body_bottom), fill=line_color, width=3)
    draw.line((center_x - 35, body_top + 20, center_x + 35, body_top + 20), fill=line_color, width=3)
    draw.line((center_x, body_bottom, center_x - 28, body_bottom + 55), fill=line_color, width=3)
    draw.line((center_x, body_bottom, center_x + 28, body_bottom + 55), fill=line_color, width=3)

    tw = draw.textbbox((0, 0), label, font=text_font)[2]
    draw.text((center_x - tw // 2, body_bottom + 72), label, font=text_font, fill=text_color)
    return center_x, body_top + 20


def _draw_link(
    draw: ImageDraw.ImageDraw,
    p1: tuple[int, int],
    p2: tuple[int, int],
    color: str,
    dashed: bool = False,
) -> None:
    if not dashed:
        draw.line((p1[0], p1[1], p2[0], p2[1]), fill=color, width=2)
        return

    x1, y1 = p1
    x2, y2 = p2
    steps = 24
    for i in range(0, steps, 2):
        sx = x1 + (x2 - x1) * (i / steps)
        sy = y1 + (y2 - y1) * (i / steps)
        ex = x1 + (x2 - x1) * ((i + 1) / steps)
        ey = y1 + (y2 - y1) * ((i + 1) / steps)
        draw.line((sx, sy, ex, ey), fill=color, width=2)


def _middle_right(box: tuple[int, int, int, int]) -> tuple[int, int]:
    x1, y1, x2, y2 = box
    return x2, (y1 + y2) // 2


def _middle_left(box: tuple[int, int, int, int]) -> tuple[int, int]:
    x1, y1, x2, y2 = box
    return x1, (y1 + y2) // 2


def _top_center(box: tuple[int, int, int, int]) -> tuple[int, int]:
    x1, y1, x2, _ = box
    return (x1 + x2) // 2, y1


def _bottom_center(box: tuple[int, int, int, int]) -> tuple[int, int]:
    x1, _, x2, y2 = box
    return (x1 + x2) // 2, y2


def _ellipse_box(x: int, y: int, w: int = 360, h: int = 82) -> tuple[int, int, int, int]:
    return (x, y, x + w, y + h)


def main() -> None:
    out_dir = Path("docs")
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "usecase-global.png"

    width, height = 2600, 1700
    bg = "#07110C"
    card = "#0D1C15"
    card_2 = "#12271E"
    line = "#D1FAE5"
    accent = "#FCD34D"
    text = "#F8FAFC"
    muted = "#A7F3D0"
    include_color = "#93C5FD"

    img = Image.new("RGB", (width, height), bg)
    draw = ImageDraw.Draw(img)

    title_font = _load_font(48, bold=True)
    section_font = _load_font(28, bold=True)
    uc_font = _load_font(24, bold=True)
    actor_font = _load_font(24, bold=True)
    edge_font = _load_font(18, bold=False)

    # Title
    title = "AgroMind - Diagramme Use Case Global"
    tw = draw.textbbox((0, 0), title, font=title_font)[2]
    draw.text(((width - tw) // 2, 18), title, font=title_font, fill=accent)

    # System boundary
    boundary = (300, 100, 2280, 1600)
    draw.rounded_rectangle(boundary, radius=24, outline="#34D399", width=4, fill=card)
    sys_label = "Systeme AgroMind"
    slw = draw.textbbox((0, 0), sys_label, font=section_font)[2]
    draw.text((boundary[0] + 22, boundary[1] + 16), sys_label, font=section_font, fill=muted)
    draw.line((boundary[0] + 18, boundary[1] + 62, boundary[2] - 18, boundary[1] + 62), fill="#1F5F4D", width=2)

    # Actors
    farmer_anchor = _draw_actor(draw, 120, 220, "Agriculteur", accent, actor_font, text)
    admin_anchor = _draw_actor(draw, 120, 650, "Administrateur", accent, actor_font, text)
    node_anchor = _draw_actor(draw, 2440, 300, "Noeud IoT (ESP32)", accent, actor_font, text)
    broker_anchor = _draw_actor(draw, 2440, 640, "Broker MQTT", accent, actor_font, text)
    meteo_anchor = _draw_actor(draw, 2440, 980, "Service Meteo", accent, actor_font, text)

    # Use cases
    uc: dict[str, tuple[int, int, int, int]] = {
        "AUTH": _ellipse_box(380, 170),
        "DASH": _ellipse_box(380, 270),
        "HEALTH_VIEW": _ellipse_box(380, 370),
        "HISTORY": _ellipse_box(380, 470),
        "ALERTS_RECO": _ellipse_box(380, 570),
        "SCAN": _ellipse_box(380, 670),
        "SAVE_SCAN": _ellipse_box(380, 770),
        "REPORT": _ellipse_box(380, 870),
        "REQUEST": _ellipse_box(380, 970, 450, 82),
        "SETTINGS": _ellipse_box(380, 1080),

        "ADMIN_USERS": _ellipse_box(980, 220),
        "ADMIN_REQUESTS": _ellipse_box(980, 320),
        "ADMIN_SUPERVISE": _ellipse_box(980, 420),
        "ADMIN_DASHBOARD": _ellipse_box(980, 520, 420, 82),

        "PUBLISH": _ellipse_box(1580, 250, 430, 82),
        "INGEST": _ellipse_box(1580, 360, 430, 82),
        "ANALYZE": _ellipse_box(1580, 470, 430, 82),
        "SCORE": _ellipse_box(1580, 580, 430, 82),
        "GENERATE_ALERTS": _ellipse_box(1580, 690, 430, 82),
        "WEATHER": _ellipse_box(1580, 800, 430, 82),
    }

    labels = {
        "AUTH": "S inscrire / Se connecter",
        "DASH": "Consulter dashboard temps reel",
        "HEALTH_VIEW": "Consulter etat global ferme + zones",
        "HISTORY": "Consulter historique capteurs",
        "ALERTS_RECO": "Consulter alertes et recommandations",
        "SCAN": "Scanner feuille (analyse IA)",
        "SAVE_SCAN": "Enregistrer scan",
        "REPORT": "Generer et exporter rapport",
        "REQUEST": "Soumettre demande maintenance/modification",
        "SETTINGS": "Gerer profil et notifications",
        "ADMIN_USERS": "Valider inscriptions et comptes",
        "ADMIN_REQUESTS": "Traiter demandes agriculteurs",
        "ADMIN_SUPERVISE": "Superviser fermes/zones/noeuds",
        "ADMIN_DASHBOARD": "Consulter vue admin globale",
        "PUBLISH": "Publier mesures capteurs",
        "INGEST": "Ingestion MQTT et stockage mesures",
        "ANALYZE": "Analyser donnees (regles + IA)",
        "SCORE": "Calculer score etat zone/ferme",
        "GENERATE_ALERTS": "Generer alertes/recommandations",
        "WEATHER": "Recuperer contexte meteo",
    }

    for key, box in uc.items():
        draw.ellipse(box, outline="#4ADE80", width=3, fill=card_2)
        _draw_centered_text(draw, box, labels[key], uc_font, text)

    # Primary links - actors
    for k in ("AUTH", "DASH", "HEALTH_VIEW", "HISTORY", "ALERTS_RECO", "SCAN", "SAVE_SCAN", "REPORT", "REQUEST", "SETTINGS"):
        _draw_link(draw, farmer_anchor, _middle_left(uc[k]), accent)
    for k in ("ADMIN_USERS", "ADMIN_REQUESTS", "ADMIN_SUPERVISE", "ADMIN_DASHBOARD"):
        _draw_link(draw, admin_anchor, _middle_left(uc[k]), accent)

    _draw_link(draw, node_anchor, _middle_right(uc["PUBLISH"]), accent)
    _draw_link(draw, broker_anchor, _middle_right(uc["INGEST"]), accent)
    _draw_link(draw, meteo_anchor, _middle_right(uc["WEATHER"]), accent)

    # Primary flows
    _draw_link(draw, _middle_right(uc["PUBLISH"]), _middle_left(uc["INGEST"]), line)
    _draw_link(draw, _middle_right(uc["INGEST"]), _middle_left(uc["ANALYZE"]), line)
    _draw_link(draw, _middle_right(uc["ANALYZE"]), _middle_left(uc["SCORE"]), line)
    _draw_link(draw, _bottom_center(uc["ANALYZE"]), _top_center(uc["GENERATE_ALERTS"]), line)
    _draw_link(draw, _bottom_center(uc["WEATHER"]), (1795, uc["ANALYZE"][3]), line)

    # Include / extend (dashed)
    include_edges: list[tuple[str, str, str]] = [
        ("DASH", "SCORE", "<<include>>"),
        ("HEALTH_VIEW", "SCORE", "<<include>>"),
        ("ALERTS_RECO", "GENERATE_ALERTS", "<<include>>"),
        ("SCAN", "ANALYZE", "<<include>>"),
        ("REPORT", "HISTORY", "<<include>>"),
        ("REPORT", "SCORE", "<<include>>"),
        ("ADMIN_DASHBOARD", "SCORE", "<<include>>"),
        ("ADMIN_DASHBOARD", "GENERATE_ALERTS", "<<include>>"),
        ("SAVE_SCAN", "SCAN", "<<extend>>"),
    ]
    for src, dst, tag in include_edges:
        p1 = _middle_right(uc[src]) if uc[src][0] < uc[dst][0] else _middle_left(uc[src])
        p2 = _middle_left(uc[dst]) if uc[src][0] < uc[dst][0] else _middle_right(uc[dst])
        _draw_link(draw, p1, p2, include_color, dashed=True)
        mx, my = (p1[0] + p2[0]) // 2, (p1[1] + p2[1]) // 2
        draw.text((mx + 6, my - 14), tag, font=edge_font, fill=include_color)

    img.save(out_path, format="PNG")
    print(f"PNG generated: {out_path.resolve()}")


if __name__ == "__main__":
    main()
