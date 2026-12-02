import unittest
from comprensione import analyze, prepare_study, digest, hook, lcs
ROWS=[["magma","magma magmi","greco","μαγ- + -μα","impasto"],["labile","labile labili","latino","lab- + -ilis","che può scivolare"]]
SHEETS={"magma":{"fenomeni":[{"materia":"Geopedologia","causa":"fusione"}]},"labile":{"fenomeni":[{"materia":"Statica","causa":"vincoli inefficaci"}]}}
class TestComprensione(unittest.TestCase):
    def test_integrita(self):
        s="Il MAGMA si raffredda. 🪨\n\nIl magma."
        a=analyze(s,"Geopedologia",ROWS,SHEETS)
        self.assertEqual(a["source"],s)
        self.assertTrue(a["integrity"])
        self.assertEqual(a["annotations"],2)
        self.assertEqual(a["words"][0]["forms"],["MAGMA","magma"])
    def test_contesto(self):
        a=analyze("Trave labile.","Progettazione / Statica",ROWS,SHEETS)
        self.assertEqual(a["phenomena"][0]["lemma"],"labile")
        self.assertEqual(a["phenomena"][0]["estratto"],"Trave labile.")
    def test_lacune(self):
        a=analyze("magma xyz","Statica",ROWS,SHEETS)
        self.assertEqual(a["missing"],["magma"])
        self.assertEqual(a["unknown"],["xyz"])
        self.assertEqual(a["phenomena"],[])
    def test_pipeline(self):
        src="# Rocce\n  Il magma è fuso.  \n## Processo\nIl magma produce rocce.\nMisura: -12,5 kN.\nxyz"
        a=analyze(src,"Geopedologia",ROWS,SHEETS)
        s=prepare_study(src,a)
        self.assertEqual(s["sha256"],digest(src))
        self.assertTrue(all(src[b["start"]:b["end"]]==b["text"] and digest(b["text"])==b["sha256"] for b in s["blocks"]))
        self.assertEqual(s["summary"],sorted(s["summary"]))
        self.assertEqual(s["numbers"][0]["text"],"-12,5")
        self.assertEqual(s["numbers"][0]["groups"],["t/d","n","l"])
        self.assertIn("xyz",s["unknown"])
        self.assertEqual(s["status"],"da validare")
        self.assertEqual(lcs("locus","locusta"),"locus")
        self.assertEqual(hook("magma")["hook"],"mago")
    def test_no_invented_structure(self):
        src="Prima frase.\nSeconda frase."
        s=prepare_study(src,analyze(src,"Italiano",ROWS,SHEETS))
        self.assertEqual([x["depth"] for x in s["outline"]],[0,0])
        self.assertEqual(s["summary"],[0,1])
if __name__=="__main__":
    unittest.main()
