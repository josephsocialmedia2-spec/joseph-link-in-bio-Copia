package it.regia.diplomaguadagno;

import android.app.*;
import android.content.*;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import java.nio.file.Files;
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
 MediaPlayer player; File audioDir; int synthIndex; final int[] wordEnds=new int[10]; int lastPosition=-1;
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
   try{audioDir=Files.createTempDirectory(getCacheDir().toPath(),"phoenix-").toFile();}catch(IOException e){fail("Memoria audio non disponibile.");return;}
   synthIndex=0;
   tts.setOnUtteranceProgressListener(new UtteranceProgressListener(){
    @Override public void onStart(String id){}
    @Override public void onDone(String id){h.post(()->{if(!active||token!=generation||!id.equals("phoenix-file-"+token+"-"+synthIndex))return;synthIndex++;if(synthIndex<10)synthesize(token);else buildTrack(token);});}
    @Override public void onError(String id){h.post(()->{if(active&&token==generation)fail("Errore durante la creazione della voce Google.");});}
   });synthesize(token);
  }),GOOGLE);
 }
 void synthesize(int token){
  if(!active||token!=generation||tts==null)return;
  int n=synthIndex;getSystemService(NotificationManager.class).notify(ID,note("Preparazione audio "+(n+1)+"/10",true));
  Bundle params=new Bundle();
  if(tts.synthesizeToFile(words[n],params,new File(audioDir,"word"+n+".wav"),"phoenix-file-"+token+"-"+n)==TextToSpeech.ERROR){fail("Sintesi vocale non disponibile.");return;}
  h.postDelayed(()->{if(active&&token==generation&&synthIndex==n)fail("Google non ha completato la sintesi audio.");},30000);
 }
 static int le16(byte[] b,int i){return (b[i]&255)|((b[i+1]&255)<<8);}
 static long le32(byte[] b,int i){return (b[i]&255L)|((b[i+1]&255L)<<8)|((b[i+2]&255L)<<16)|((b[i+3]&255L)<<24);}
 static void put16(OutputStream out,int n)throws IOException{out.write(n&255);out.write((n>>>8)&255);}
 static void put32(OutputStream out,long n)throws IOException{for(int i=0;i<4;i++)out.write((int)(n>>>(8*i))&255);}
 static boolean tag(byte[] a,int i,String tag){if(i<0||i+tag.length()>a.length)return false;for(int j=0;j<tag.length();j++)if(a[i+j]!=(byte)tag.charAt(j))return false;return true;}
 static class Wave {
  byte[] pcm; int channels,rate,bits,align;
  Wave(File file)throws IOException{
   if(file.length()>16*1024*1024)throw new IOException("Audio troppo grande");
   byte[] a=Files.readAllBytes(file.toPath());
   if(!tag(a,0,"RIFF")||!tag(a,8,"WAVE"))throw new IOException("Formato Google non WAV");
   for(int pos=12;pos+8<=a.length;){long size=le32(a,pos+4);int off=pos+8;if(size>a.length-off)throw new IOException("WAV incompleto");
    int len=(int)size;
    if(tag(a,pos,"fmt ")&&len>=16){if(le16(a,off)!=1)throw new IOException("PCM non supportato");channels=le16(a,off+2);rate=(int)le32(a,off+4);align=le16(a,off+12);bits=le16(a,off+14);}
    if(tag(a,pos,"data"))pcm=Arrays.copyOfRange(a,off,off+len);
    pos=off+len+(len&1);
   }
   if(pcm==null||pcm.length==0||rate<8000||rate>96000||channels<1||channels>2||(bits!=8&&bits!=16)||align!=channels*bits/8||pcm.length%align!=0)throw new IOException("PCM non valido");
  }
 }
 void buildTrack(int token){
  final File dir=audioDir;
  new Thread(()->{try{
   Wave first=new Wave(new File(dir,"word0.wav"));int bytesPerSec=first.rate*first.align;
   byte[] pause=new byte[bytesPerSec*5];if(first.bits==8)Arrays.fill(pause,(byte)128);
   int[] ends=new int[10];ByteArrayOutputStream data=new ByteArrayOutputStream();
   for(int i=0;i<10;i++){Wave w=i==0?first:new Wave(new File(dir,"word"+i+".wav"));
    if(w.rate!=first.rate||w.bits!=first.bits||w.channels!=first.channels||w.align!=first.align)throw new IOException("Formato vocale variabile");
    data.write(w.pcm);ends[i]=(int)(1000L*data.size()/bytesPerSec);data.write(pause);
   }
   File track=new File(dir,"loop.wav");
   try(OutputStream out=new BufferedOutputStream(new FileOutputStream(track))){
    out.write("RIFF".getBytes(StandardCharsets.US_ASCII));put32(out,36L+data.size()+(data.size()&1));out.write("WAVEfmt ".getBytes(StandardCharsets.US_ASCII));put32(out,16);put16(out,1);put16(out,first.channels);put32(out,first.rate);put32(out,bytesPerSec);put16(out,first.align);put16(out,first.bits);out.write("data".getBytes(StandardCharsets.US_ASCII));put32(out,data.size());data.writeTo(out);if((data.size()&1)!=0)out.write(0);
   }
   h.post(()->{if(!active||token!=generation){deleteAudio(dir);return;}System.arraycopy(ends,0,wordEnds,0,10);playTrack(track,token);});
  }catch(Exception e){android.util.Log.e("Phoenix","Creazione traccia",e);h.post(()->{if(active&&token==generation)fail("Impossibile preparare la traccia continua.");else deleteAudio(dir);});}},"Phoenix-WAV").start();
 }
 void playTrack(File track,int token){
  try{
   if(tts!=null){tts.shutdown();tts=null;}
   player=new MediaPlayer();player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
   player.setWakeMode(getApplicationContext(),PowerManager.PARTIAL_WAKE_LOCK);
   player.setDataSource(track.getAbsolutePath());
   player.setOnErrorListener((mp,what,extra)->{if(active&&token==generation)fail("Errore riproduzione audio: "+what+"/"+extra);return true;});
   player.setOnPreparedListener(mp->{if(!active||token!=generation||mp!=player)return;mp.setLooping(true);mp.start();if(wake!=null&&wake.isHeld())wake.release();lastPosition=-1;getSystemService(NotificationManager.class).notify(ID,note("10 parole · Audio continuo anche a schermo spento",true));trackProgress(token);});
   player.prepareAsync();
  }catch(Exception e){android.util.Log.e("Phoenix","Riproduzione",e);fail("Impossibile avviare la traccia audio.");}
 }
 void trackProgress(int token){
  if(!active||token!=generation||player==null)return;
  try{int pos=player.getCurrentPosition();android.content.SharedPreferences gp=getSharedPreferences("memory_game",0);
   int heard=gp.getInt("heard",0),count=0;
   if(lastPosition>=0&&pos<lastPosition-1000)count=10;
   else for(int end:wordEnds)if(pos>=end)count++;
   if(count>heard)gp.edit().putInt("heard",count).apply();
   lastPosition=pos;
   if(Math.max(heard,count)<10)h.postDelayed(()->trackProgress(token),250);
  }catch(IllegalStateException e){android.util.Log.w("Phoenix","Posizione audio",e);}
 }
 static void deleteAudio(File dir){if(dir==null)return;File[] files=dir.listFiles();if(files!=null)for(File file:files)file.delete();dir.delete();}
 public static class Stop extends BroadcastReceiver{public void onReceive(Context c,Intent i){c.stopService(new Intent(c,MemoryService.class));}}
 @Override public void onDestroy(){active=false;running=false;generation++;h.removeCallbacksAndMessages(null);if(player!=null){player.release();player=null;}deleteAudio(audioDir);if(tts!=null){tts.stop();tts.shutdown();tts=null;}if(wake!=null&&wake.isHeld())wake.release();stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();}
 @Override public IBinder onBind(Intent i){return null;}
}
