package it.regia.diplomaguadagno;

import android.app.*;
import android.content.*;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.*;
import android.speech.tts.*;
import android.widget.Toast;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public class MemoryService extends Service {
 static final String GOOGLE="com.google.android.tts", CHANNEL="phoenix_memory_v1";
 static final int ID=973;
 static volatile boolean running=false;
 final Handler h=new Handler(Looper.getMainLooper());
 TextToSpeech tts; PowerManager.WakeLock wake; boolean active; int index; String[] words; String topic; int generation;
 static final String[][] SEED={
 {"Progettazione · Statica: forze, reazioni e momenti","Forze verticali","Forze orizzontali","Equilibrio","Momento","Braccio perpendicolare","Cerniera","Carrello","Incastro","Carico uniforme","Risultante"},
 {"Matematica · Equazioni e sistemi","Equazione","Incognita","Membri","Sistema","Coppia di valori","Sostituzione","Eliminazione","Soluzione","Denominatore","Verifica"}
 };
 static void start(Context c){try{c.startForegroundService(new Intent(c,MemoryService.class));}catch(RuntimeException e){android.util.Log.w("Phoenix","Avvio non consentito",e);Toast.makeText(c,"Impossibile avviare PHOENIX: controlla i permessi",Toast.LENGTH_LONG).show();}}
 static JSONArray seeds() throws JSONException {JSONArray out=new JSONArray();for(String[] row:SEED){JSONArray w=new JSONArray();for(int i=1;i<row.length;i++)w.put(row[i]);out.put(new JSONObject().put("title",row[0]).put("words",w));}return out;}
 // Only approved Atlante projects with ten distinct short concept labels qualify.
 static int importBackup(Context c,Uri uri) throws Exception {
  ByteArrayOutputStream buf=new ByteArrayOutputStream();
  try(InputStream in=c.getContentResolver().openInputStream(uri)){if(in==null)throw new IOException("File non disponibile");byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(buf.size()+n>16*1024*1024)throw new IOException("Backup troppo grande");buf.write(b,0,n);}}
  JSONObject root=new JSONObject(new String(buf.toByteArray(),StandardCharsets.UTF_8));JSONArray projects=root.getJSONArray("projects"), out=new JSONArray();
  for(int i=0;i<projects.length();i++){JSONObject p=projects.optJSONObject(i);if(p==null||!p.optBoolean("approved")||p.optBoolean("studySchemaNeedsReview"))continue;
   JSONArray cards=p.optJSONArray("cards");if(cards==null)continue;LinkedHashMap<String,String> labels=new LinkedHashMap<>();
   for(int j=0;j<cards.length();j++){JSONObject card=cards.optJSONObject(j);if(card==null)continue;String w=card.optString("label","").trim().replaceAll("\\s+"," ");if(w.isEmpty()||w.length()>90||w.split(" ").length>10)continue;labels.putIfAbsent(w.toLowerCase(Locale.ITALIAN),w);if(labels.size()==10)break;}
   if(labels.size()==10)out.put(new JSONObject().put("title",p.optString("subject")+" · "+p.optString("name")).put("words",new JSONArray(labels.values())));
  }
  if(out.length()==0)throw new IOException("Nessun argomento idoneo");
  c.getSharedPreferences("memory",0).edit().putString("topics",out.toString()).apply();return out.length();
 }
 Notification note(String msg,boolean ongoing){Intent stop=new Intent(this,Stop.class);PendingIntent p=PendingIntent.getBroadcast(this,973,stop,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);PendingIntent open=PendingIntent.getActivity(this,974,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);PendingIntent game=PendingIntent.getActivity(this,975,new Intent(this,MemoryGameActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);return new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("PHOENIX · "+(topic==null?"Memoria audio":topic)).setContentText(msg).setStyle(new Notification.BigTextStyle().bigText(msg)).setOngoing(ongoing).setOnlyAlertOnce(true).setContentIntent(open).addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause,"STOP",p).build()).addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_sort_by_size,"GIOCA",game).build()).build();}
 void channel(){NotificationChannel ch=new NotificationChannel(CHANNEL,"PHOENIX · Ripetizione vocale",NotificationManager.IMPORTANCE_LOW);ch.setSound(null,null);getSystemService(NotificationManager.class).createNotificationChannel(ch);}
 void fail(String msg){active=false;running=false;getSystemService(NotificationManager.class).notify(ID+1,note(msg,false));stopSelf();}
 @Override public int onStartCommand(Intent intent,int flags,int id){
  if(active)return START_NOT_STICKY;
  active=true;running=true;int token=++generation;channel();startForeground(ID,note("Preparazione sessione…",true));
  PowerManager pm=getSystemService(PowerManager.class);wake=pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Diploma:PhoenixMemory");wake.acquire();
  new Thread(()->{try{
   android.content.SharedPreferences prefs=getSharedPreferences("memory",0);String path=prefs.getString("uri","");
   if(!path.isEmpty())try{importBackup(this,Uri.parse(path));}catch(Exception e){android.util.Log.w("Phoenix","Uso ultima copia valida del backup",e);}
   String cached=prefs.getString("topics",null);JSONArray a=cached==null?seeds():new JSONArray(cached);
   if(a.length()==0)a=seeds();
   String prev=prefs.getString("last_topic","");ArrayList<JSONObject> eligible=new ArrayList<>();
   for(int i=0;i<a.length();i++){JSONObject q=a.getJSONObject(i);if(a.length()==1||!q.getString("title").equals(prev))eligible.add(q);}
   if(eligible.isEmpty())for(int i=0;i<a.length();i++)eligible.add(a.getJSONObject(i));
   // Shuffle without replacement within a round; persist completed topic selection.
   Set<String> used=new HashSet<>(prefs.getStringSet("round",Collections.emptySet()));ArrayList<JSONObject> remaining=new ArrayList<>();for(JSONObject q:eligible)if(!used.contains(q.getString("title")))remaining.add(q);
   if(remaining.isEmpty()){used.clear();remaining.addAll(eligible);}
   JSONObject chosen=remaining.get(new Random().nextInt(remaining.size()));String title=chosen.getString("title");JSONArray terms=chosen.getJSONArray("words");String[] list=new String[10];for(int i=0;i<10;i++)list[i]=terms.getString(i);
   used.add(title);prefs.edit().putString("last_topic",title).putStringSet("round",used).apply();
   h.post(()->{if(!active||token!=generation)return;topic=title;words=list;index=0;getSharedPreferences("memory_game",0).edit().putString("title",title).putString("words",terms.toString()).putInt("heard",0).apply();initVoice(token);});
  }catch(Exception e){h.post(()->{if(active&&token==generation)fail("Archivio non leggibile.");});}}).start();return START_NOT_STICKY;
 }
 void initVoice(int token){
  try{getPackageManager().getPackageInfo(GOOGLE,0);}catch(Exception e){fail("Installa o aggiorna Sintesi vocale e riconoscimento vocale di Google.");return;}
  tts=new TextToSpeech(this,status->h.post(()->{
   if(!active||token!=generation||tts==null)return;
   if(status!=TextToSpeech.SUCCESS){fail("Motore vocale Google non disponibile.");return;}
   int result=tts.setLanguage(Locale.ITALIAN);if(result==TextToSpeech.LANG_MISSING_DATA||result==TextToSpeech.LANG_NOT_SUPPORTED){fail("Scarica la voce italiana nelle impostazioni di sintesi vocale Google.");return;}
   Set<Voice> voices=tts.getVoices();Voice best=null;
   if(voices!=null)for(Voice v:voices)if("it".equals(v.getLocale().getLanguage())&&!v.isNetworkConnectionRequired()&&(v.getFeatures()==null||!v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))&&(best==null||v.getQuality()>best.getQuality()))best=v;
   if(best==null||tts.setVoice(best)!=TextToSpeech.SUCCESS){fail("Scarica una voce Google italiana offline.");return;}
   tts.setSpeechRate(0.9f);tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
   tts.setOnUtteranceProgressListener(new UtteranceProgressListener(){
    @Override public void onStart(String id){}
    @Override public void onDone(String id){h.post(()->{if(active&&token==generation){android.content.SharedPreferences gp=getSharedPreferences("memory_game",0);int heard=gp.getInt("heard",0);if(heard<10)gp.edit().putInt("heard",heard+1).apply();index=(index+1)%10;h.postDelayed(()->speak(token),5000);}});}
    @Override public void onError(String id){h.post(()->{if(active&&token==generation)fail("Errore voce Google. Verifica lingua e dati vocali.");});}
   });speak(token);
  }),GOOGLE);
 }
 void speak(int token){if(!active||token!=generation||tts==null)return;getSystemService(NotificationManager.class).notify(ID,note((index+1)+"/10 · "+words[index]+" · Ripetizione continua",true));if(tts.speak(words[index],TextToSpeech.QUEUE_FLUSH,null,"phoenix-"+token+"-"+index)==TextToSpeech.ERROR)fail("Sintesi vocale non disponibile.");}
 public static class Stop extends BroadcastReceiver{public void onReceive(Context c,Intent i){c.stopService(new Intent(c,MemoryService.class));}}
 @Override public void onDestroy(){active=false;running=false;generation++;h.removeCallbacksAndMessages(null);if(tts!=null){tts.stop();tts.shutdown();tts=null;}if(wake!=null&&wake.isHeld())wake.release();stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();}
 @Override public IBinder onBind(Intent i){return null;}
}
