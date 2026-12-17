import json
from html.parser import HTMLParser
from pathlib import Path
import unittest
from build_territorial_drafts import mention_ids
from verified_locations import apply_locations
import copy

ROOT = Path(__file__).resolve().parents[1]

class TownPage(HTMLParser):
    """Inspect the real HTML contract used by the public La Sacra town pages."""
    def __init__(self):
        super().__init__()
        self.bodies=[]
        self.canonicals=[]
        self.links=[]
        self.forms=[]
        self.headings=[]
        self.in_h1=False

    def handle_starttag(self,tag,attrs):
        tag=tag.lower()
        attrs=dict(attrs)
        if tag=="body":
            self.bodies.append(attrs)
        elif tag=="link" and "canonical" in attrs.get("rel","").lower().split():
            self.canonicals.append(attrs.get("href"))
        elif tag=="a":
            self.links.append(attrs.get("href",""))
        elif tag=="form":
            self.forms.append(attrs)
        elif tag=="h1":
            self.in_h1=True

    def handle_endtag(self,tag):
        if tag.lower()=="h1":
            self.in_h1=False

    def handle_data(self,data):
        if self.in_h1:
            self.headings.append(data)


class TerritoryRoutingTests(unittest.TestCase):
    def setUp(self):
        self.config = json.loads((ROOT / 'config/case247-territorio.json').read_text())
        self.towns = self.config['towns']

    def test_susa_is_not_confused_with_sant_antonino(self):
        self.assertEqual(mention_ids({'title': 'APPARTAMENTO A SANT’ANTONINO DI SUSA'}, self.towns), ['sant-antonino-di-susa'])

    def test_torino_is_not_confused_with_sant_ambrogio(self):
        self.assertEqual(mention_ids({'title': 'CASA A SANT’AMBROGIO DI TORINO'}, self.towns), ['sant-ambrogio-di-torino'])

    def test_two_explicit_towns_are_kept(self):
        self.assertEqual(mention_ids({'title': 'CASA A SANT’AMBROGIO AI CONFINI DI AVIGLIANA'}, self.towns), ['avigliana', 'sant-ambrogio-di-torino'])

    def test_unknown_destination_cannot_be_approved(self):
        data = json.loads((ROOT / 'campagne/case247/territorio/bozze.json').read_text())
        self.assertFalse(data['auto_publish'])
        self.assertTrue(data['drafts'])
        self.assertTrue(all(not d['approved'] and not d['auto_publish'] for d in data['drafts']))
        self.assertEqual(len(data['drafts']), len({d['id'] for d in data['drafts']}))

    def test_title_alone_cannot_verify_location(self):
        item = {'id': 'unknown', 'title': 'Casa ad Avigliana', 'url': 'https://lasacraimmobiliare.it/products/test', 'description': ''}
        apply_locations([item])
        self.assertEqual(item['location_status'], 'DA_VERIFICARE')
        self.assertIsNone(item['town_id'])

    def test_changed_description_invalidates_review(self):
        catalog = json.loads((ROOT / 'immobili/catalogo.json').read_text())
        item = copy.deepcopy(next(i for i in catalog['items'] if i['location_status'] == 'VERIFICATO_FONTE'))
        item['description'] += ' Nuova localizzazione.'
        apply_locations([item])
        self.assertIsNone(item['town_id'])

    def test_drafts_only_use_verified_municipality_and_both_links(self):
        catalog = {i['id']: i for i in json.loads((ROOT / 'immobili/catalogo.json').read_text())['items']}
        drafts = json.loads((ROOT / 'campagne/case247/territorio/bozze.json').read_text())['drafts']
        for draft in drafts:
            item = catalog[draft['listing_id']]
            self.assertEqual(item['location_status'], 'VERIFICATO_FONTE')
            self.assertEqual(item['town_id'], draft['town_id'])
            self.assertIn(draft['source_url'], draft['caption'])
            self.assertIn(draft['landing_url'], draft['caption'])

    def test_all_towns_have_landings_without_opt_in(self):
        for town in self.towns:
            page = (ROOT / 'paesi' / town['id'] / 'index.html').read_text()
            parsed=TownPage()
            parsed.feed(page)
            with self.subTest(town=town['id']):
                self.assertEqual(len(parsed.bodies),1)
                body=parsed.bodies[0]
                # Legacy dynamic pages identify themselves by data attributes.
                # Current static marketing landings use canonical URL and visible
                # town-specific heading, without any contact opt-in form.
                if 'data-cp-page' in body or 'data-cp-town' in body:
                    self.assertEqual(body.get('data-cp-page'),'town')
                    self.assertEqual(body.get('data-cp-town'),town['id'])
                else:
                    self.assertEqual(parsed.canonicals,[town['landing_url']])
                    from build_territorial_drafts import folded
                    self.assertIn(' '+folded(town['name'])+' ',
                                  ' '+folded(' '.join(parsed.headings))+' ')
                    self.assertTrue(any('/paesi/privacy/' in link for link in parsed.links))
                    self.assertFalse(parsed.forms)
                    self.assertIn('professionisti abilitati',page)
            self.assertNotIn('id="town-all"', page)
            self.assertNotIn('name="email_optin"', page)
            self.assertNotIn('name="whatsapp_optin"', page)
            self.assertFalse(town['auto_publish'])

if __name__ == '__main__':
    unittest.main()
