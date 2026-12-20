# -*- coding: utf-8 -*-
"""Generate the Seham Latino Arabic client handover DOCX."""

from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_ROW_HEIGHT_RULE, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import nsmap, qn
from docx.shared import Cm, Emu, Pt, RGBColor
from docx.table import Table
from docx.text.paragraph import Paragraph

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = Path(__file__).resolve().parent
OUT_FILE = OUT_DIR / "Seham-Latino-Website-Handover-AR.docx"
LOGO_WHITE = ROOT / "seham-studio" / "img" / "brand" / "seham-logo-white.png"
LOGO_INK = ROOT / "seham-studio" / "img" / "brand" / "seham-logo-ink.png"

WINE = "1C040A"
BURGUNDY = "3B0C18"
OXBLOOD = "672F2B"
IVORY = "F4F0EA"
IVORY_DEEP = "EDE6DC"
GOLD = "C4A574"
GOLD_SOFT = "D4C4A8"
INK = "2A1618"
MUTED = "6B4A46"
WHITE = "FFFFFF"

FONT_AR = "Calibri"
FONT_TITLE = "Sakkal Majalla"
FONT_LATIN = "Palatino Linotype"


def rgb(hex_color: str) -> RGBColor:
    h = hex_color.lstrip("#")
    return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _set(el, **attrs):
    for k, v in attrs.items():
        el.set(qn(f"w:{k}"), str(v))


def set_run_font(run, name: str, size_pt: float, color: str, bold=False, italic=False, rtl=True):
    run.bold = bold
    run.italic = italic
    run.font.size = Pt(size_pt)
    run.font.color.rgb = rgb(color)
    run.font.name = name
    r = run._element
    rPr = r.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    rFonts.set(qn("w:ascii"), name)
    rFonts.set(qn("w:hAnsi"), name)
    rFonts.set(qn("w:cs"), name)
    rFonts.set(qn("w:eastAsia"), name)
    rtl_el = rPr.find(qn("w:rtl"))
    if rtl_el is None:
        rtl_el = OxmlElement("w:rtl")
        rPr.append(rtl_el)
    rtl_el.set(qn("w:val"), "1" if rtl else "0")
    cs = rPr.find(qn("w:cs"))
    if cs is None:
        cs = OxmlElement("w:cs")
        rPr.append(cs)
    lang = rPr.find(qn("w:lang"))
    if lang is None:
        lang = OxmlElement("w:lang")
        rPr.append(lang)
    lang.set(qn("w:bidi"), "ar-SA")
    lang.set(qn("w:val"), "en-US")


def set_paragraph_rtl(p: Paragraph, align: str = "right"):
    pPr = p._p.get_or_add_pPr()
    bidi = pPr.find(qn("w:bidi"))
    if bidi is None:
        bidi = OxmlElement("w:bidi")
        pPr.append(bidi)
    bidi.set(qn("w:val"), "1")
    jc = pPr.find(qn("w:jc"))
    if jc is None:
        jc = OxmlElement("w:jc")
        pPr.append(jc)
    mapping = {"right": "right", "center": "center", "left": "left", "both": "both"}
    jc.set(qn("w:val"), mapping.get(align, "right"))
    if align == "center":
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    elif align == "left":
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    elif align == "both":
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    else:
        p.alignment = WD_ALIGN_PARAGRAPH.RIGHT


def keep_with_next(p: Paragraph):
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.widow_control = True


def shade_cell(cell, color: str):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = tcPr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tcPr.append(shd)
    _set(shd, val="clear", color="auto", fill=color)


def set_cell_margins(cell, top=80, bottom=80, left=120, right=120):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcMar = tcPr.find(qn("w:tcMar"))
    if tcMar is None:
        tcMar = OxmlElement("w:tcMar")
        tcPr.append(tcMar)
    for edge, val in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        node = tcMar.find(qn(f"w:{edge}"))
        if node is None:
            node = OxmlElement(f"w:{edge}")
            tcMar.append(node)
        _set(node, w=str(val), type="dxa")


def set_cell_borders(cell, color: str, sz: str = "4", edges=("top", "left", "bottom", "right")):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcBorders = tcPr.find(qn("w:tcBorders"))
    if tcBorders is None:
        tcBorders = OxmlElement("w:tcBorders")
        tcPr.append(tcBorders)
    for edge in edges:
        el = OxmlElement(f"w:{edge}")
        _set(el, val="single", sz=sz, space="0", color=color)
        existing = tcBorders.find(qn(f"w:{edge}"))
        if existing is not None:
            tcBorders.remove(existing)
        tcBorders.append(el)


def hide_table_borders(table: Table):
    tbl = table._tbl
    tblPr = tbl.tblPr
    borders = tblPr.find(qn("w:tblBorders"))
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tblPr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{edge}")
        _set(el, val="nil", sz="0", space="0", color="auto")
        existing = borders.find(qn(f"w:{edge}"))
        if existing is not None:
            borders.remove(existing)
        borders.append(el)


def set_table_rtl(table: Table):
    tbl = table._tbl
    tblPr = tbl.tblPr
    bidi = tblPr.find(qn("w:bidiVisual"))
    if bidi is None:
        bidi = OxmlElement("w:bidiVisual")
        tblPr.append(bidi)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER


def set_table_width(table: Table, width_cm: float):
    table.autofit = False
    tbl = table._tbl
    tblPr = tbl.tblPr
    tblW = tblPr.find(qn("w:tblW"))
    if tblW is None:
        tblW = OxmlElement("w:tblW")
        tblPr.append(tblW)
    dxa = str(int(width_cm * 567))
    _set(tblW, w=dxa, type="dxa")


def prevent_row_split(row):
    tr = row._tr
    trPr = tr.get_or_add_trPr()
    cant = trPr.find(qn("w:cantSplit"))
    if cant is None:
        cant = OxmlElement("w:cantSplit")
        trPr.append(cant)


def configure_document(doc: Document):
    settings = doc.settings.element
    theme = settings.find(qn("w:themeFontLang"))
    if theme is None:
        theme = OxmlElement("w:themeFontLang")
        settings.append(theme)
    theme.set(qn("w:val"), "en-US")
    theme.set(qn("w:bidi"), "ar-SA")
    theme.set(qn("w:eastAsia"), "en-US")

    view = settings.find(qn("w:view"))
    if view is None:
        view = OxmlElement("w:view")
        settings.append(view)
    view.set(qn("w:val"), "print")

    display_bg = settings.find(qn("w:displayBackgroundShape"))
    if display_bg is None:
        display_bg = OxmlElement("w:displayBackgroundShape")
        settings.append(display_bg)

    background = OxmlElement("w:background")
    background.set(qn("w:color"), IVORY)
    doc.element.insert(0, background)

    sect = doc.sections[0]
    sect.page_width = Cm(21.0)
    sect.page_height = Cm(29.7)
    sect.left_margin = Cm(2.1)
    sect.right_margin = Cm(2.1)
    sect.top_margin = Cm(2.3)
    sect.bottom_margin = Cm(2.4)
    sect.header_distance = Cm(1.1)
    sect.footer_distance = Cm(1.0)
    sect.different_first_page_header_footer = True

    pgSz = sect._sectPr.find(qn("w:pgSz"))
    if pgSz is not None:
        pgSz.set(qn("w:orient"), "portrait")

    pgMar = sect._sectPr.find(qn("w:pgMar"))
    if pgMar is not None:
        pgMar.set(qn("w:gutter"), "0")

    bidi = sect._sectPr.find(qn("w:bidi"))
    if bidi is None:
        bidi = OxmlElement("w:bidi")
        sect._sectPr.append(bidi)
    bidi.set(qn("w:val"), "1")

    doc_defaults = doc.element.body.find(qn("w:sectPr"))
    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = FONT_AR
    normal.font.size = Pt(12)
    normal.font.color.rgb = rgb(INK)
    rPr = normal.element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.append(rFonts)
    rFonts.set(qn("w:ascii"), FONT_AR)
    rFonts.set(qn("w:hAnsi"), FONT_AR)
    rFonts.set(qn("w:cs"), FONT_AR)
    lang = rPr.find(qn("w:lang"))
    if lang is None:
        lang = OxmlElement("w:lang")
        rPr.append(lang)
    lang.set(qn("w:bidi"), "ar-SA")
    lang.set(qn("w:val"), "en-US")

    pf = normal.paragraph_format
    pf.space_after = Pt(8)
    pf.space_before = Pt(0)
    pf.line_spacing = 1.18
    pPr = normal.element.get_or_add_pPr()
    bidi = pPr.find(qn("w:bidi"))
    if bidi is None:
        bidi = OxmlElement("w:bidi")
        pPr.append(bidi)
    bidi.set(qn("w:val"), "1")


