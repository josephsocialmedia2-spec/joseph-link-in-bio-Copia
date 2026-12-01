import unittest
from comprensione import analyze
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
if __name__=="__main__":
    unittest.main()
