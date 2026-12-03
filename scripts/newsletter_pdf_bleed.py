"""Create two exact 216 x 154 mm pages from the validated A5 vector PDF.
Extend the white background and the institutional navy/blue footer into the 3 mm bleed.
"""
import sys
from pypdf import PdfReader, PdfWriter, Transformation
from pypdf.generic import RectangleObject, DecodedStreamObject, NameObject

reader=PdfReader(sys.argv[1])
assert len(reader.pages)==2, "Il PDF A5 deve avere due pagine"
writer=PdfWriter()
pt=lambda mm:mm*72/25.4
W,H=pt(216),pt(154)
trim_w,trim_h=pt(210),pt(148)
offset=pt(3)
for source in reader.pages:
    w,h=float(source.mediabox.width),float(source.mediabox.height)
    assert abs(w-trim_w)<2 and abs(h-trim_h)<2,(w,h)
    page=writer.add_blank_page(width=W,height=H)
    # Match the artwork at the outer edges of the original vector wave.
    # Reproduce the same wave paths as the HTML, extending the endpoints
    # horizontally to the outer 3 mm bleed. Coordinates below are in mm.
    blue=(0,114/255,206/255)
    navy=(10/255,54/255,120/255)
    k=pt(1)
    content=f"q 1 1 1 rg 0 0 {W:.6f} {H:.6f} re f Q "
    content+=f"q {k:.10f} 0 0 {-k:.10f} {offset:.10f} {pt(13):.10f} cm "
    content+=f"{blue[0]:.6f} {blue[1]:.6f} {blue[2]:.6f} rg -3 2 m 0 2 l 40 12 70 -1 105 3 c 140 7 170 10 210 0 c 213 0 l 213 13 l -3 13 l h f "
    content+=f"{navy[0]:.6f} {navy[1]:.6f} {navy[2]:.6f} rg -3 3 m 0 3 l 35 13 80 2 105 5 c 130 8 165 12 210 3 c 213 3 l 213 13 l -3 13 l h f Q"
    stream=DecodedStreamObject()
    stream.set_data(content.encode("ascii"))
    page[NameObject("/Contents")]=writer._add_object(stream)
    page.merge_transformed_page(source,Transformation().scale(trim_w/w,trim_h/h).translate(offset,offset),over=True)
    page.mediabox=RectangleObject([0,0,W,H])
    page.bleedbox=RectangleObject([0,0,W,H])
    page.trimbox=RectangleObject([offset,offset,W-offset,H-offset])
    page.cropbox=RectangleObject([0,0,W,H])
with open(sys.argv[2],"wb") as f: writer.write(f)
out=PdfReader(sys.argv[2])
assert len(out.pages)==2
for p in out.pages:
    assert abs(float(p.trimbox.width)-trim_w)<.01 and abs(float(p.trimbox.height)-trim_h)<.01
    assert abs(float(p.mediabox.width)-W)<.01 and abs(float(p.mediabox.height)-H)<.01
print("PDF tipografico: 2 pagine, TrimBox 210 × 148 mm, BleedBox 216 × 154 mm")