def add_run(p: Paragraph, text: str, size=12, color=INK, bold=False, italic=False, font=FONT_AR, rtl=True):
    run = p.add_run(text)
    set_run_font(run, font, size, color, bold=bold, italic=italic, rtl=rtl)
    return run


def para(
    doc,
    text: str,
    size=12,
    color=INK,
    bold=False,
    italic=False,
    space_after=10,
    space_before=0,
    align="right",
    font=FONT_AR,
    rtl=True,
    keep=False,
):
    p = doc.add_paragraph()
    set_paragraph_rtl(p, align)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.line_spacing = 1.2
    if keep:
        keep_with_next(p)
    add_run(p, text, size=size, color=color, bold=bold, italic=italic, font=font, rtl=rtl)
    return p


def mixed_para(doc, parts, space_after=10, space_before=0, align="right", keep=False):
    """parts: list of (text, kwargs)."""
    p = doc.add_paragraph()
    set_paragraph_rtl(p, align)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.line_spacing = 1.2
    if keep:
        keep_with_next(p)
    for text, kwargs in parts:
        add_run(p, text, **kwargs)
    return p


def gold_rule(doc, width_hint=True):
    p = doc.add_paragraph()
    set_paragraph_rtl(p, "center")
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(14)
    keep_with_next(p)
    pPr = p._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    _set(bottom, val="single", sz="8", space="1", color=GOLD)
    pBdr.append(bottom)
    pPr.append(pBdr)
    run = p.add_run(" ")
    set_run_font(run, FONT_AR, 4, GOLD)
    return p


def section_kicker(doc, number: str, kicker: str):
    p = doc.add_paragraph()
    set_paragraph_rtl(p, "right")
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(2)
    keep_with_next(p)
    add_run(p, f"{number}  ·  {kicker}", size=10, color=GOLD, bold=True, font=FONT_LATIN, rtl=False)
    return p


def h1(doc, text: str):
    p = doc.add_paragraph()
    set_paragraph_rtl(p, "right")
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(10)
    keep_with_next(p)
    add_run(p, text, size=26, color=WINE, bold=False, font=FONT_TITLE, rtl=True)
    gold_rule(doc)
    return p


def h2(doc, text: str):
    p = doc.add_paragraph()
    set_paragraph_rtl(p, "right")
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(6)
    keep_with_next(p)
    add_run(p, text, size=16, color=BURGUNDY, bold=True, font=FONT_TITLE, rtl=True)
    return p


def h3(doc, text: str):
    p = doc.add_paragraph()
    set_paragraph_rtl(p, "right")
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    keep_with_next(p)
    add_run(p, text, size=13, color=OXBLOOD, bold=True, font=FONT_AR, rtl=True)
    return p


def body(doc, text: str, space_after=9):
    return para(doc, text, size=12, color=INK, space_after=space_after, align="right")


def bullets(doc, items, size=12):
    for item in items:
        p = doc.add_paragraph()
        set_paragraph_rtl(p, "right")
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.left_indent = Cm(0.15)
        p.paragraph_format.right_indent = Cm(0.35)
        add_run(p, "–  " + item, size=size, color=INK)
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(6)
    spacer.paragraph_format.space_before = Pt(0)
    add_run(spacer, "", size=4, color=INK)


def callout(doc, title: str, text: str, fill=IVORY_DEEP, border=GOLD):
    table = doc.add_table(rows=1, cols=1)
    set_table_rtl(table)
    set_table_width(table, 16.6)
    hide_table_borders(table)
    cell = table.cell(0, 0)
    shade_cell(cell, fill)
    set_cell_borders(cell, border, sz="8")
    set_cell_margins(cell, top=140, bottom=140, left=180, right=180)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    prevent_row_split(table.rows[0])
    cell.text = ""
    p1 = cell.paragraphs[0]
    set_paragraph_rtl(p1, "right")
    p1.paragraph_format.space_after = Pt(4)
    p1.paragraph_format.space_before = Pt(0)
    keep_with_next(p1)
    add_run(p1, title, size=11, color=BURGUNDY, bold=True, font=FONT_TITLE)
    p2 = cell.add_paragraph()
    set_paragraph_rtl(p2, "right")
    p2.paragraph_format.space_after = Pt(0)
    add_run(p2, text, size=11.5, color=INK)
    after = doc.add_paragraph()
    after.paragraph_format.space_after = Pt(12)
    after.paragraph_format.space_before = Pt(2)
    add_run(after, "", size=2, color=INK)
    return table


def simple_table(doc, headers, rows, col_widths=None):
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    set_table_rtl(table)
    set_table_width(table, 16.6)
    hide_table_borders(table)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER

    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        shade_cell(cell, WINE)
        set_cell_margins(cell, top=90, bottom=90, left=110, right=110)
        set_cell_borders(cell, WINE, sz="4")
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        cell.text = ""
        p = cell.paragraphs[0]
        set_paragraph_rtl(p, "right")
        p.paragraph_format.space_after = Pt(0)
        add_run(p, h, size=11, color=GOLD_SOFT, bold=True, font=FONT_AR)
    prevent_row_split(table.rows[0])

    for r_i, row in enumerate(rows):
        for c_i, val in enumerate(row):
            cell = table.rows[r_i + 1].cells[c_i]
            shade_cell(cell, IVORY if r_i % 2 == 0 else IVORY_DEEP)
            set_cell_margins(cell, top=80, bottom=80, left=110, right=110)
            set_cell_borders(cell, "E2D8CC", sz="4")
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            cell.text = ""
            p = cell.paragraphs[0]
            set_paragraph_rtl(p, "right")
            p.paragraph_format.space_after = Pt(0)
            add_run(p, val, size=11, color=INK)
        prevent_row_split(table.rows[r_i + 1])

    if col_widths:
        for row in table.rows:
            for i, w in enumerate(col_widths):
                row.cells[i].width = Cm(w)

    after = doc.add_paragraph()
    after.paragraph_format.space_after = Pt(12)
    after.paragraph_format.space_before = Pt(4)
    add_run(after, "", size=2, color=INK)
    return table


