import datetime as dt, json, unittest, copy
from pathlib import Path
from ztd_sophia_engine import plan, due_date, receipt_state, analytics_windows, ROME, CHANNELS, FB_PAGES, JOB_COUNT
NOW=dt.datetime(2026,12,30,5,48,tzinfo=ROME)

def fixture():
    E=['LEG-%d-%d'%(a,b) for a in range(1,7) for b in range(1,7)]
    eps=[['header']];launch=[['header']];receipts=[['header']]
    for i,code in enumerate(E):
        av=['SOPHIA','ALICE','MARCO','ELENA','ANDREA','LAURA'][i%6];cy='C%02d'%(i//6+1);r=['']*17
        r[0:9]=[code,av,cy,'Domanda','Testo italiano originale','Norma','https://www.notariato.it/it/famiglia','', 'Verifica'];r[11]='COPIONE PRONTO / NON RENDERIZZATO';r[13]='DA VISIONARE'
        l=['']*15;l[:8]=[code,av,cy,str(i//3+1),['08:30','13:30','18:30'][i%3],'Case in vendita Avigliana','', 'NON RENDERIZZATO']
        if i<6:r[13]='APPROVATO DAL TITOLARE – TEST';r[11]='MP4 VERIFICATO';l[7]='MP4 VERIFICATO E APPROVATO';l[9]='https://drive.google.com/file/d/test/view'
        eps.append(r);launch.append(l)
    for code in E[:6]:
        for network,destination in CHANNELS:
            if network=='FACEBOOK':continue
            if network=='LINKEDIN' and code=='LEG-1-2':receipts.append([code,'',network,destination,'','NON PROGRAMMATO – LIMITE GIORNALIERO']);continue
            receipts.append([code,'',network,destination,'30/12/2026 08:30','PROGRAMMATO DA STUDIO','id-123'])
    return {'episodes':eps,'launch':launch,'receipts':receipts}

class Motor(unittest.TestCase):
    def test_exact_counts(self):
        p=plan(fixture(),NOW);self.assertEqual(len(p['queue']),396);self.assertEqual(p['counts'],{'ATTESA_API_VIDEO_ID_VERIFICATA':36,'PROGRAMMATO_NATIVO':29,'BLOCCO_CANALE':1,'ATTESA_VIDEO_APPROVATO':330});self.assertEqual(len(p['next_production']),3)
    def test_no_sunday(self):self.assertNotIn(6,[due_date(n).weekday() for n in range(1,13)])
    def test_past_native_not_requeued(self):self.assertEqual(plan(fixture(),NOW+dt.timedelta(days=2))['counts']['DA_VERIFICARE_USCITA_NATIVA'],29)
    def test_unapproved_never_ready(self):
        data=fixture();data['episodes'][1][13]='NON APPROVATO DAL TITOLARE';self.assertEqual(plan(data,NOW)['episode_counts']['VIDEO_APPROVATO'],5)
    def test_duplicate_receipt_fails_closed(self):
        data=fixture();data['receipts'].append(data['receipts'][1]);self.assertRaises(ValueError,plan,data,NOW)
    def test_colliding_slot_fails(self):
        data=fixture();data['launch'][2][4]='08:30';self.assertRaises(ValueError,plan,data,NOW)
    def test_source_domain(self):
        data=fixture();data['episodes'][1][6]='https://notariato.it.evil.example';self.assertRaises(ValueError,plan,data,NOW)
    def test_missing_episode(self):
        data=fixture();data['episodes'].pop();self.assertRaises(ValueError,plan,data,NOW)
    def test_aggregate_small_town(self):
        data=fixture();data['launch'][7][5]='Case in vendita Condove';p=plan(data,NOW);self.assertEqual({r[5] for r in p['queue'] if r[1]=='LEG-2-1' and r[4]=='FACEBOOK'},set(FB_PAGES))
    def test_no_twitter(self):self.assertNotIn('X',{r[4] for r in plan(fixture(),NOW)['queue']})
    def test_invalid_receipt_stays_blocked(self):self.assertEqual(receipt_state(['','','YOUTUBE SHORTS','a','30/12/2026 08:30','PROGRAMMATO DA STUDIO',''],NOW),'RICONCILIARE_RICEVUTA')
    def test_distinct_channel_variants(self):
        rows=[r for r in plan(fixture(),NOW)['queue'] if r[1]=='LEG-1-1'];self.assertEqual(len({r[11] for r in rows}),10)
    def test_analytics_only_actual(self):
        self.assertEqual(analytics_windows(None),{"24h":None,"7gg":None})
        self.assertEqual(analytics_windows("2026-12-30T08:30:00+01:00")["24h"],"2026-12-31T08:30:00+01:00")
    def test_caption(self):
        row=plan(fixture(),NOW)['queue'][0];self.assertIn('lasacraimmobiliare.it',row[11]);self.assertIn('Video generato con IA.',row[11]);self.assertNotIn('avatar virtuale',row[11])

    def test_six_pages_per_episode_and_three_per_slot_day(self):
        p=plan(fixture(),NOW);fb=[r for r in p['queue'] if r[4]=='FACEBOOK'];self.assertEqual(len(fb),216)
        self.assertEqual(len({r[0] for r in fb}),216)
        for page in FB_PAGES:
            rows=[r for r in fb if r[5]==page];self.assertEqual(len(rows),36)
            self.assertEqual(len({r[6] for r in rows}),36)
            self.assertIn(page,FB_PAGES)
    def test_private_recovery_schedule_does_not_change_native(self):
        data=fixture();k='LEG-1-1|FACEBOOK|case in vendita avigliana'
        data['qa']=[['header'],[k,'','','','','','','','','31/12/2026 08:30']]
        p=plan(data,NOW);self.assertEqual(next(r for r in p['queue'] if r[0]==k)[6],'31/12/2026 08:30')
        self.assertEqual(next(r for r in p['queue'] if r[1]=='LEG-1-1' and r[4]=='INSTAGRAM')[6],'30/12/2026 08:30')
    def test_private_page_slot_collision_fails_closed(self):
        data=fixture();qa=lambda k:[k,'','','','','','','','','31/12/2026 08:30']
        data['qa']=[['header'],qa('LEG-1-1|FACEBOOK|case in vendita avigliana'),qa('LEG-1-2|FACEBOOK|case in vendita avigliana')]
        self.assertRaises(ValueError,plan,data,NOW)
    def test_existing_fb_receipt_preserved_on_expansion(self):
        data=fixture();data['receipts'].append(['LEG-1-1','','FACEBOOK','Case in vendita Avigliana','30/12/2026 08:30','PUBBLICATO VERIFICATO','123','https://www.facebook.com/reel/123'])
        p=plan(data,NOW);published=[r for r in p['queue'] if r[7]=='PUBBLICATO_VERIFICATO']
        self.assertEqual(len(published),1);self.assertEqual(published[0][5],'Case in vendita Avigliana')
if __name__=='__main__':unittest.main()
