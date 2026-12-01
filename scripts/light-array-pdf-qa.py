from pathlib import Path
import fitz,json
from PIL import Image,ImageOps,ImageDraw
root=Path(__file__).resolve().parents[1]/'designs/light-array';out=root/'reports/pdf-qa-rev-c';out.mkdir(exist_ok=True)
records=[]
for name in ['Deep-review','Verification-summary','Assembly-and-test-guide','assembly-top','assembly-bottom','schematic']:
 doc=fitz.open(root/'fabrication'/(name+'.pdf'));thumbs=[]
 for i,page in enumerate(doc):
  pix=page.get_pixmap(matrix=fitz.Matrix(1.4,1.4),alpha=False);png=out/(name+f'-{i+1}.png');pix.save(png)
  im=Image.open(png);im.thumbnail((595,842));thumb=Image.new('RGB',(615,872),'#dddddd');thumb.paste(im,((615-im.width)//2,20));ImageDraw.Draw(thumb).text((8,854),f'{name} {i+1}',fill='black');thumbs.append(thumb)
  # Flag text blocks outside the media box; visual inspection remains required.
  assert all(b[0]>=-1 and b[1]>=-1 and b[2]<=page.rect.width+1 and b[3]<=page.rect.height+1 for b in page.get_text('blocks'))
 for start in range(0,len(thumbs),4):
  selected=thumbs[start:start+4];sheet=Image.new('RGB',(1230,872*((len(selected)+1)//2)),'white')
  for j,im in enumerate(selected):sheet.paste(im,((j%2)*615,(j//2)*872))
  sheet.save(out/(name+f'-contact-{start//4+1}.png'))
 records.append({'file':name+'.pdf','pages':len(doc),'text_within_page_bounds':True})
(out/'pages.json').write_text(json.dumps(records,indent=2));print(json.dumps(records))