def page_break(doc):
    p = doc.add_paragraph()
    run = p.add_run()
    br = OxmlElement("w:br")
    br.set(qn("w:type"), "page")
    run._element.append(br)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.space_before = Pt(0)


def setup_header_footer(doc: Document):
    section = doc.sections[0]

    # First page (cover): empty
    for hf in (section.first_page_header, section.first_page_footer):
        hf.is_linked_to_previous = False
        for p in hf.paragraphs:
            p.clear()

    header = section.header
    header.is_linked_to_previous = False
    hp = header.paragraphs[0]
    set_paragraph_rtl(hp, "right")
    hp.paragraph_format.space_after = Pt(2)
    add_run(hp, "SEHAM LATINO", size=9, color=GOLD, bold=False, font=FONT_LATIN, rtl=False)
    add_run(hp, "   ·   ", size=9, color=GOLD_SOFT, rtl=False)
    add_run(hp, "دليل الموقع والاستلام", size=10, color=OXBLOOD, font=FONT_AR, rtl=True)
    pPr = hp._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    _set(bottom, val="single", sz="6", space="8", color=GOLD)
    pBdr.append(bottom)
    pPr.append(pBdr)

    footer = section.footer
    footer.is_linked_to_previous = False
    fp = footer.paragraphs[0]
    set_paragraph_rtl(fp, "right")
    pPr = fp._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    top = OxmlElement("w:top")
    _set(top, val="single", sz="6", space="8", color=GOLD)
    pBdr.append(top)
    pPr.append(pBdr)
    add_run(fp, "وثيقة تسليم داخلية لصاحبة المشروع", size=9, color=MUTED, font=FONT_AR)

    # page number field at the start (RTL visual end)
    add_run(fp, "        ", size=9, color=MUTED, rtl=False)
    run = fp.add_run()
    set_run_font(run, FONT_LATIN, 9, OXBLOOD, rtl=False)
    fld1 = OxmlElement("w:fldChar")
    fld1.set(qn("w:fldCharType"), "begin")
    run._element.append(fld1)
    run2 = fp.add_run()
    set_run_font(run2, FONT_LATIN, 9, OXBLOOD, rtl=False)
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = " PAGE "
    run2._element.append(instr)
    run3 = fp.add_run()
    set_run_font(run3, FONT_LATIN, 9, OXBLOOD, rtl=False)
    fld2 = OxmlElement("w:fldChar")
    fld2.set(qn("w:fldCharType"), "end")
    run3._element.append(fld2)


def add_cover(doc: Document):
    table = doc.add_table(rows=1, cols=1)
    set_table_rtl(table)
    set_table_width(table, 16.8)
    hide_table_borders(table)
    row = table.rows[0]
    row.height = Cm(24.6)
    row.height_rule = WD_ROW_HEIGHT_RULE.AT_LEAST
    prevent_row_split(row)
    cell = table.cell(0, 0)
    shade_cell(cell, WINE)
    set_cell_borders(cell, GOLD, sz="12")
    set_cell_margins(cell, top=560, bottom=520, left=300, right=300)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    cell.text = ""

    p = cell.paragraphs[0]
    set_paragraph_rtl(p, "center")
    p.paragraph_format.space_after = Pt(18)
    if LOGO_WHITE.exists():
        run = p.add_run()
        run.add_picture(str(LOGO_WHITE), width=Cm(4.2))

    k = cell.add_paragraph()
    set_paragraph_rtl(k, "center")
    k.paragraph_format.space_before = Pt(18)
    k.paragraph_format.space_after = Pt(6)
    add_run(k, "SEHAM LATINO", size=13, color=GOLD, font=FONT_LATIN, rtl=False)

    line = cell.add_paragraph()
    set_paragraph_rtl(line, "center")
    line.paragraph_format.space_before = Pt(4)
    line.paragraph_format.space_after = Pt(18)
    add_run(line, "—", size=14, color=GOLD, font=FONT_LATIN, rtl=False)

    t = cell.add_paragraph()
    set_paragraph_rtl(t, "center")
    t.paragraph_format.space_after = Pt(8)
    add_run(t, "دليل الموقع والاستلام", size=32, color=IVORY, font=FONT_TITLE, rtl=True)

    d = cell.add_paragraph()
    set_paragraph_rtl(d, "center")
    d.paragraph_format.space_after = Pt(28)
    add_run(
        d,
        "كل ما تحتاجين معرفته لإدارة موقعك والاستفادة من إمكانياته بعد الإطلاق",
        size=13,
        color=GOLD_SOFT,
        font=FONT_AR,
        rtl=True,
    )

    meta = cell.add_paragraph()
    set_paragraph_rtl(meta, "center")
    meta.paragraph_format.space_before = Pt(24)
    meta.paragraph_format.space_after = Pt(4)
    add_run(meta, "ديسمبر 2026", size=11, color=GOLD, font=FONT_AR, rtl=True)
    add_run(meta, "   ·   ", size=11, color=GOLD, font=FONT_LATIN, rtl=False)
    add_run(meta, "الإصدار 1.0", size=11, color=GOLD, font=FONT_AR, rtl=True)

    aud = cell.add_paragraph()
    set_paragraph_rtl(aud, "center")
    aud.paragraph_format.space_before = Pt(8)
    add_run(aud, "وثيقة تسليم موجّهة إلى سهام، صاحبة المشروع", size=11, color=GOLD_SOFT, font=FONT_AR)

    after = doc.add_paragraph()
    after.paragraph_format.space_after = Pt(0)
    add_run(after, "", size=2, color=INK)
    page_break(doc)


def add_contents(doc: Document):
    section_kicker(doc, "00", "CONTENTS")
    h1(doc, "محتويات الدليل")
    body(
        doc,
        "هذا الدليل مكتوب لكِ أنتِ، لا لفريق التطوير. الهدف أن تفهمي موقعك خلال ربع ساعة تقريباً: ماذا يفعل للزائرات، ماذا يدير حساب الطالبة، وما الذي تتولين تشغيله يومياً بعد الإطلاق.",
    )
    items = [
        ("01", "نظرة عامة على الموقع"),
        ("02", "ماذا يمكن للزائرة أن تفعل؟"),
        ("03", "حساب الطالبة والمكتبة الشخصية"),
        ("04", "الكورسات الرقمية"),
        ("05", "البرامج والخدمات الأخرى"),
        ("06", "لوحة الإدارة وتوزيع المسؤوليات"),
        ("07", "الطلبات والشراء"),
        ("08", "البريد الإلكتروني والإشعارات"),
        ("09", "ماذا ستستلمين بعد الإطلاق؟"),
        ("10", "ما الذي تحتاجين معرفته بعد الإطلاق؟"),
        ("11", "الصيانة والدعم والتطوير"),
        ("12", "آفاق مستقبلية"),
        ("13", "التواصل"),
    ]
    table = doc.add_table(rows=len(items), cols=2)
    set_table_rtl(table)
    set_table_width(table, 16.6)
    hide_table_borders(table)
    for i, (num, title) in enumerate(items):
        row = table.rows[i]
        prevent_row_split(row)
        c0, c1 = row.cells
        shade_cell(c0, IVORY)
        shade_cell(c1, IVORY)
        set_cell_margins(c0, top=50, bottom=50, left=40, right=80)
        set_cell_margins(c1, top=50, bottom=50, left=40, right=40)
        c0.width = Cm(2.2)
        c1.width = Cm(14.4)
        c0.text = ""
        c1.text = ""
        p0 = c0.paragraphs[0]
        set_paragraph_rtl(p0, "right")
        p0.paragraph_format.space_after = Pt(0)
        add_run(p0, num, size=11, color=GOLD, bold=True, font=FONT_LATIN, rtl=False)
        p1 = c1.paragraphs[0]
        set_paragraph_rtl(p1, "right")
        p1.paragraph_format.space_after = Pt(0)
        add_run(p1, title, size=13, color=BURGUNDY, font=FONT_TITLE)
    after = doc.add_paragraph()
    after.paragraph_format.space_after = Pt(8)
    add_run(after, "", size=4, color=INK)
    callout(
        doc,
        "كيف تقرئين هذا الدليل",
        "ما هو جاهز اليوم مذكور بوضوح. ما يحتاج إعداداً قبل الإطلاق مذكور بوضوح أيضاً. وما هو للمرحلة القادمة معروض كفرصة تطوير، لا كوعد مسلَّم.",
    )


