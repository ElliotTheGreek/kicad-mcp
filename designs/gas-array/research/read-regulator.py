import pathlib,json,pymupdf
p=pathlib.Path('designs/gas-array/research')
d=pymupdf.open(p/'ap2112.pdf')
(p/'ap2112.txt').write_text('\n'.join(x.get_text() for x in d),encoding='utf8')
for n in [1,2,7,8]: d[n-1].get_pixmap(matrix=pymupdf.Matrix(1.3,1.3)).save(p/('ap2112-p'+str(n)+'.png'))
