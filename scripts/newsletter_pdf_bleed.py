"""Create two exact 216 x 154 mm pages from the validated A5 vector PDF.
Extend the white background and the forest-green/gold footer into the 3 mm bleed.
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
    gold=(200/255,150/255,46/255)
    forest=(11/255,70/255,40/255)
    content=f"q 1 1 1 rg 0 0 {W:.6f} {H:.6f} re f "
    content+=f"{gold[0]:.6f} {gold[1]:.6f} {gold[2]:.6f} rg 0 0 m {W:.6f} 0 l {W:.6f} {pt(13):.6f} l 0 {pt(11):.6f} l h f "
    content+=f"{forest[0]:.6f} {forest[1]:.6f} {forest[2]:.6f} rg 0 0 {W:.6f} {pt(10):.6f} re f Q"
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
