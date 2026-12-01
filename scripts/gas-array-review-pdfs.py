"""Build and render Rev C review/manufacturing/BOM PDFs for visual inspection."""
from pathlib import Path
import csv,re
from xml.sax.saxutils import escape
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Table,TableStyle,KeepTogether,Preformatted
from reportlab.lib.styles import getSampleStyleSheet,ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4,landscape
import pymupdf as fitz
root=Path(__file__).resolve().parents[1]/'designs/gas-array-fan'
out=root/'reports/deep-review/pdf-preview';out.mkdir(parents=True,exist_ok=True)
styles=getSampleStyleSheet()
styles.add(ParagraphStyle(name='BodyReview',fontName='Helvetica',fontSize=10,leading=14,spaceAfter=9,splitLongWords=True))
styles.add(ParagraphStyle(name='SectionReview',parent=styles['Heading2'],fontSize=11,leading=15,spaceBefore=13,spaceAfter=7,textColor=colors.HexColor('#175462'),keepWithNext=True))
styles.add(ParagraphStyle(name='CellReview',fontName='Helvetica',fontSize=8,leading=11,splitLongWords=True))
def footer(canvas,doc):
 canvas.saveState();canvas.setStrokeColor(colors.HexColor('#ccd7db'));canvas.line(38,37,doc.pagesize[0]-38,37)
 canvas.setFont('Helvetica',8);canvas.setFillColor(colors.HexColor('#52636b'))
 canvas.drawString(38,25,'Gas Array Rev C | Prototype - physical validation pending | 30 Nov 2026')
 canvas.drawRightString(doc.pagesize[0]-38,25,str(doc.page));canvas.restoreState()
def textpdf(name):
 text=(root/(name+'.txt')).read_text();blocks=text.strip().split('\n\n');story=[]
 for i,b in enumerate(blocks):
  lines=b.splitlines()
  if i==0:
   story.append(Paragraph(escape(lines[0]),styles['Title']))
   if len(lines)>1:story.append(Paragraph('<br/>'.join(map(escape,lines[1:])),styles['BodyReview']))
   continue
  if re.fullmatch(r'[A-Z0-9][A-Z0-9 ,/-]+',lines[0]) and len(lines[0])<80:
   story.append(Paragraph(escape(lines.pop(0)),styles['SectionReview']))
  if not lines:continue
  if any(l.startswith('  from fan') for l in lines):
   first=next(i for i,l in enumerate(lines) if l.startswith('  from fan'))
   last=first
   while last<len(lines) and lines[last].startswith('  '):last+=1
   story.append(Paragraph(escape(' '.join(lines[:first])),styles['BodyReview']))
   story.append(Preformatted('\n'.join(l[2:] for l in lines[first:last]),styles['Code']))
   story.append(Paragraph(escape(' '.join(lines[last:])),styles['BodyReview']))
   continue
  # Preserve ordered acceptance steps and code examples while flowing prose.
  chunks=re.split(r'\n(?=\d+\. )','\n'.join(lines))
  for chunk in chunks:
   if 'https://' in chunk:
    txt='<br/>'.join(escape(l) for l in chunk.splitlines())
   elif chunk.lstrip().startswith(('from fan','fan =','import bringup')):
    txt='<br/>'.join(escape(l) for l in chunk.splitlines())
   else:txt=escape(' '.join(l.strip() for l in chunk.splitlines()))
   story.append(Paragraph(txt,styles['BodyReview']))
 doc=SimpleDocTemplate(str(root/(name+'.pdf')),pagesize=A4,leftMargin=40,rightMargin=40,topMargin=38,bottomMargin=49,title='Gas Array Rev C - '+name,author='Gas Array project')
 doc.build(story,onFirstPage=footer,onLaterPages=footer)
for n in ['MANUFACTURING','DEEP-REVIEW']:textpdf(n)
bom=list(csv.DictReader((root/'fabrication/purchasing-bom.csv').open(encoding='utf-8-sig')))
data=[[Paragraph(escape(h),styles['CellReview']) for h in ['References','Qty','Value / Manufacturer','Exact manufacturer part number','Specification']]]
for r in bom:
 data.append([Paragraph(escape(t),styles['CellReview']) for t in [r['References'],r['Quantity'],r['Value']+' / '+r['Manufacturer'],r['MPN'],r['Specification']]])
table=Table(data,colWidths=[112,26,135,180,309],repeatRows=1,hAlign='LEFT')
table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#dcebef')),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#f1f5f6')]),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),6),('RIGHTPADDING',(0,0),(-1,-1),6),('TOPPADDING',(0,0),(-1,-1),6),('BOTTOMPADDING',(0,0),(-1,-1),6),('LINEBELOW',(0,0),(-1,0),.7,colors.HexColor('#7c9aa5'))]))
story=[Paragraph('Gas Array Rev C - Purchasing BOM',styles['Title']),Paragraph('25 exact MPNs | 53 placed parts per board | No substitutions without engineering review. The CSV contains primary datasheet links. J3, JP1, test pads and holes are bare PCB features; fan, cables and screws are excluded.',styles['BodyReview']),table]
SimpleDocTemplate(str(root/'fabrication/purchasing-bom.pdf'),pagesize=landscape(A4),leftMargin=40,rightMargin=40,topMargin=30,bottomMargin=50,title='Gas Array Rev C purchasing BOM').build(story,onFirstPage=footer,onLaterPages=footer)
# Render every document page. Native drawings also get convenient top-level previews.
for p in [root/'MANUFACTURING.pdf',root/'DEEP-REVIEW.pdf',root/'fabrication/purchasing-bom.pdf',root/'reports/schematic.pdf',root/'fabrication/assembly-top.pdf',root/'fabrication/assembly-bottom.pdf']:
 d=fitz.open(p)
 for i,page in enumerate(d):
  scale=1.4 if page.rect.width<900 else 1.5
  dest=out/(p.stem+'-'+str(i+1)+'.png');page.get_pixmap(matrix=fitz.Matrix(scale,scale),alpha=False).save(dest)
  if p.stem in ['schematic','assembly-top','assembly-bottom'] and i==0:page.get_pixmap(matrix=fitz.Matrix(scale,scale),alpha=False).save(root/'reports'/(p.stem+'.png'))
 print(p.name,len(d),'pages')
for p in (root/'reports/deep-review/final/drawings').glob('*.svg'):
 d=fitz.open(p);pdf=fitz.open('pdf',d.convert_to_pdf());pdf[0].get_pixmap(matrix=fitz.Matrix(12,12)).save(p.with_suffix('.png'))
