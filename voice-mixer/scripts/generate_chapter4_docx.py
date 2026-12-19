from pathlib import Path
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.section import WD_SECTION
from docx.shared import Cm, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "Chapitre_4_Sprint_2_Option_Locale_Voice_Mixer_Final.docx"
IMG_DIR = ROOT / "dist" / "report_assets"
IMG_DIR.mkdir(parents=True, exist_ok=True)


BLUE = RGBColor(31, 78, 121)
TEAL = RGBColor(0, 128, 128)
GRAY = RGBColor(90, 90, 90)
LIGHT_BLUE = "D9EAF7"
LIGHT_TEAL = "DDEFEF"
LIGHT_GRAY = "F3F6F8"
HEADER_BG = "1F4E79"
WHITE = "FFFFFF"


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell_text(cell, text, bold=False, color=None, size=9):
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = p.add_run(text)
    run.bold = bold
    run.font.size = Pt(size)
    if color:
        run.font.color.rgb = color
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER


def set_table_borders(table, color="B7C9D6", sz="6"):
    tbl = table._tbl
    tbl_pr = tbl.tblPr
    borders = tbl_pr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = "w:" + edge
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), sz)
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)


def style_table(table, header=True):
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    set_table_borders(table)
    if header:
        for cell in table.rows[0].cells:
            set_cell_shading(cell, HEADER_BG)
            for p in cell.paragraphs:
                for r in p.runs:
                    r.font.color.rgb = RGBColor(255, 255, 255)
                    r.bold = True
                    r.font.size = Pt(9)
    for row in table.rows:
        for cell in row.cells:
            cell.margin_top = Cm(0.08)
            cell.margin_bottom = Cm(0.08)
            cell.margin_left = Cm(0.12)
            cell.margin_right = Cm(0.12)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER


def add_caption(doc, text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(text)
    r.italic = True
    r.font.size = Pt(9)
    r.font.color.rgb = GRAY


def add_note(doc, text):
    table = doc.add_table(rows=1, cols=1)
    style_table(table, header=False)
    cell = table.cell(0, 0)
    set_cell_shading(cell, LIGHT_TEAL)
    set_cell_text(cell, text, size=9)
    doc.add_paragraph()


def add_heading(doc, text, level):
    p = doc.add_heading(text, level=level)
    for r in p.runs:
        r.font.name = "Calibri"
        r.font.color.rgb = BLUE if level <= 2 else TEAL
    return p


def add_body(doc, text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.08
    r = p.add_run(text)
    r.font.name = "Calibri"
    r.font.size = Pt(10.5)
    return p


def draw_box(draw, xy, text, fill, outline="#2B6777", font=None, radius=14):
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=2)
    x1, y1, x2, y2 = xy
    lines = wrap_text(text, font, x2 - x1 - 22)
    total_h = len(lines) * 20
    y = y1 + ((y2 - y1) - total_h) / 2
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=font)
        draw.text((x1 + (x2 - x1 - (bbox[2] - bbox[0])) / 2, y), line, fill="#143642", font=font)
        y += 20


def wrap_text(text, font, max_width):
    words = text.split()
    lines, current = [], ""
    for word in words:
        candidate = (current + " " + word).strip()
        width = ImageDraw.Draw(Image.new("RGB", (1, 1))).textbbox((0, 0), candidate, font=font)[2]
        if width <= max_width or not current:
            current = candidate
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def draw_arrow(draw, start, end, fill="#315E72", width=3):
    draw.line([start, end], fill=fill, width=width)
    import math
    angle = math.atan2(end[1] - start[1], end[0] - start[0])
    size = 10
    p1 = (end[0] - size * math.cos(angle - 0.45), end[1] - size * math.sin(angle - 0.45))
    p2 = (end[0] - size * math.cos(angle + 0.45), end[1] - size * math.sin(angle + 0.45))
    draw.polygon([end, p1, p2], fill=fill)


