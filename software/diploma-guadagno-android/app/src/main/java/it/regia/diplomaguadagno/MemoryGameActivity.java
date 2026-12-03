package it.regia.diplomaguadagno;

import android.app.*;
import android.content.*;
import android.os.*;
import android.graphics.*;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.util.*;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;

public class MemoryGameActivity extends Activity {
 LinearLayout root, choices, ordered; TextView timer, status; Button verify;
 final ArrayList<String> correct=new ArrayList<>(), shuffled=new ArrayList<>(), selected=new ArrayList<>();
 final Handler handler=new Handler(Looper.getMainLooper());
 long started; boolean won=false; String topic="", key="";
 final Runnable tick=new Runnable(){public void run(){if(!won&&timer!=null){timer.setText("Tempo: "+format(SystemClock.elapsedRealtime()-started));handler.postDelayed(this,200);}}};
 int dp(int n){return (int)(n*getResources().getDisplayMetrics().density+.5f);}
 TextView label(String t,int size){TextView v=new TextView(this);v.setText(t);v.setTextSize(size);v.setPadding(dp(6),dp(6),dp(6),dp(6));return v;}
 void btn(LinearLayout parent,String name,Runnable action){Button b=new Button(this);b.setAllCaps(false);b.setText(name);parent.addView(b);b.setOnClickListener(v->action.run());}
 String format(long ms){long sec=Math.max(0,ms)/1000;return String.format(Locale.ITALY,"%02d:%02d.%01d",sec/60,sec%60,(Math.max(0,ms)%1000)/100);}
 String fingerprint(String s){try{byte[] a=MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));StringBuilder b=new StringBuilder();for(byte x:a)b.append(String.format(Locale.ROOT,"%02x",x&255));return b.toString();}catch(Exception e){return Integer.toHexString(s.hashCode());}}
 @Override public void onCreate(Bundle state){super.onCreate(state);if(MemoryService.running)stopService(new Intent(this,MemoryService.class));
  ScrollView scroll=new ScrollView(this);root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(dp(16),dp(16),dp(16),dp(16));scroll.addView(root);setContentView(scroll);
  root.addView(label("PHOENIX · GIOCO DELLA MEMORIA",23));
  android.content.SharedPreferences p=getSharedPreferences("memory_game",0);
  try{JSONArray a=new JSONArray(p.getString("words","[]"));if(a.length()!=10||p.getInt("heard",0)<10)throw new Exception();topic=p.getString("title","");for(int i=0;i<10;i++)correct.add(a.getString(i));key=fingerprint(topic+"|"+a.toString());}
  catch(Exception e){root.addView(label("Completa almeno un giro di tutte e 10 le parole prima di giocare.",17));btn(root,"ASCOLTA DI NUOVO",()->{MemoryService.start(this);finish();});btn(root,"TORNA ALL'AGENDA",this::finish);return;}
  root.addView(label(topic,18));root.addView(label("Tocca le parole nell'ordine esatto in cui le hai ascoltate. Non viene mostrata la soluzione.",16));
  timer=label("",22);root.addView(timer);status=label("",16);root.addView(status);
  root.addView(label("IL TUO ORDINE",18));ordered=new LinearLayout(this);ordered.setOrientation(LinearLayout.VERTICAL);root.addView(ordered);
  btn(root,"Annulla ultima parola",()->{if(!won&&!selected.isEmpty()){selected.remove(selected.size()-1);render();}});
  root.addView(label("PAROLE MESCOLATE",18));choices=new LinearLayout(this);choices.setOrientation(LinearLayout.VERTICAL);root.addView(choices);
  verify=new Button(this);verify.setText("VERIFICA ORDINE");verify.setAllCaps(false);root.addView(verify);verify.setOnClickListener(v->check());
  btn(root,"Ricomincia il tentativo",()->{if(!won)begin();});btn(root,"TORNA ALL'AGENDA",this::finish);
  if(state!=null&&key.equals(state.getString("key"))&&!state.getBoolean("won")){ArrayList<String> sh=state.getStringArrayList("shuffled"),sel=state.getStringArrayList("selected");if(sh!=null&&sel!=null){shuffled.addAll(sh);selected.addAll(sel);started=state.getLong("started",SystemClock.elapsedRealtime());render();handler.post(tick);return;}}
  begin();
 }
 void begin(){won=false;selected.clear();shuffled.clear();shuffled.addAll(correct);do{Collections.shuffle(shuffled);}while(shuffled.equals(correct));started=SystemClock.elapsedRealtime();status.setText("Seleziona 10 parole.");render();handler.removeCallbacks(tick);handler.post(tick);}
 void render(){ordered.removeAllViews();choices.removeAllViews();for(int i=0;i<selected.size();i++)ordered.addView(label((i+1)+". "+selected.get(i),17));for(String w:shuffled){if(selected.contains(w))continue;btn(choices,w,()->{if(!won&&selected.size()<10){selected.add(w);render();}});}verify.setEnabled(!won&&selected.size()==10);status.setText(selected.size()+"/10 parole inserite");}
 void check(){if(won||selected.size()!=10)return;long elapsed=SystemClock.elapsedRealtime()-started;int matches=0;for(int i=0;i<10;i++)if(correct.get(i).equals(selected.get(i)))matches++;
  android.content.SharedPreferences p=getSharedPreferences("memory_game",0);int attempts=p.getInt(key+"_attempts",0)+1;
  p.edit().putInt(key+"_attempts",attempts).putLong(key+"_last_attempt",elapsed).apply();
  if(matches!=10){status.setText(matches+"/10 posizioni corrette. Riprova: nessuna soluzione svelata.");new AlertDialog.Builder(this).setTitle("Riprova").setMessage(matches+"/10 posizioni corrette. Tempo: "+format(elapsed)).setPositiveButton("Nuovo tentativo",(d,w)->begin()).setNegativeButton("Correggi",null).show();return;}
  won=true;handler.removeCallbacks(tick);long now=System.currentTimeMillis(),last=p.getLong(key+"_last",-1),best=p.getLong(key+"_best",-1),lastDate=p.getLong(key+"_date",0);long record=best<0?elapsed:Math.min(best,elapsed);
  p.edit().putLong(key+"_last",elapsed).putLong(key+"_best",record).putLong(key+"_date",now).apply();
  String delta=last<0?"Primo successo":elapsed==last?"Stesso tempo":elapsed<last?"Miglioramento: "+format(last-elapsed):"Più lento di "+format(elapsed-last);
  String interval=lastDate==0?"—":format(Math.max(0,now-lastDate));
  root.removeAllViews();TextView e=label("EUREKA!",42);e.setGravity(Gravity.CENTER);e.setTextColor(0xFFFFC107);root.addView(e);root.addView(new Trophy(this),new LinearLayout.LayoutParams(-1,dp(210)));root.addView(label("10/10 · Sequenza perfetta",22));root.addView(label("Tempo: "+format(elapsed)+"\nRecord: "+format(record)+"\n"+delta+"\nIntervallo dall'ultimo successo: "+interval+"\nTentativi totali: "+attempts,18));btn(root,"RIPROVA STESSA SEQUENZA",()->{recreate();});btn(root,"NUOVO ARGOMENTO · ASCOLTA",()->{MemoryService.start(this);finish();});btn(root,"TORNA ALL'AGENDA",this::finish);
 }
 @Override protected void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);out.putString("key",key);out.putStringArrayList("selected",selected);out.putStringArrayList("shuffled",shuffled);out.putLong("started",started);out.putBoolean("won",won);}
 @Override protected void onDestroy(){handler.removeCallbacksAndMessages(null);super.onDestroy();}
 static class Trophy extends View {Paint p=new Paint(3);Trophy(Context c){super(c);setContentDescription("Omino sorridente che alza una coppa dorata");}
  void line(Canvas c,float x,float y,float a,float b,int color){p.setColor(color);p.setStrokeWidth(7);p.setStrokeCap(Paint.Cap.ROUND);p.setStyle(Paint.Style.STROKE);c.drawLine(x,y,a,b,p);p.setStyle(Paint.Style.FILL);}
  @Override protected void onDraw(Canvas c){super.onDraw(c);c.save();float scale=Math.min(getWidth()/280f,getHeight()/210f);c.translate((getWidth()-280*scale)/2,(getHeight()-210*scale)/2);c.scale(scale,scale);
   int ink=0xFF81C784,gold=0xFFFFC107;p.setColor(ink);c.drawCircle(140,90,17,p);line(c,140,110,140,151,ink);line(c,140,121,103,63,ink);line(c,140,121,177,63,ink);line(c,140,151,116,194,ink);line(c,140,151,164,194,ink);
   p.setColor(gold);c.drawRoundRect(112,10,168,55,12,12,p);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(6);c.drawArc(93,17,125,49,80,240,false,p);c.drawArc(155,17,187,49,-100,240,false,p);p.setStyle(Paint.Style.FILL);c.drawRect(136,53,144,72,p);c.drawRoundRect(119,70,161,78,3,3,p);
   p.setColor(0xFF263238);c.drawCircle(134,87,2,p);c.drawCircle(146,87,2,p);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(2);c.drawArc(132,87,148,100,10,160,false,p);p.setStyle(Paint.Style.FILL);
   for(int i=0;i<9;i++){float x=24+i*29,y=21+(i%3)*15;p.setColor(i%2==0?gold:0xFF64B5F6);c.drawCircle(x,y,3,p);}c.restore();}
 }
}
