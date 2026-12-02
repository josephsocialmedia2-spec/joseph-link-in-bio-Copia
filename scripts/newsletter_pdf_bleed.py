"""Mark trim and bleed boxes for a two-page A5 landscape brochure."""
import sys
from pypdf import PdfReader, PdfWriter
from pypdf.generic import RectangleObject
reader=PdfReader(sys.argv[1])
assert len(reader.pages)==2, "Il PDF tipografico deve avere due pagine"
writer=PdfWriter()
pt=lambda mm:mm*72/25.4
for page in reader.pages:
    w,h=float(page.mediabox.width),float(page.mediabox.height)
    assert abs(w-pt(216))<2 and abs(h-pt(154))<2,(w,h)
    page.bleedbox=RectangleObject([0,0,w,h])
    page.trimbox=RectangleObject([(w-pt(210))/2,(h-pt(148))/2,(w+pt(210))/2,(h+pt(148))/2])
    writer.add_page(page)
with open(sys.argv[2],"wb") as f: writer.write(f)
print("PDF con TrimBox A5 orizzontale e BleedBox 216 × 154 mm")