def make_use_case(path):
    img = Image.new("RGB", (1400, 860), "#FFFFFF")
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype("arial.ttf", 24)
    small = ImageFont.truetype("arial.ttf", 19)
    title = ImageFont.truetype("arial.ttf", 30)
    draw.text((420, 28), "Diagramme des cas d'utilisation - Sprint 2", fill="#1F4E79", font=title)
    draw.ellipse((75, 190, 145, 260), outline="#1F4E79", width=4)
    draw.line((110, 260, 110, 395), fill="#1F4E79", width=4)
    draw.line((110, 300, 55, 355), fill="#1F4E79", width=4)
    draw.line((110, 300, 165, 355), fill="#1F4E79", width=4)
    draw.line((110, 395, 65, 485), fill="#1F4E79", width=4)
    draw.line((110, 395, 155, 485), fill="#1F4E79", width=4)
    draw.text((43, 510), "Téléopérateur", fill="#1F4E79", font=font)
    draw.rounded_rectangle((260, 110, 1305, 780), radius=22, outline="#1F4E79", width=3)
    draw.text((300, 130), "Voice Mixer Professional - Option locale", fill="#1F4E79", font=font)
    cases = [
        (365, 220, 620, 305, "Démarrer le microphone"),
        (700, 220, 960, 305, "Visualiser le niveau audio"),
        (1015, 220, 1265, 305, "Régler le traitement DSP"),
        (365, 405, 620, 490, "Lire une musique de fond"),
        (700, 405, 960, 490, "Activer l'auto-ducking"),
        (1015, 405, 1265, 490, "Enregistrer la voix"),
        (560, 600, 830, 685, "Transcrire localement la voix"),
        (900, 600, 1170, 685, "Envoyer le résultat en ligne"),
    ]
    for x1, y1, x2, y2, txt in cases:
        draw.ellipse((x1, y1, x2, y2), fill="#EAF6F6", outline="#2B6777", width=3)
        lines = wrap_text(txt, small, x2 - x1 - 26)
        y = y1 + (y2 - y1 - len(lines) * 22) / 2
        for line in lines:
            bbox = draw.textbbox((0, 0), line, font=small)
            draw.text((x1 + (x2 - x1 - bbox[2]) / 2, y), line, fill="#143642", font=small)
            y += 22
        draw.line((185, 335, x1, (y1 + y2) // 2), fill="#7A8C99", width=2)
    draw.text((1045, 710), "<<extend>> mode connecté", fill="#607D8B", font=small)
    img.save(path)


def make_sequence(path):
    img = Image.new("RGB", (1500, 920), "#FFFFFF")
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype("arial.ttf", 22)
    small = ImageFont.truetype("arial.ttf", 17)
    title = ImageFont.truetype("arial.ttf", 29)
    draw.text((415, 26), "Diagramme de séquence - utilisation locale du mixer", fill="#1F4E79", font=title)
    actors = [
        ("Téléopérateur", 150),
        ("Interface Mixer", 430),
        ("Web Audio API", 720),
        ("Module Tauri/Rust", 1010),
        ("Whisper local", 1280),
    ]
    for name, x in actors:
        draw_box(draw, (x - 95, 90, x + 95, 145), name, "#D9EAF7", font=small)
        draw.line((x, 145, x, 825), fill="#A7B6C2", width=2)
    messages = [
        (150, 430, 215, "Choisir le micro / Démarrer"),
        (430, 720, 285, "getUserMedia()"),
        (720, 430, 355, "Flux audio + analyseur"),
        (430, 430, 425, "Afficher VU meter"),
        (150, 430, 495, "Ajuster gate, EQ, compresseur"),
        (430, 720, 565, "Appliquer réglages DSP"),
        (150, 430, 635, "Lancer enregistrement"),
        (430, 720, 705, "MediaRecorder collecte les chunks"),
        (430, 1010, 775, "Démarrer STT local"),
        (1010, 1280, 845, "WAV temporaire + whisper-cli"),
    ]
    for sx, ex, y, msg in messages:
        draw_arrow(draw, (sx, y), (ex, y))
        draw.text((min(sx, ex) + 12, y - 25), msg, fill="#263238", font=small)
    img.save(path)


def make_class(path):
    img = Image.new("RGB", (1500, 950), "#FFFFFF")
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype("arial.ttf", 20)
    small = ImageFont.truetype("arial.ttf", 15)
    title = ImageFont.truetype("arial.ttf", 29)
    draw.text((430, 25), "Diagramme de classes - Sprint 2 option locale", fill="#1F4E79", font=title)
    classes = {
        "MixerPage": (70, 120, 430, 380, ["micActive", "selectedMic", "recording", "localTranscript"], ["startMic()", "startRecording()", "sendForAnalysis()"]),
        "DSPSettings": (530, 120, 890, 380, ["noiseGate", "eq", "compressor", "deEsser"], ["updateThreshold()", "updateEQ()"]),
        "BGMPlayer": (990, 120, 1350, 380, ["bgmFile", "bgmVolume", "autoDuck"], ["play()", "pause()", "stop()"]),
        "LocalSttConfig": (70, 520, 430, 780, ["whisperPath", "modelPath", "language", "chunkSeconds"], ["persist()", "chooseModel()"]),
        "LocalSttService": (530, 520, 890, 780, ["STT_RUNNING", "STT_STREAMS"], ["start_local_stt()", "stop_local_stt()", "process_chunks()"]),
        "AudioCapture": (990, 520, 1350, 780, ["stream", "samples", "sampleRate"], ["build_stt_stream()", "write_wav()"]),
    }
    for name, (x1, y1, x2, y2, attrs, methods) in classes.items():
        draw.rounded_rectangle((x1, y1, x2, y2), radius=12, outline="#1F4E79", width=3, fill="#F8FBFD")
        draw.rectangle((x1, y1, x2, y1 + 45), fill="#D9EAF7", outline="#1F4E79")
        bbox = draw.textbbox((0, 0), name, font=font)
        draw.text((x1 + (x2 - x1 - bbox[2]) / 2, y1 + 12), name, fill="#1F4E79", font=font)
        draw.line((x1, y1 + 140, x2, y1 + 140), fill="#B7C9D6", width=2)
        y = y1 + 56
        for a in attrs:
            draw.text((x1 + 18, y), f"- {a}", fill="#263238", font=small)
            y += 24
        y = y1 + 154
        for m in methods:
            draw.text((x1 + 18, y), f"+ {m}", fill="#263238", font=small)
            y += 24
    draw_arrow(draw, (430, 250), (530, 250))
    draw_arrow(draw, (890, 250), (990, 250))
    draw_arrow(draw, (250, 380), (250, 520))
    draw_arrow(draw, (430, 650), (530, 650))
    draw_arrow(draw, (890, 650), (990, 650))
    img.save(path)


def add_use_case_table(doc, number, title, actor, resume, pre, scenario, alt, post):
    add_heading(doc, f"4.3.2.{number - 1} Description textuelle du cas d'utilisation « {title} »", 3)
    table = doc.add_table(rows=7, cols=2)
    style_table(table, header=False)
    rows = [
        ("Nom du cas d'utilisation", title),
        ("Acteur", actor),
        ("Résumé", resume),
        ("Pré-condition", pre),
        ("Scénario nominal", scenario),
        ("Enchaînements alternatifs", alt),
        ("Post-conditions", post),
    ]
    for i, (k, v) in enumerate(rows):
        set_cell_shading(table.cell(i, 0), LIGHT_BLUE)
        set_cell_text(table.cell(i, 0), k, bold=True, color=BLUE)
        set_cell_text(table.cell(i, 1), v)
    add_caption(doc, f"Tab. 4.{number} : Description textuelle du cas d'utilisation « {title} »")


def build_doc():
    use_case = IMG_DIR / "use_case_sprint2.png"
    seq = IMG_DIR / "sequence_sprint2.png"
    cls = IMG_DIR / "class_sprint2.png"
    make_use_case(use_case)
    make_sequence(seq)
    make_class(cls)

    doc = Document()
    sec = doc.sections[0]
    sec.top_margin = Cm(1.8)
    sec.bottom_margin = Cm(1.8)
    sec.left_margin = Cm(2.1)
    sec.right_margin = Cm(2.1)

    styles = doc.styles
    styles["Normal"].font.name = "Calibri"
    styles["Normal"].font.size = Pt(10.5)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("Chapitre 4\nSprint 2 - Développement de l'application web\nOption locale de Voice Mixer")
    r.bold = True
    r.font.size = Pt(22)
    r.font.color.rgb = BLUE
    p.paragraph_format.space_after = Pt(18)

    add_note(doc, "Ce chapitre présente uniquement la partie locale de l'application Voice Mixer Professional. Le contenu est rédigé sous une forme originale, adaptée au fonctionnement réel de l'application : traitement audio local, réglages DSP, lecture BGM, enregistrement vocal et transcription locale.")

    add_heading(doc, "4.1 Introduction", 1)
    add_body(doc, "Le deuxième sprint est consacré au développement de l'option locale de l'application Voice Mixer Professional. Cette partie constitue le coeur opérationnel utilisé par le téléopérateur sur son poste de travail, même lorsqu'il ne dispose pas d'un accès complet aux services en ligne. L'objectif principal est de fournir une interface stable permettant de capter la voix, contrôler le niveau audio, ajuster les traitements sonores et enregistrer des séquences vocales localement.")
    add_body(doc, "Cette option locale répond à un besoin pratique : donner à l'utilisateur un outil immédiat pour améliorer la qualité de sa voix et préparer ses appels sans dépendre systématiquement du serveur. Elle s'appuie sur React pour l'interface, sur l'API Web Audio pour la visualisation et l'enregistrement côté interface, et sur Tauri/Rust pour les traitements natifs liés au système, notamment la capture audio et l'intégration de la transcription locale Whisper.")

    add_heading(doc, "4.2 Backlog du sprint 2", 1)
    add_body(doc, "Le backlog du sprint 2 regroupe les fonctionnalités nécessaires au fonctionnement local du module Mixer. Les user stories ci-dessous ont été priorisées selon leur importance pour l'expérience du téléopérateur.")
    backlog = [
        ("1", "Mode local", "En tant que téléopérateur, je veux accéder au mixer sans compte afin d'utiliser les fonctions audio essentielles en mode local.", "Haute"),
        ("2", "Microphone", "En tant que téléopérateur, je veux sélectionner et démarrer mon microphone afin de contrôler ma source audio.", "Haute"),
        ("3", "VU meter", "En tant que téléopérateur, je veux visualiser le niveau sonore en temps réel afin d'ajuster ma voix avant et pendant l'appel.", "Haute"),
        ("4", "Traitement DSP", "En tant que téléopérateur, je veux régler le noise gate, l'égaliseur, le compresseur et le de-esser afin d'améliorer la clarté de ma voix.", "Haute"),
        ("5", "Musique de fond", "En tant que téléopérateur, je veux charger et contrôler une musique de fond afin de créer une ambiance sonore maîtrisée.", "Moyenne"),
        ("6", "Auto-ducking", "En tant que téléopérateur, je veux diminuer automatiquement le volume de la musique pendant l'enregistrement afin de garder la voix intelligible.", "Moyenne"),
        ("7", "Enregistrement local", "En tant que téléopérateur, je veux enregistrer ma voix localement afin de vérifier la qualité de ma prise audio.", "Haute"),
        ("8", "Transcription locale", "En tant que téléopérateur connecté, je veux lancer une transcription locale afin de transformer la conversation en texte sans dépendre d'une API externe de transcription.", "Moyenne"),
    ]
    table = doc.add_table(rows=1, cols=4)
    headers = ["ID", "Thème", "User story", "Priorité"]
    for i, h in enumerate(headers):
        set_cell_text(table.cell(0, i), h, bold=True)
    for row in backlog:
        cells = table.add_row().cells
        for i, val in enumerate(row):
            set_cell_text(cells[i], val, size=8.7)
    style_table(table)
    table.columns[0].width = Cm(1.0)
    table.columns[1].width = Cm(3.1)
    table.columns[2].width = Cm(10.5)
    table.columns[3].width = Cm(2.2)
    add_caption(doc, "Tab. 4.1 : Backlog du sprint 2 - option locale")

    add_heading(doc, "4.3 Analyse", 1)
    add_body(doc, "L'analyse du sprint consiste à traduire les besoins fonctionnels en cas d'utilisation concrets. L'acteur principal est le téléopérateur, qui interagit avec l'interface Mixer pour contrôler son environnement audio. Certaines fonctionnalités sont strictement locales, tandis que la transcription peut envoyer des fragments textuels au tableau de bord administrateur lorsque l'utilisateur est connecté.")

    add_heading(doc, "4.3.1 Diagramme des cas d'utilisation sprint 2", 2)
    doc.add_picture(str(use_case), width=Cm(16.2))
    doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_caption(doc, "Fig. 4.1 : Diagramme des cas d'utilisation du sprint 2")

    add_heading(doc, "4.3.2 Description textuelle des cas d'utilisation", 2)
    add_use_case_table(
        doc, 2, "Démarrer le microphone", "Téléopérateur",
        "L'utilisateur active la capture audio à partir du microphone choisi.",
        "L'application est ouverte et le navigateur/Tauri dispose de l'autorisation d'accès au microphone.",
        "1. Le système affiche la liste des périphériques audio disponibles.\n2. L'utilisateur choisit le microphone souhaité.\n3. L'utilisateur clique sur le bouton de démarrage.\n4. Le système demande l'accès au microphone si nécessaire.\n5. Le flux audio est initialisé et le statut du micro devient actif.",
        "Si l'accès au microphone est refusé, le système affiche un message d'erreur. Si aucun périphérique n'est disponible, le démarrage est impossible.",
        "Le microphone est actif et le flux audio peut être utilisé par le VU meter, l'enregistrement et les traitements audio."
    )
    add_use_case_table(
        doc, 3, "Visualiser le niveau audio", "Téléopérateur",
        "L'utilisateur consulte le niveau d'entrée audio en temps réel.",
        "Le microphone doit être démarré.",
        "1. Le système connecte le flux micro à un analyseur audio.\n2. Le système calcule régulièrement l'intensité moyenne du signal.\n3. L'interface affiche des barres de niveau colorées.\n4. L'utilisateur ajuste sa voix ou son environnement selon le niveau affiché.",
        "Si le micro est arrêté, le VU meter revient à un état neutre.",
        "L'utilisateur dispose d'un indicateur visuel fiable pour contrôler la qualité d'entrée."
    )
    add_use_case_table(
        doc, 4, "Régler le traitement DSP", "Téléopérateur",
        "L'utilisateur modifie les paramètres audio locaux pour améliorer la voix.",
        "L'interface Mixer est accessible.",
        "1. Le système affiche les cartes de réglage : noise gate, égaliseur, compresseur et de-esser.\n2. L'utilisateur active ou désactive les modules disponibles.\n3. L'utilisateur ajuste les curseurs selon le rendu souhaité.\n4. Le système met à jour immédiatement les valeurs affichées.",
        "Si un module est désactivé, ses contrôles deviennent inactifs jusqu'à sa réactivation.",
        "Les paramètres DSP choisis sont appliqués dans l'interface et prêts à être utilisés pendant la session."
    )
    add_use_case_table(
        doc, 5, "Lire une musique de fond", "Téléopérateur",
        "L'utilisateur charge un fichier audio local et contrôle sa lecture.",
        "Un fichier audio valide est disponible sur le poste de l'utilisateur.",
        "1. L'utilisateur clique sur la zone de chargement BGM.\n2. Le système ouvre le sélecteur de fichier.\n3. L'utilisateur choisit un fichier audio.\n4. Le système prépare la lecture en boucle.\n5. L'utilisateur peut lancer, mettre en pause ou arrêter la musique.",
        "Si aucun fichier n'est choisi, les boutons de lecture restent inactifs. Si la lecture échoue, l'utilisateur peut sélectionner un autre fichier.",
        "La musique de fond est chargée et contrôlable depuis l'interface locale."
    )
    add_use_case_table(
        doc, 6, "Activer l'auto-ducking", "Téléopérateur",
        "L'utilisateur réduit automatiquement le volume de la musique lorsque la voix est enregistrée.",
        "Une musique de fond est chargée et l'option auto-ducking est activable.",
        "1. L'utilisateur active l'option Auto-Duck.\n2. Le système affiche le curseur de réduction.\n3. L'utilisateur choisit le pourcentage de diminution.\n4. Pendant l'enregistrement, le volume BGM baisse automatiquement.\n5. Après l'enregistrement, le volume revient à sa valeur initiale.",
        "Si l'auto-ducking est désactivé, le volume BGM reste constant pendant l'enregistrement.",
        "La voix reste prioritaire par rapport à la musique de fond."
    )
    add_use_case_table(
        doc, 7, "Enregistrer la voix", "Téléopérateur",
        "L'utilisateur enregistre une séquence vocale depuis le microphone actif.",
        "Le microphone doit être démarré.",
        "1. L'utilisateur clique sur Démarrer l'enregistrement.\n2. Le système initialise le MediaRecorder et démarre le chronomètre.\n3. L'utilisateur parle dans le microphone.\n4. L'utilisateur arrête l'enregistrement.\n5. Le système génère un fichier audio temporaire et affiche sa taille.",
        "Si le microphone n'est pas actif, le système demande de le démarrer. Si l'enregistrement échoue, un message d'erreur est affiché.",
        "Un enregistrement local est prêt à être consulté ou envoyé pour analyse lorsque le mode connecté est disponible."
    )
    add_use_case_table(
        doc, 8, "Transcrire localement la voix", "Téléopérateur connecté",
        "L'utilisateur lance une transcription locale en s'appuyant sur Whisper exécuté sur la machine.",
        "L'utilisateur doit être connecté, une session desktop doit être active et le modèle Whisper doit être disponible.",
        "1. L'utilisateur configure le chemin de Whisper ou conserve l'exécutable embarqué.\n2. L'utilisateur choisit le modèle, la langue et la durée des chunks.\n3. L'utilisateur clique sur Start Local STT.\n4. Le module Rust capture les flux audio, découpe les segments, génère des WAV temporaires et appelle whisper-cli.\n5. Le système affiche progressivement le texte transcrit dans l'interface.",
        "Si le modèle est introuvable, le système affiche une erreur. Si l'utilisateur passe hors ligne, la transcription est arrêtée. Les segments silencieux sont ignorés.",
        "La transcription locale est affichée et peut être transmise au serveur lorsque la session connectée est valide."
    )

    add_heading(doc, "4.4 Conception", 1)
    add_body(doc, "La conception du sprint 2 sépare l'interface utilisateur, les états de contrôle audio et les services natifs. Cette organisation facilite l'évolution du module Mixer, car les actions visibles par l'utilisateur restent dans le composant React, tandis que les traitements proches du système sont pris en charge par Tauri et Rust.")
    add_heading(doc, "4.4.1 Diagramme de séquence", 2)
    add_body(doc, "Le diagramme suivant décrit le scénario principal d'utilisation locale : démarrage du microphone, affichage du niveau, réglage audio, enregistrement et transcription locale.")
    doc.add_picture(str(seq), width=Cm(16.5))
    doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_caption(doc, "Fig. 4.2 : Diagramme de séquence de l'utilisation locale du Mixer")

    add_heading(doc, "4.4.2 Diagramme de classes sprint 2", 2)
    add_body(doc, "Le diagramme de classes ci-dessous représente les principales responsabilités logicielles du sprint. Il ne reprend pas toutes les classes techniques internes, mais il met en évidence les éléments utiles à la compréhension du fonctionnement local.")
    doc.add_picture(str(cls), width=Cm(16.5))
    doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_caption(doc, "Fig. 4.3 : Diagramme de classes du sprint 2")

    add_heading(doc, "4.5 Réalisation", 1)
    add_body(doc, "La réalisation du sprint 2 a abouti à une interface locale structurée autour du module Voice Mixer. La page principale rassemble les contrôles nécessaires au téléopérateur : sélection du microphone, bouton de démarrage, visualisation du niveau audio, cartes de réglage DSP, lecteur de musique de fond et panneau d'enregistrement.")
    features = [
        ("Interface Mixer", "Point d'entrée de l'option locale. Elle regroupe les réglages et permet un accès rapide aux actions audio essentielles."),
        ("Sélection du microphone", "L'application récupère les périphériques audio disponibles et permet à l'utilisateur de choisir la source à utiliser."),
        ("VU meter", "Le niveau d'entrée est affiché sous forme de barres, ce qui aide l'utilisateur à éviter un son trop faible ou saturé."),
        ("Traitements DSP", "Les cartes Noise Gate, Equalizer, Compressor et De-esser offrent des réglages simples, lisibles et adaptés à la voix."),
        ("BGM Player", "L'utilisateur peut charger un fichier audio local, lancer la lecture, la mettre en pause, l'arrêter et régler son volume."),
        ("Auto-ducking", "Lorsque l'option est activée, le volume de la musique baisse pendant l'enregistrement afin de laisser la priorité à la voix."),
        ("Recording", "Le panneau d'enregistrement affiche un chronomètre, produit un fichier audio local et présente un aperçu visuel après l'arrêt."),
        ("Local STT", "La transcription locale utilise Whisper en sidecar ou via un chemin personnalisé. Elle fonctionne par chunks et affiche le texte progressivement."),
    ]
    table = doc.add_table(rows=1, cols=2)
    set_cell_text(table.cell(0, 0), "Interface / fonctionnalité", bold=True)
    set_cell_text(table.cell(0, 1), "Description de réalisation", bold=True)
    for name, desc in features:
        c = table.add_row().cells
        set_cell_text(c[0], name, bold=True, color=BLUE)
        set_cell_text(c[1], desc)
    style_table(table)
    add_caption(doc, "Tab. 4.9 : Synthèse des interfaces réalisées dans l'option locale")

    add_body(doc, "Sur le plan technique, l'interface React gère les états de l'utilisateur et déclenche les actions audio. La partie Tauri expose des commandes natives pour la capture et la transcription. Le module Rust traite les formats audio, convertit les échantillons lorsque cela est nécessaire, découpe les flux en segments exploitables et communique les résultats à l'interface au moyen d'événements.")
    add_note(doc, "La partie locale a été conçue pour rester utilisable même sans accès aux modules en ligne. Les fonctions nécessitant une synchronisation avec l'administration, comme l'envoi de transcription ou l'analyse vocale, restent conditionnées par l'authentification.")

    add_heading(doc, "4.6 Conclusion", 1)
    add_body(doc, "Ce chapitre a présenté le deuxième sprint consacré au développement de l'option locale de l'application Voice Mixer Professional. Ce sprint apporte une base concrète pour l'utilisation quotidienne du téléopérateur : il peut configurer son microphone, surveiller son niveau sonore, ajuster les paramètres de traitement, gérer une musique de fond et enregistrer sa voix depuis une interface unique.")
    add_body(doc, "La réalisation de cette partie renforce l'autonomie de l'application, car les fonctionnalités principales de préparation et de contrôle audio ne dépendent pas entièrement du serveur. Le sprint constitue ainsi une étape importante vers une solution plus complète, où le travail local du téléopérateur pourra ensuite être enrichi par l'analyse, le suivi et le coaching disponibles en mode connecté.")

    footer = sec.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    rr = footer.add_run("Chapitre 4 - Sprint 2 : Option locale de Voice Mixer")
    rr.font.size = Pt(8)
    rr.font.color.rgb = GRAY

    doc.save(OUT)
    print(OUT)


if __name__ == "__main__":
    build_doc()
