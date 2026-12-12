package it.regia.diplomaguadagno;
import android.Manifest;
import android.app.*;
import android.os.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.provider.Settings;
import android.media.*;
import android.graphics.Color;
import android.view.*;
import android.widget.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
public class MainActivity extends Activity {
 static final String URL="https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/gestione/diploma-guadagno/";
 static final String CHANNEL="regia_v1";
 static final int ALL=127, SCHOOL=31, WORK=63, SAT=32, SUN=64;
 static final ZoneId ZONE=ZoneId.of("Europe/Rome");
 static final LocalDate END=LocalDate.of(2027,6,30);
 static final class Slot { final int h,m,days; final String title,detail; Slot(int h,int m,int d,String t,String s){this.h=h;this.m=m;days=d;title=t;detail=s;} String time(){return String.format(java.util.Locale.ITALY,"%02d:%02d",h,m);} }
 static final Slot[] S={
 new Slot(6,25,ALL,"Sveglia","Alzati e preparati."),
 new Slot(6,35,ALL,"Studio OCME","40 minuti per il diploma."),
 new Slot(7,15,ALL,"Fine studio","Registra il risultato."),
 new Slot(8,0,ALL,"Inizio lavoro","Lead e richiami autorizzati."),
 new Slot(9,0,ALL,"Articoli, email e lettere","Apri il centro testi."),
 new Slot(10,30,ALL,"Pubblicazioni e farming","Controlla contenuti e QR."),
 new Slot(12,0,WORK,"Pausa pranzo","Pranzo e riposo."),
 new Slot(12,45,WORK,"Ripasso spaziato","15 minuti di richiamo."),
 new Slot(14,0,WORK,"Contatti e follow-up","Risposte e richiami."),
 new Slot(15,30,WORK,"Controllo risultati","Aggiorna KPI e CRM."),
 new Slot(15,45,SCHOOL,"Stop lavoro","Vai in stazione."),
 new Slot(16,5,SCHOOL,"Treno imminente","Mancano dieci minuti."),
 new Slot(16,15,SCHOOL,"Partenza treno","Treno per scuola."),
 new Slot(17,0,SCHOOL,"Inizio scuola","Controlla le lezioni."),
 new Slot(21,25,SCHOOL,"Fine scuola","Rientro e cena."),
 new Slot(22,30,ALL,"Preparati per il riposo","Prepara il materiale."),
 new Slot(22,45,ALL,"Ora di dormire","Proteggi il sonno."),
 new Slot(16,0,SAT,"Sabato: fine lavoro","Pausa prima dello studio."),
 new Slot(17,0,SAT,"Sabato: recupero","40 minuti di studio."),
 new Slot(12,0,SUN,"Domenica: fine lavoro","Pranzo e riposo."),
 new Slot(13,30,SUN,"Domenica: pianificazione","Aggiorna orario e ripassi."),
 new Slot(14,30,SUN,"Domenica: recupero","40 minuti di studio."),
 new Slot(9,45,ALL,"Social pronti","Verifica post e script."),
 new Slot(11,15,ALL,"Farming e controlli","Apri percorso e materiali."),
 new Slot(15,15,SCHOOL,"Confronto partner","Apri riepilogo e richieste."),
 new Slot(7,30,ALL,"PHOENIX · Memoria audio","Dieci parole in ripetizione continua fino a STOP.")};
 static boolean enabled(Context c){return false;}
 static boolean notifications(Context c){return c.getSystemService(NotificationManager.class).areNotificationsEnabled()&&(Build.VERSION.SDK_INT<33||c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED);}
 static void cancelLegacyAlarms(Context c){
  c.getSharedPreferences("regia",0).edit().putBoolean("enabled",false).apply();
  AlarmManager alarms=c.getSystemService(AlarmManager.class);
  for(int i=0;i<S.length;i++){
   Intent old=new Intent(c,AlarmReceiver.class).putExtra("slot",i);
   PendingIntent p=PendingIntent.getBroadcast(c,i,old,PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
   if(p!=null){alarms.cancel(p);p.cancel();}
  }
  stopAlarm(c);
  c.getSystemService(NotificationManager.class).cancel(890);
 }
 static final String REGIA="https://josephsocialmedia2-spec.github.io/joseph-link-in-bio-Copia/gestione/regia-operativa/";
 static final String[] SECTIONS={"giornata","studio","studio","crm","email","social","giornata","ripasso","richiami","report","giornata","giornata","giornata","studio","giornata","giornata","giornata","report","studio","report","giornata","ripasso","social","farming","partner","ripasso"};
 void browse(String target){try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(target)));}catch(ActivityNotFoundException e){Toast.makeText(this,"Nessuna app disponibile",Toast.LENGTH_LONG).show();}}
 boolean calendarAllowed(){return checkSelfPermission(Manifest.permission.READ_CALENDAR)==PackageManager.PERMISSION_GRANTED;}
 int pendingStudy=-1; String pendingDate="";
 void openWork(int i,String date){if(i==S.length-1){MemoryService.start(this);return;}if(i<0||i>=SECTIONS.length)i=3;stopAlarm(this);String target=REGIA+"?date="+Uri.encode(date)+"&section="+SECTIONS[i];
 if(i==1||i==7||i==18||i==21){if(!calendarAllowed()){pendingStudy=i;pendingDate=date;requestPermissions(new String[]{Manifest.permission.READ_CALENDAR},41);return;}openStudy(i,date,target);}else browse(target);}
 void openStudy(int i,String date,String target){final int slot=i; final String day=date; final String page=target;new Thread(()->{
  ArrayList<String> urls=new ArrayList<>(), labels=new ArrayList<>();String eventTitle="";boolean failed=false;
  try{
   LocalDate d=LocalDate.parse(day);long from=d.atStartOfDay(ZONE).toInstant().toEpochMilli(),to=d.plusDays(1).atStartOfDay(ZONE).toInstant().toEpochMilli();
   Uri.Builder b=android.provider.CalendarContract.Instances.CONTENT_URI.buildUpon();ContentUris.appendId(b,from);ContentUris.appendId(b,to);
   String[] projection={android.provider.CalendarContract.Instances.TITLE,android.provider.CalendarContract.Instances.DESCRIPTION,android.provider.CalendarContract.Instances.BEGIN};
   try(android.database.Cursor c=getContentResolver().query(b.build(),projection,null,null,android.provider.CalendarContract.Instances.BEGIN+" ASC")){
    if(c!=null)while(c.moveToNext()){String t=c.getString(0),desc=c.getString(1);if(t==null||desc==null||!t.startsWith("D&G"))continue;
     String low=t.toLowerCase(java.util.Locale.ROOT);boolean match=slot==7?low.contains("ripasso"):slot==1?low.contains("inizia studio"):low.contains("recupero");if(!match)continue;
     int minute=Instant.ofEpochMilli(c.getLong(2)).atZone(ZONE).getHour()*60+Instant.ofEpochMilli(c.getLong(2)).atZone(ZONE).getMinute();if(Math.abs(minute-(S[slot].h*60+S[slot].m))>10)continue;
     java.util.regex.Matcher mat=java.util.regex.Pattern.compile("https://(?:drive\\.google\\.com|docs\\.google\\.com|classroom\\.google\\.com)/[^\\s<>\\\"']+").matcher(desc);
     while(mat.find()){String u=mat.group().replace("&amp;","&").replaceAll("[).,;]+$","");Uri parsed=Uri.parse(u);String host=parsed.getHost();if(!("drive.google.com".equals(host)||"docs.google.com".equals(host)||"classroom.google.com".equals(host))||urls.contains(u))continue;String prefix=desc.substring(0,mat.start());int line=prefix.lastIndexOf('\n');String label=prefix.substring(line+1).replaceAll("[: ]+$","").trim();labels.add(label.isEmpty()?"Appunti originali "+(urls.size()+1):label);urls.add(u);}
     if(!urls.isEmpty()){eventTitle=t;break;}
    }
   }
  }catch(Exception e){failed=true;android.util.Log.w("Regia","Lettura calendario non riuscita",e);}
  final String title=eventTitle; final boolean err=failed;runOnUiThread(()->{if(isFinishing()||isDestroyed())return;if(urls.isEmpty()){new AlertDialog.Builder(this).setTitle("Appunti non sincronizzati").setMessage(err?"Non riesco a leggere il calendario del telefono.":"Nessun collegamento originale trovato per questa sveglia nel calendario del telefono. Verifica la sincronizzazione Google Calendar.").setPositiveButton("Apri scheda studio",(a,b)->browse(page)).setNegativeButton("Apri agenda",(a,b)->browse("https://calendar.google.com/calendar/u/0/r/day/"+day.replace("-","/"))).show();return;}
   ArrayList<String> choices=new ArrayList<>(labels);choices.add("Scheda ed esercizi");new AlertDialog.Builder(this).setTitle(title.isEmpty()?"Appunti originali e studio":title).setItems(choices.toArray(new String[0]),(a,b)->browse(b<urls.size()?urls.get(b):page)).setNegativeButton("Chiudi",null).show();});
 }).start();}

 static void stopAlarm(Context c){c.stopService(new Intent(c,RingingService.class));}
 public static class StopReceiver extends BroadcastReceiver {public void onReceive(Context c,Intent in){stopAlarm(c);}}
 public static class RingingService extends Service {
  static volatile boolean ringing=false;
  static volatile String title="", detail=""; static volatile int currentSlot=-1; static volatile String currentDate="";
  static final int ID=901;
  static final String RING_CHANNEL="regia_sveglia_continua_v2";
  MediaPlayer player; ToneGenerator tone; Vibrator vibrator; final Handler handler=new Handler(Looper.getMainLooper());
  final Runnable beep=new Runnable(){public void run(){if(ringing&&tone!=null){tone.startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD,800);handler.postDelayed(this,1300);}}};
  void makeChannel(){NotificationChannel ch=new NotificationChannel(RING_CHANNEL,"Sveglie continue · STOP",NotificationManager.IMPORTANCE_HIGH);ch.setDescription("Suoneria continua gestita dall'app; premi STOP");ch.setSound(null,null);ch.enableVibration(false);ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);getSystemService(NotificationManager.class).createNotificationChannel(ch);}
  Notification notification(){Intent open=new Intent(this,MainActivity.class).putExtra("show_alert",true).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);PendingIntent pi=PendingIntent.getActivity(this,901,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);PendingIntent stop=PendingIntent.getBroadcast(this,902,new Intent(this,StopReceiver.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);PendingIntent work=PendingIntent.getActivity(this,903,new Intent(this,MainActivity.class).putExtra("open_work",true).putExtra("work_slot",currentSlot).putExtra("work_date",currentDate).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
   Notification.Builder b=new Notification.Builder(this,RING_CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setColor(0xFFDC2626).setContentTitle(title).setContentText(detail+" · Premi STOP").setStyle(new Notification.BigTextStyle().bigText(detail+" · La sveglia suona fino a STOP")).setContentIntent(pi).setCategory(Notification.CATEGORY_ALARM).setOngoing(true).setVisibility(Notification.VISIBILITY_PUBLIC).addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause,"STOP",stop).build()).addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_view,"APRI LAVORO",work).build());
   if(Build.VERSION.SDK_INT>=31)b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
   if(Build.VERSION.SDK_INT<34||getSystemService(NotificationManager.class).canUseFullScreenIntent())b.setFullScreenIntent(pi,true);
   return b.build();}
  @Override public int onStartCommand(Intent in,int flags,int id){int i=in==null?-1:in.getIntExtra("slot",-1);if(i>=S.length||i< -1){stopSelf();return START_NOT_STICKY;}
   if(!notifications(this)){stopSelf();return START_NOT_STICKY;}
   currentSlot=i;currentDate=LocalDate.now(ZONE).toString();getSharedPreferences("regia",0).edit().putInt("last_slot",i).putString("last_date",currentDate).apply();title=i<0?"Prova sveglia":S[i].time()+" · "+S[i].title;detail=i<0?"Suoneria continua: premi STOP.":S[i].detail;
   makeChannel();startForeground(ID,notification());if(!ringing){ringing=true;startSound();startVibration();}return START_NOT_STICKY;}
  void startSound(){try{Uri uri=RingtoneManager.getActualDefaultRingtoneUri(this,RingtoneManager.TYPE_ALARM);if(uri==null)uri=Settings.System.DEFAULT_ALARM_ALERT_URI;player=new MediaPlayer();player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);player.setDataSource(this,uri);player.setLooping(true);player.setOnErrorListener((p,w,e)->{releasePlayer();fallback();return true;});player.prepare();player.start();}catch(Exception e){releasePlayer();fallback();}}
  void fallback(){if(!ringing||tone!=null)return;try{tone=new ToneGenerator(AudioManager.STREAM_ALARM,80);handler.post(beep);}catch(RuntimeException e){android.util.Log.e("Regia","Audio non disponibile",e);}}
  void releasePlayer(){if(player!=null){try{player.release();}catch(RuntimeException ignored){}player=null;}}
  void startVibration(){try{vibrator=(Vibrator)getSystemService(VIBRATOR_SERVICE);if(vibrator!=null&&vibrator.hasVibrator())vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0,400,1600},0),new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());}catch(RuntimeException e){android.util.Log.w("Regia","Vibrazione non disponibile",e);}}
  @Override public void onDestroy(){ringing=false;handler.removeCallbacksAndMessages(null);releasePlayer();if(tone!=null){tone.release();tone=null;}if(vibrator!=null)vibrator.cancel();stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();}
  @Override public IBinder onBind(Intent in){return null;}
 }
 public static class AlarmReceiver extends BroadcastReceiver {public void onReceive(Context c,Intent in){cancelLegacyAlarms(c);}}
 public static class RestoreReceiver extends BroadcastReceiver {public void onReceive(Context c,Intent in){cancelLegacyAlarms(c);}}
 LinearLayout root; TextView state, alertBanner; ImageView alarmIcon; Button stopButton; final Handler pulseHandler=new Handler(Looper.getMainLooper()); boolean pulseOn=false;
 final Runnable pulse=new Runnable(){public void run(){
  if(alertBanner==null)return;
  boolean recent=RingingService.ringing;
  alertBanner.setVisibility(recent?View.VISIBLE:View.GONE);
  if(stopButton!=null)stopButton.setVisibility(recent?View.VISIBLE:View.GONE);
  if(recent){pulseOn=!pulseOn;alertBanner.setText(RingingService.title+"\n"+RingingService.detail);alertBanner.setBackgroundColor(pulseOn?0xFFDC2626:0xFF991B1B);alarmIcon.setAlpha(pulseOn?1f:0.55f);}
  else {alarmIcon.setAlpha(1f);if(Build.VERSION.SDK_INT>=27){setShowWhenLocked(false);setTurnScreenOn(false);}}
  pulseHandler.postDelayed(this,700);
 }};

 void text(String x,int size){TextView v=new TextView(this);v.setText(x);v.setTextSize(size);v.setPadding(12,10,12,10);root.addView(v);}
 void button(String x,Runnable run){Button b=new Button(this);b.setText(x);b.setAllCaps(false);root.addView(b);b.setOnClickListener(v->run.run());}
 void refresh(){if(state!=null)state.setText("Modalità manuale · nessuna sveglia automatica");}
 @Override public void onCreate(Bundle b){super.onCreate(b);cancelLegacyAlarms(this);ScrollView scroll=new ScrollView(this);root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(20,40,20,40);scroll.setFillViewport(true);scroll.addView(root);setContentView(scroll);button("AGENDA OPERATIVA OGGI",()->openWork(0,LocalDate.now(ZONE).toString()));text("DIPLOMA & GUADAGNO · 1.8",24);button("ESERCITATI",()->{if(!notifications(this)){Toast.makeText(this,"Consenti prima le notifiche",Toast.LENGTH_LONG).show();return;}MemoryService.start(this);});button("STOP RIPETIZIONE E GIOCA",()->{stopService(new Intent(this,MemoryService.class));startActivity(new Intent(this,MemoryGameActivity.class));});button("GIOCO · RIORDINA LE 10 PAROLE",()->{stopService(new Intent(this,MemoryService.class));startActivity(new Intent(this,MemoryGameActivity.class));});button("Batteria · consenti audio a schermo spento",()->{try{startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));}catch(ActivityNotFoundException e){startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())));}});button("Collega backup Atlante (JSON)",()->{Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);startActivityForResult(pick,71);});text("Agenda consultabile · nessuna sveglia automatica",15);state=new TextView(this);state.setPadding(12,12,12,12);state.setTextSize(17);root.addView(state);button("Consenti notifiche per PHOENIX manuale",()->{if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},10);else startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));});button("Collega calendario privato (una volta)",()->{if(!calendarAllowed())requestPermissions(new String[]{Manifest.permission.READ_CALENDAR},41);else Toast.makeText(this,"Calendario collegato",Toast.LENGTH_SHORT).show();});button("Apri dashboard",()->startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(URL))));text("Agenda delle attività · apertura manuale",20);for(int k=0;k<S.length;k++){final int ix=k;Slot s=S[k];button(s.time()+" · "+s.title+" · "+(s.days==ALL?"Tutti i giorni":s.days==SCHOOL?"Lun–Ven":s.days==WORK?"Lun–Sab":s.days==SAT?"Sab":"Dom"),()->openWork(ix,LocalDate.now(ZONE).toString()));}text("Nessuna attività avvia una sveglia o audio automaticamente. PHOENIX parte solo con ESERCITATI o selezionando manualmente la sua attività. Gli appunti del calendario restano in sola lettura. Eventuali sveglie create nell'app Orologio e notifiche di Google Calendar sono indipendenti.",14);refresh();}
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request==71&&result==RESULT_OK&&data!=null&&data.getData()!=null){Uri uri=data.getData();try{getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(SecurityException e){Toast.makeText(this,"Permesso permanente non disponibile: scegli un file da Documenti",Toast.LENGTH_LONG).show();return;}new Thread(()->{try{int n=MemoryService.importBackup(this,uri);getSharedPreferences("memory",0).edit().putString("uri",uri.toString()).apply();runOnUiThread(()->Toast.makeText(this,"Argomenti Atlante importati: "+n,Toast.LENGTH_LONG).show());}catch(Exception e){runOnUiThread(()->Toast.makeText(this,"Backup non valido o senza schemi approvati con 10 concetti distinti",Toast.LENGTH_LONG).show());}}).start();}}
 @Override protected void onResume(){super.onResume();cancelLegacyAlarms(this);handleWork(getIntent());refresh();}
 
 void handleWork(Intent in){if(in!=null&&in.getBooleanExtra("open_work",false)){in.removeExtra("open_work");openWork(in.getIntExtra("work_slot",3),in.getStringExtra("work_date")==null?LocalDate.now(ZONE).toString():in.getStringExtra("work_date"));}}
 @Override protected void onNewIntent(Intent in){super.onNewIntent(in);setIntent(in);handleWork(in);}
 @Override protected void onPause(){pulseHandler.removeCallbacks(pulse);super.onPause();}
 @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){super.onRequestPermissionsResult(r,p,g);refresh();if(r==41&&pendingStudy>=0){int i=pendingStudy;String d=pendingDate;pendingStudy=-1;if(calendarAllowed())openWork(i,d);else browse(REGIA+"?date="+Uri.encode(d)+"&section="+SECTIONS[i]);}}
}
