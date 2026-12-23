from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib import colors

def get_fanam_styles():
    styles = getSampleStyleSheet()
    
    # Primary brand colors
    brand_blue = colors.HexColor("#4F46E5")  # Indigo 600
    text_dark = colors.HexColor("#0F172A")   # Slate 900
    text_muted = colors.HexColor("#64748B")  # Slate 500
    
    styles.add(ParagraphStyle(
        name='WMTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=24,
        leading=28,
        textColor=text_dark,
        spaceAfter=20,
    ))
    
    styles.add(ParagraphStyle(
        name='WMSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=12,
        leading=14,
        textColor=text_muted,
        spaceAfter=30,
    ))

    styles.add(ParagraphStyle(
        name='WMHeading2',
        parent=styles['Heading2'],
        fontName='Helvetica-Bold',
        fontSize=16,
        leading=20,
        textColor=brand_blue,
        spaceBefore=20,
        spaceAfter=10,
    ))

    styles.add(ParagraphStyle(
        name='WMHeading3',
        parent=styles['Heading3'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=16,
        textColor=text_dark,
        spaceBefore=15,
        spaceAfter=8,
    ))

    styles.add(ParagraphStyle(
        name='WMNormal',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=10,
        leading=14,
        textColor=text_dark,
        spaceAfter=6,
    ))

    styles.add(ParagraphStyle(
        name='WMList',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=10,
        leading=14,
        textColor=text_dark,
        leftIndent=20,
        spaceAfter=4,
    ))

    styles.add(ParagraphStyle(
        name='WMAlert',
        parent=styles['Normal'],
        fontName='Helvetica-Oblique',
        fontSize=10,
        leading=14,
        textColor=text_muted,
        spaceAfter=10,
    ))
    
    return styles