def build():
    doc = Document()
    configure_document(doc)
    setup_header_footer(doc)
    add_cover(doc)
    add_contents(doc)

    # 01 Overview
    section_kicker(doc, "01", "OVERVIEW")
    h1(doc, "نظرة عامة على الموقع")
    body(
        doc,
        "موقع Seham Latino لم يعد صفحة تعريف فقط. هو المنصة الشخصية لمشروعك: المكان الذي تتعرّف فيه الزائرة عليكِ، تختار برنامجها، وتبدأ علاقتها مع الأكاديمية من شاشة واحدة.",
    )
    body(doc, "يجمع الموقع اليوم هذه المساحات في تجربة واحدة:")
    bullets(
        doc,
        [
            "عرض شخصيتك وبرامجك بالعربية والإنجليزية.",
            "تقديم الكورس الرقمي الحالي والتعريف بالكورسات القادمة.",
            "استقبال طلبات التدريب الخاص والتنمية الذاتية والبرامج الحضورية.",
            "إنشاء حساب للطالبة، ثم دخولها إلى مكتبتها الشخصية عندما تحصل على صلاحية الوصول.",
            "تشغيل المحتوى التعليمي المحمي داخل الموقع، دون الحاجة إلى منصة خارجية للطالبة.",
            "لوحة إدارة يومية تتابعين منها الطالبات والطلبات وصلاحيات الوصول.",
        ],
    )
    callout(
        doc,
        "بجملة واحدة",
        "الموقع هو واجهتك العامة، وأكاديميتك الرقمية، ومكتب استقبال طلباتك — في عنوان واحد يحمل اسمك.",
    )

    # 02 Visitor
    section_kicker(doc, "02", "THE VISITOR")
    h1(doc, "ماذا يمكن للزائرة أن تفعل؟")
    body(
        doc,
        "الزائرة تتجول في الموقع بحرية دون حساب. الحساب يصبح ضرورياً عندما تريد الشراء أو فتح مكتبتها أو مشاهدة درس مسجّل.",
    )
    h2(doc, "رحلة الزائرة")
    bullets(
        doc,
        [
            "تدخل الموقع بالعربية أو الإنجليزية، وتتنقّل بينهما من رأس الصفحة.",
            "تتعرّف عليكِ من الصفحة الرئيسية ومن صفحة «قصتي».",
            "تطّلع على كورس باتشاتا ليدي ستايل للمبتدئات، وعلى الكورسات الظاهرة كـ Coming Soon.",
            "تقرأ البرامج الحضورية في الناصرة وحيفا، وبرامج الأزواج، وورش العمل.",
            "تطلب درساً خاصاً أونلاين عبر استمارة التدريب الخاص.",
            "تتواصل للاستفسار عبر صفحة التواصل أو البريد الظاهر على الموقع.",
            "تنشئ حساباً أو تسجّل دخولها عندما تكون جاهزة لإتمام طلب رقمي أو فتح مكتبتها.",
        ],
    )
    h2(doc, "صفحات الموقع الأساسية")
    simple_table(
        doc,
        ["الصفحة", "ماذا تجد الزائرة"],
        [
            ["الرئيسية", "مدخل الهوية، الكورس الرقمي، الهدايا، والبرامج الحضورية"],
            ["قصتي", "قصتك ومسارك كمدربة"],
            ["الأكاديمية / الكورسات", "الكورس الحالي والكورسات القادمة"],
            ["كورس الباتشاتا", "تفاصيل البرنامج الرقمي الحالي ومنهاجه"],
            ["دورات وجاهي", "ليدي ستايل وأزواج — خصوصي في الناصرة ومجموعات في حيفا"],
            ["التدريب الخاص أونلاين", "درس فردي، رزم، وورشة لصديقتين مع استمارة طلب"],
            ["التنمية الذاتية", "مسار 12 لقاءً، والطلب يتم عبر رسالة بريد"],
            ["التواصل والأسئلة والفيديوهات", "وسائل التواصل، الأسئلة الشائعة، وروابط إنستغرام"],
            ["الحساب ومكتبتي والدرس", "للمسجّلات: الملف الشخصي، المكتبة، ومشغّل الدروس"],
        ],
    )
    callout(
        doc,
        "ملاحظة مهمة عن الشراء",
        "مسار الطلب الرقمي موجود في الموقع. تفعيل الدفع بالبطاقة على الموقع يحتاج إلى ربط بوابة الدفع قبل الإطلاق التجاري للكورس. حتى ذلك الحين، يمكن فتح صلاحية الكورس يدوياً بعد تأكيد الدفع بالطريقة التي تعتمدينها.",
    )

    # 03 Account
    section_kicker(doc, "03", "THE STUDENT")
    h1(doc, "حساب الطالبة والمكتبة الشخصية")
    h2(doc, "إنشاء الحساب وتسجيل الدخول")
    body(
        doc,
        "تنشئ الطالبة حسابها من صفحة الحساب: الاسم الأول، اسم العائلة، البريد الإلكتروني، وكلمة المرور. بعد إنشاء الحساب تسجّل دخولها بالبريد وكلمة المرور.",
    )
    body(
        doc,
        "يمكن أيضاً تسجيل الدخول بواسطة Google عندما يُستكمل إعداد حساب Google الخاص بالموقع قبل الإطلاق. إذا لم يُستكمل هذا الإعداد، يبقى الدخول بالبريد وكلمة المرور متاحاً.",
    )
    h2(doc, "الملف الشخصي")
    body(doc, "بعد الدخول تستطيع الطالبة:")
    bullets(
        doc,
        [
            "تعديل الاسم ورقم الهاتف.",
            "تغيير كلمة المرور إذا كان حسابها بالبريد، لا بحساب Google فقط.",
            "عرض بريدها الإلكتروني دون تغييره بنفسها.",
            "عرض طلباتها ومكتبتها من الحساب.",
            "تسجيل الخروج بأمان.",
        ],
    )
    body(
        doc,
        "صورة الملف تظهر تلقائياً من Google إن وُجدت، أو بصورة افتراضية. رفع صورة من داخل الموقع غير متاح حالياً.",
    )
    h2(doc, "مكتبتي")
    body(
        doc,
        "«مكتبتي» ليست قائمة بكل كورسات الموقع. هي رفّ الطالبة الخاص: لا يظهر فيها إلا الكورس الذي حصلت على صلاحية الوصول إليه.",
    )
    body(
        doc,
        "من المكتبة تفتح الطالبة دروسها، وتتابع تقدّمها، وتستكمل من حيث توقفت. النظام يحفظ موضع المشاهدة ونسبة الإنجاز لكل درس تملك صلاحية مشاهدته.",
    )
    callout(
        doc,
        "الفرق الأهم",
        "الحساب يعني أن الطالبة عضو في الموقع. صلاحية الكورس شيء آخر: تُمنح بعد شراء مكتمل، أو كود مخوّل، أو موافقتكِ اليدوية. حساب بلا صلاحية يفتح الملف الشخصي، ولا يفتح الدروس.",
    )

    # 04 Courses
    section_kicker(doc, "04", "THE ACADEMY")
    h1(doc, "الكورسات الرقمية")
    h2(doc, "الكورس الحالي: باتشاتا ليدي ستايل للمبتدئات")
    body(
        doc,
        "هذا هو البرنامج الرقمي الجاهز للعرض على الموقع. صفحته موجودة بالعربية والإنجليزية، والمنهاج مكوّن من عشرة دروس مسجّلة.",
    )
    simple_table(
        doc,
        ["البند", "الواقع الحالي"],
        [
            ["الاسم", "باتشاتا ليدي ستايل للمبتدئات"],
            ["المستوى", "مبتدئات — بدون حاجة لخبرة مسبقة"],
            ["عدد الدروس", "10 دروس مسجّلة"],
            ["مدة الوصول", "12 شهراً من تاريخ تفعيل الصلاحية"],
            ["طريقة المشاهدة", "بث داخل الموقع — دون تنزيل الملف"],
            ["السعر المعروض", "335 شيكل / 110 دولار"],
        ],
    )
    h3(doc, "الدروس العشرة")
    simple_table(
        doc,
        ["الدرس", "العنوان"],
        [
            ["1", "ابني أساسك"],
            ["2", "تقنيات حركة الأكتاف، اليدين، الأصابع والستايل"],
            ["3", "اربطي الحركة"],
            ["4", "تعرّفي على حركة خصرك"],
            ["5", "Footwork"],
            ["6", "ارجعي للجذور"],
            ["7", "التنسيق بين الجزء العلوي والسفلي من الجسم"],
            ["8", "الموجات، والتعبير من خلال الجسد"],
            ["9", "دمج حركات وخلق رقصة جديدة"],
            ["10", "جوهرة الكورس — تحركي بالحياة بطريقة مختلفة"],
        ],
    )
    h2(doc, "كيف تصل الطالبة إلى المحتوى")
    body(doc, "بعد حصولها على الصلاحية:")
    bullets(
        doc,
        [
            "تسجّل دخولها.",
            "تفتح «مكتبتي».",
            "تدخل الكورس ثم الدرس.",
            "يشغّل الموقع الفيديو داخل صفحة الدرس لطالبة تملك وصولاً سارياً فقط.",
        ],
    )
    body(
        doc,
        "الفيديوهات لا تُعرض للزائرة العامة، ولا تُفتح برابط عام. المشاهدة مربوطة بالحساب وبالصلاحية، والرابط الذي يصل للمشغّل مؤقت ومحدود زمنياً. هذا يحمي المحتوى من المشاركة العشوائية، دون الادعاء بأن الفيديو محصّن بالكامل من التصوير أو من أي نسخ خارج الشاشة.",
    )
    h2(doc, "الكورسات القادمة")
    body(
        doc,
        "يظهر على الموقع كورسان بعنوان Coming Soon، للتعريف لا للبيع:",
    )
    bullets(
        doc,
        [
            "Esa Mujer Combination",
            "Son de Amores Combination",
        ],
    )
    body(
        doc,
        "هذان البرنامجان ليسا منتجين جاهزين للشراء، ولا يملكان دروساً مفتوحة للطالبات. ظهورهما للتشويق والإعلان عن المرحلة التالية فقط.",
    )

    # 05 Other services
    section_kicker(doc, "05", "THE STUDIO")
    h1(doc, "البرامج والخدمات الأخرى")
    h2(doc, "البرامج الحضورية")
    body(
        doc,
        "صفحة الدورات الوجاهية تعرض برامجك في الناصرة وحيفا: ليدي ستايل خصوصي، ورشة لصديقتين، دورة المبتدئات في حيفا، ورش الشركات، ودروس وورش ودورات الأزواج. الحجز من هذه الصفحة يتم بالتواصل المباشر عبر صفحة التواصل أو البريد، وليس عبر دفع إلكتروني داخل الصفحة.",
    )
    h2(doc, "التدريب الخاص أونلاين")
    body(
        doc,
        "صفحة التدريب الخاص تستقبل طلبات جدية عبر استمارة تصل إلى لوحة الإدارة. الزائرة تختار رزمة، تترك اسمها وبريدها ورقم واتساب، ثم تنتظرين ردّكِ لتأكيد الموعد والتفاصيل. لا تظهر أسعار داخل الاستمارة، ولا يتم الدفع من هذه الصفحة.",
    )
    bullets(
        doc,
        [
            "درس ليدي ستايل — درس واحد.",
            "رزمة 5 دروس.",
            "رزمة 10 دروس.",
            "ورشة لصديقتين.",
        ],
    )
    h2(doc, "التنمية الذاتية")
    body(
        doc,
        "صفحة التنمية الذاتية تعرض مسار 12 لقاءً، مع لقاء تعارف مجاني. إرسال الاستمارة يفتح رسالة بريد إلى عنوان الدعم الظاهر على الموقع، ولا يُنشئ طلباً داخل لوحة الإدارة تلقائياً.",
    )
    h2(doc, "الهدايا")
    body(
        doc,
        "الموقع يعرّف بفكرة إهداء درس خاص أو كورس حضوري أو كورس أونلاين. الشراء الذاتي الكامل للهدية عبر البطاقة غير مفعّل تجارياً بعد. حتى إطلاق هذا المسار، ترتيب الهدية يتم بالتواصل معكِ. أما صفحة استرداد الهدية ونظام فتح الهدية عبر رابط خاص فهما جاهزان في المنصة عند تفعيل الإصدار.",
    )
    h2(doc, "العضوية")
    body(
        doc,
        "العضوية ظاهرة في الموقع كفكرة قادمة. ليست منتجاً يمكن الاشتراك فيه اليوم.",
    )
    h2(doc, "التواصل")
    body(
        doc,
        "صفحة التواصل ليست نموذجاً إلكترونياً. هي رسالة مباشرة إلى بريدكِ وبريد الدعم، مع رابط إنستغرام. الاستفسارات العامة تصل عبر البريد الذي تردين عليه بنفسك.",
    )

    # 06 Admin
    section_kicker(doc, "06", "THE CONSOLE")
    h1(doc, "لوحة الإدارة وتوزيع المسؤوليات")
    body(
        doc,
        "تم تصميم الموقع ليجمع بين سهولة الإدارة اليومية وحرية الإبداع في التصميم. لذلك لوحة التحكم ليست قالباً تبنين منه كل صفحة جديدة، بل غرفة عمليات تشغّلين منها المشروع بعد الإطلاق.",
    )
    callout(
        doc,
        "المبدأ المتفق عليه",
        "لوحة التحكم لإدارة وتشغيل الأعمال اليومية. بناء الصفحات الجديدة، والأقسام الجديدة، والكورسات والدروس المسجّلة الجديدة، يتولاه المطوّر — حتى يبقى لكل برنامج شكله وتجربته الخاصة، لا قالب واحد يقيّد الإبداع.",
    )

    h2(doc, "ما تتولين إدارته بنفسك")
    bullets(
        doc,
        [
            "متابعة الطالبات والمستخدمات.",
            "مراجعة الطلبات ومتابعة حالتها.",
            "متابعة عمليات التسجيل والوصول للكورسات.",
            "الموافقة على طلبات التدريب الخاص أو رفضها ومتابعة التنسيق.",
            "إيقاف حساب عند الحاجة، أو إعادة تفعيله.",
            "متابعة الإشعارات والبيانات التي تتيحها لوحة التحكم.",
        ],
    )
    h2(doc, "ما يتولاه المطوّر")
    body(
        doc,
        "إضافة أقسام جديدة للموقع، أو إنشاء صفحات جديدة، أو إضافة دروس مسجّلة وكورسات جديدة، يكون تنفيذها من طرف المطوّر، كما تم الاتفاق عليه.",
    )
    body(
        doc,
        "الهدف الحفاظ على حرية الإبداع في تصميم الموقع وتطويره؛ بحيث لا نكون مقيدين بقوالب أو تنسيقات ثابتة، ونستطيع ابتكار تجارب جديدة، وتخصيص طريقة عرض كل كورس أو قسم أو منتج بما يناسب محتواه والمرحلة التسويقية.",
    )
    body(doc, "هذا الأسلوب يمنح مرونة أكبر في:")
    bullets(
        doc,
        [
            "ابتكار تصاميم وأقسام جديدة.",
            "إبراز كورس أو منتج بطريقة مختلفة عن غيره.",
            "تطوير تجربة الزائرات والطالبات باستمرار.",
            "إجراء تغييرات إبداعية وتسويقية دون التقيد بنظام تصميم موحّد لكل الصفحات.",
        ],
    )

    h2(doc, "ماذا تجدين في لوحة التحكم")
    body(
        doc,
        "تدخلين لوحة الإدارة من مسار خاص بالإدارة على الموقع، بكلمة مرور الإدارة. هذه اللوحة بالعربية، ويمكن تبديل واجهتها إلى الإنجليزية.",
    )

    h3(doc, "نظرة عامة")
    body(
        doc,
        "شاشة أولى تعطيكِ صورة سريعة عن النشاط: الطالبات، الطلبات، والتنبيهات الأحدث. تستخدمينها في بداية اليوم لمعرفة إن كان هناك طلب جديد يحتاج ردّكِ.",
    )

    h3(doc, "الطالبات وصلاحيات الوصول")
    body(
        doc,
        "هنا تبحثين عن طالبة، تفتحين ملفها، وتعرفين هل حسابها نشط أم موقوف، وهل تملك صلاحية كورس معيّن.",
    )
    body(doc, "متى تحتاجينها: طالبة اشترت أو حوّلت ولم يظهر الكورس في مكتبتها، أو طالبة تحتاج تمديد فترة الوصول، أو حالة تريدين إيقاف حسابها.")
    body(
        doc,
        "ما تستطيعين فعله بنفسك: منح صلاحية الوصول يدوياً، إلغاؤها، تمديد تاريخ الانتهاء، وإيقاف الحساب أو إعادة تفعيله. لا تُنشئين من هنا صفحة كورس جديدة على الموقع.",
    )

    h3(doc, "الطلبات والمدفوعات")
    body(
        doc,
        "تعرض الطلبات الرقمية وحالة الدفع كما سجّلها النظام. هذه الشاشة للمراجعة والمتابعة، وليست لتعديل المبالغ أو إنشاء فاتورة يدوية.",
    )
    body(doc, "متى تحتاجينها: للتأكد أن طلباً وصل، أو أن صلاحية فُتحت بعد الدفع، أو لفهم سبب توقّف طلب.")

    h3(doc, "إدارة الخدمات والطلبات")
    body(
        doc,
        "هنا تصل طلبات التدريب الخاص الأونلاين المرسلة من استمارة الموقع. تقرئين التفاصيل، تتواصلين مع الطالبة عبر واتساب أو البريد، ثم تؤشرين الطلب كمقبول أو مرفوض حسب تنسيقكِ.",
    )
    body(doc, "متى تحتاجينها: كلما وصلت استمارة درس خاص أو رزمة أو ورشة لصديقتين.")

    h3(doc, "الكورسات والدروس")
    body(
        doc,
        "تظهر لكِ بيانات الكورس الحالي ودروسه لمتابعة الجاهزية وحالة الفيديو. التعديل التشغيلي البسيط متاح للمراجعة. أما إطلاق كورس جديد بتجربة خاصة وصفحة مصممة له، فيتم مع المطوّر حتى تبقى حرية التصميم كاملة.",
    )

    h3(doc, "الهدايا والكوبونات")
    body(
        doc,
        "تتابعين قسائم الهدايا إن وُجدت، ويمكنكِ تفعيل كوبون موجود أو إيقافه. إنشاء كوبون جديد أو منتج هدية جديد يتم بالتنسيق مع المطوّر.",
    )

    h3(doc, "الإشعارات والإعدادات")
    body(
        doc,
        "شاشة الإشعارات تعرض الرسائل التي حاول النظام إرسالها، حتى تعرفين إن كانت رسالة تأكيد لم تُرسل. شاشة الإعدادات تعرض حالة الربط مع الخدمات الخارجية دون إظهار أي مفاتيح سرية.",
    )

    h3(doc, "ما الذي لا تُديرينه من اللوحة")
    bullets(
        doc,
        [
            "نصوص الصفحة الرئيسية وبقية صفحات العرض العامة.",
            "تصميم الأقسام الجديدة وتجربة كل كورس على حدة.",
            "إعدادات النطاق والاستضافة والبريد المرسل من الخادم.",
            "فتح البيع بالبطاقة قبل اكتمال ربط بوابة الدفع.",
        ],
    )

    # 07 Orders
    section_kicker(doc, "07", "ORDERS")
    h1(doc, "الطلبات والشراء")
    h2(doc, "دورة الطلب الرقمي")
    body(doc, "عندما يُفعَّل المسار التجاري للكورس، تكون الدورة كالتالي:")
    bullets(
        doc,
        [
            "تختار الزائرة الكورس وتدخل صفحة الطلب.",
            "تنشئ حساباً أو تسجّل دخولها.",
            "تؤكد الطلب. إن كانت بوابة الدفع مفعّلة، تُستكمل عملية الدفع على صفحة الدفع المعتمدة.",
            "بعد التحقق من الدفع يفتح النظام صلاحية الكورس تلقائياً.",
            "تظهر الدورة في «مكتبتي»، وتستطيع المشاهدة فوراً.",
        ],
    )
    h2(doc, "حالات الطلب كما يفهمها النظام")
    simple_table(
        doc,
        ["الحالة", "معناها ببساطة"],
        [
            ["قيد الانتظار", "الطلب أُنشئ ولم يُحسم بعد"],
            ["مؤكد", "الطلب اكتمل بعد التحقق"],
            ["ملغى", "الطلب لم يُستكمل"],
            ["منتهٍ", "انتهت مهلة الطلب دون إتمام"],
        ],
    )
    h2(doc, "ما هو جاهز اليوم وما يزال يحتاج تفعيلًا")
    body(
        doc,
        "نظام الطلبات، وربطه بالمكتبة، ومنح الصلاحية بعد التحقق، موجود في المنصة. الدفع بالبطاقة عبر بوابة الدفع المعتمدة جاهز تقنياً، ويحتاج إلى إكمال إعداد التاجر وربط الحساب قبل أن تعتمد الزائرة على البطاقة داخل الموقع.",
    )
    body(
        doc,
        "حتى اكتمال هذا الربط، المسار العملي هو: تستلمين التحويل أو الاتفاق خارج صفحة الدفع، ثم تمنحين الصلاحية من شاشة الطالبات. يمكن أيضاً استخدام كوبون مخوّل لفتح الوصول دون بطاقة، إن وُجد كوبون مفعّل.",
    )
    callout(
        doc,
        "مهم",
        "لا يُعلن الموقع عن شراء بالبطاقة كخدمة مفتوحة للزائرات قبل تفعيل بوابة الدفع وإطلاق الكورس للبيع. قبل ذلك، البيع يتم بتنسيقكِ، والتفعيل من لوحة الإدارة.",
    )

    # 08 Email
    section_kicker(doc, "08", "MESSAGES")
    h1(doc, "البريد الإلكتروني والإشعارات")
    h2(doc, "فرق مهم بين نوعين من البريد")
    simple_table(
        doc,
        ["النوع", "وظيفته"],
        [
            [
                "بريد الإرسال الآلي",
                "يرسل إشعارات النظام مثل تأكيد الطلب أو وصول طلب تدريب خاص. هذا الإرسال يحتاج إعداد خدمة الإرسال قبل الاعتماد عليه.",
            ],
            [
                "بريد الاستقبال والرد",
                "عناوينكِ الظاهرة على الموقع للرسائل الحقيقية. تردين عليها بنفسك من صندوق بريدكِ.",
            ],
        ],
    )
    body(
        doc,
        "العناوين المعتمدة على الموقع: بريدكِ الشخصي للتواصل الإنساني، وبريد الدعم الظاهر للمسائل التشغيلية. صندوق البريد نفسه يُستضاف بشكل مستقل عن خدمة الإرسال الآلي.",
    )
    h2(doc, "الرسائل التي يدعمها النظام")
    body(doc, "بعد اكتمال إعداد الإرسال، يستطيع النظام تجهيز رسائل من نوع:")
    bullets(
        doc,
        [
            "تأكيد الطلب والدفع.",
            "إشعار بفتح صلاحية الكورس.",
            "إشعار باستلام طلب تدريب خاص، والموافقة أو الاعتذار.",
            "رسائل مسار الهدية عند تفعيل هذا المسار.",
        ],
    )
    body(
        doc,
        "رسائل تأكيد البريد عند إنشاء الحساب، واستعادة كلمة المرور عبر البريد، ليست جاهزة بعد كقوالب مكتملة. حتى تُستكمل، تعتمد الطالبة على كلمة المرور التي أنشأتها، ويمكنكِ مساعدتها يدوياً عند الحاجة.",
    )
    callout(
        doc,
        "صدق الإرسال",
        "وجود الرسالة في النظام لا يعني أنها تصل اليوم إلى صندوق الوارد. الإرسال الفعلي يعمل فقط بعد إعداد خدمة البريد وتشغيلها على بيئة الإطلاق. قبل ذلك، لا تعتمدين على الإيميل الآلي كقناة وحيدة مع الطالبة.",
    )

    # 09 Deliverables
    section_kicker(doc, "09", "HANDOVER")
    h1(doc, "ماذا ستستلمين بعد الإطلاق؟")
    body(doc, "قائمة التسليم التالية مبنية على ما هو موجود فعلاً في المشروع، مع تمييز ما يكتمل مع الإطلاق.")

    h2(doc, "يُسلَّم مع الإطلاق")
    simple_table(
        doc,
        ["البند", "ما الذي يتضمنه"],
        [
            ["الموقع الإلكتروني المنشور", "عنوان المشروع على النطاق المعتمد، بنسختيه العربية والإنجليزية"],
            ["تجربة الزائرة", "الصفحات العامة، القصص، البرامج، الكورس الرقمي، التواصل"],
            ["نظام الحسابات", "إنشاء حساب، تسجيل الدخول، الملف الشخصي، تسجيل الخروج"],
            ["المكتبة الشخصية", "عرض الكورسات المصرَّح بها ومتابعة التقدّم"],
            ["مشغّل الدروس", "مشاهدة الدروس العشرة داخل الموقع لمن تملك صلاحية سارية"],
            ["لوحة الإدارة", "تشغيل يومي: طالبات، طلبات، صلاحيات، تدريب خاص"],
            ["حساب الإدارة الرئيسي", "يُسلَّم لكِ بشكل منفصل وآمن، وليس داخل هذه الوثيقة"],
            ["ملفات المشروع والكود", "النسخة المصدرية والمستودع وصلاحية الوصول المتفق عليها"],
            ["جلسة شرح", "تدريب عملي على استخدام لوحة الإدارة والمتابعة اليومية"],
        ],
    )

    h2(doc, "يُستكمل قبل الاعتماد التجاري الكامل")
    simple_table(
        doc,
        ["البند", "لماذا ينتظر"],
        [
            ["الدفع بالبطاقة داخل الموقع", "يحتاج ربط بوابة الدفع المعتمدة وحساب التاجر"],
            ["تسجيل الدخول عبر Google", "يحتاج إكمال إعداد حساب Google للموقع"],
            ["الإرسال الآلي للبريد", "يحتاج تفعيل خدمة الإرسال وصناديق البريد على النطاق"],
            ["إطلاق الكورس للبيع الذاتي", "يتم بعد قراركِ واستكمال إعداد الدفع والصلاحيات"],
            ["شراء الهدية ذاتياً من الموقع", "المسار التقني موجود، والتفعيل التجاري لاحق"],
        ],
    )
    body(
        doc,
        "إعدادات النطاق والاستضافة تُسلَّم ضمن الإطلاق التقني. أي مفاتيح أو كلمات مرور تُسلَّم في قناة خاصة، ولا تُكتب في هذا الدليل.",
    )

    # 10 After launch
    section_kicker(doc, "10", "AFTER LAUNCH")
    h1(doc, "ما الذي تحتاجين معرفته بعد الإطلاق؟")
    h2(doc, "كيف تدخلين إلى لوحة الإدارة")
    bullets(
        doc,
        [
            "تدخلين من رابط الإدارة الذي يُسلَّم لكِ عند الإطلاق.",
            "تكتبين كلمة مرور الإدارة.",
            "تعملين من جهازكِ الخاص، ثم تسجّلين الخروج عند الانتهاء.",
        ],
    )
    h2(doc, "كيف تضيفين كورساً جديداً أو درساً مسجّلاً")
    body(
        doc,
        "لا تضيفين كورساً رقمياً جديداً بنفسك من اللوحة. ترسلين الفكرة أو المادة إلى المطوّر: اسم البرنامج، جمهوره، عدد الدروس، ونبرة العرض المطلوبة. يُبنى له تصميمه وصفحته وتجربة مشاهدته بما يناسب مرحلته التسويقية، ثم يظهر في الموقع والمكتبة عند جاهزيته.",
    )
    h2(doc, "كيف تتابعين الطلبات")
    bullets(
        doc,
        [
            "طلبات التدريب الخاص: من «إدارة الخدمات والطلبات». تقرئين الاستمارة وتردين على صاحبتها.",
            "طلبات الكورس الرقمي: من «الطلبات والمدفوعات»، ثم تتأكدين أن الصلاحية ظهرت عند الطالبة.",
            "استفسارات الصفحات الحضورية والتنمية الذاتية: تصل عبر البريد، وتردين عليها من صندوق بريدكِ.",
        ],
    )
    h2(doc, "كيف تتعاملين مع طالبة تواجه مشكلة")
    bullets(
        doc,
        [
            "تطلبين بريد الحساب الذي تستخدمه.",
            "تبحثين عنها في شاشة الطالبات.",
            "إن كان الحساب موقوفاً، تعيدين تفعيله بعد التأكد.",
            "إن كان الحساب موجوداً ولا يظهر الكورس، تتحققين من صلاحية الوصول وتمنحينها إن كان ذلك مستحقاً.",
            "إن كانت المشكلة في المشاهدة رغم وجود الصلاحية، تحوّلينها إلى المطوّر مع اسم الطالبة ووصف ما تراه.",
        ],
    )
    h2(doc, "حماية صلاحياتكِ")
    bullets(
        doc,
        [
            "احتفظي ببيانات الدخول في مكان خاص بكِ فقط.",
            "لا تشاركي صلاحية الإدارة مع أي شخص غير موثوق.",
            "لا ترسلي كلمة المرور عبر محادثة عامة أو منشور.",
            "إذا شككتِ أن أحداً دخل لوحة الإدارة دونكِ، غيّري كلمة المرور فوراً وأبلغي المطوّر.",
        ],
    )
    h2(doc, "متى تحتاجين إلى المطوّر؟")
    bullets(
        doc,
        [
            "إضافة كورس أو درس أو صفحة أو قسم جديد.",
            "تغيير تصميم أو تجربة عرض برنامج معيّن.",
            "خلل في الدخول أو المشاهدة أو الطلبات لا يُحل من اللوحة.",
            "ربط أو تعديل خدمة خارجية: دفع، بريد آلي، نطاق، أو دخول Google.",
            "إطلاق بيع ذاتي أو مسار هدايا تجاري بعد قراركِ.",
        ],
    )

    # 11 Support
    section_kicker(doc, "11", "CARE")
    h1(doc, "الصيانة والدعم والتطوير")
    simple_table(
        doc,
        ["النوع", "ماذا يعني لكِ"],
        [
            [
                "الاستخدام اليومي",
                "متابعة الطالبات والطلبات والصلاحيات والرد على الاستفسارات من اللوحة والبريد.",
            ],
            [
                "تعديل المحتوى التشغيلي",
                "ما تتيحه اللوحة: حالة طلب، صلاحية وصول، إيقاف حساب. نصوص الصفحات العامة ليست ضمن هذا المستوى.",
            ],
            [
                "الدعم الفني",
                "عند تعذّر الدخول، أو توقف المشاهدة، أو خلل ظاهر للزائرات. يتم عبر التواصل مع المطوّر ووصف ما حدث.",
            ],
            [
                "إضافة ميزة جديدة",
                "عمل تطوير مستقل: يُناقش نطاقه وتوقيته وتكلفته قبل التنفيذ. لا يُعد جزءاً تلقائياً من الإطلاق.",
            ],
        ],
    )
    callout(
        doc,
        "حدود هذا الدليل",
        "هذه الوثيقة لا تحدّد مدة دعم مجاني ولا زمن استجابة. أي اتفاق على الصيانة أو الدعم يُثبت في عقد أو رسالة مستقلة بينكِ وبين المطوّر.",
    )

    # 12 Future
    section_kicker(doc, "12", "NEXT")
    h1(doc, "آفاق مستقبلية")
    body(
        doc,
        "ما يلي فرص تطوير، لا ميزات مسلَّمة مع الإطلاق:",
    )
    bullets(
        doc,
        [
            "تفعيل بوابة الدفع داخل الموقع بشكل كامل ومستمر.",
            "أتمتة أكبر لمسار الهدايا والكوبونات والتأكيدات.",
            "استكمال رسائل تأكيد الحساب واستعادة كلمة المرور.",
            "إضافة كورسات رقمية جديدة بتجربة مصممة لكل برنامج.",
            "تطوير أدوات التسويق والمتابعة وفق نمو الأكاديمية.",
            "تحسين تجربة الطالبات بناءً على الاستخدام الحقيقي بعد الإطلاق.",
        ],
    )
    body(
        doc,
        "كل بند من هذه البنود يُفتح كمرحلة مستقلة عندما تقررين أن المشروع جاهز لها.",
    )

    # 13 Contact
    section_kicker(doc, "13", "CONTACT")
    h1(doc, "التواصل")
    para(doc, "SEHAM LATINO", size=18, color=WINE, font=FONT_LATIN, rtl=False, align="center", space_after=6)
    para(doc, "دليل الموقع والاستلام", size=14, color=OXBLOOD, font=FONT_TITLE, align="center", space_after=16)

    table = doc.add_table(rows=4, cols=2)
    set_table_rtl(table)
    set_table_width(table, 16.6)
    hide_table_borders(table)
    rows = [
        ("المشروع", "سهام لاتينو"),
        ("نوع الوثيقة", "دليل استلام موجّه لصاحبة المشروع"),
        ("التاريخ", "ديسمبر 2026"),
        ("الإصدار", "1.0"),
    ]
    for i, (k, v) in enumerate(rows):
        prevent_row_split(table.rows[i])
        left, right = table.rows[i].cells
        shade_cell(left, IVORY_DEEP if i % 2 == 0 else IVORY)
        shade_cell(right, IVORY_DEEP if i % 2 == 0 else IVORY)
        set_cell_margins(left, 90, 90, 120, 120)
        set_cell_margins(right, 90, 90, 120, 120)
        left.text = ""
        right.text = ""
        p = left.paragraphs[0]
        set_paragraph_rtl(p, "right")
        p.paragraph_format.space_after = Pt(0)
        add_run(p, k, size=11, color=MUTED, bold=True)
        p2 = right.paragraphs[0]
        set_paragraph_rtl(p2, "right")
        p2.paragraph_format.space_after = Pt(0)
        add_run(p2, v, size=12, color=INK)

    after = doc.add_paragraph()
    after.paragraph_format.space_before = Pt(16)
    add_run(after, "", size=4, color=INK)

    callout(
        doc,
        "مساحة بيانات الدعم",
        "تُستكمل هنا عند التسليم النهائي: اسم المطوّر، قناة التواصل المعتمدة للدعم الفني، ورابط لوحة الإدارة. لا تُدرج كلمات المرور في هذه الصفحة.",
    )

    para(
        doc,
        "Dance  ·  Love  ·  Grow",
        size=11,
        color=GOLD,
        font=FONT_LATIN,
        rtl=False,
        align="center",
        space_before=18,
        space_after=4,
    )
    para(
        doc,
        "أُعدّت هذه الوثيقة لسهام عطاالله، صاحبة Seham Latino.",
        size=11,
        color=MUTED,
        align="center",
        space_after=0,
    )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    doc.save(str(OUT_FILE))
    print(f"Wrote {OUT_FILE}")


if __name__ == "__main__":
    build()
