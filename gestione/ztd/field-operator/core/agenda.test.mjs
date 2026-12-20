import {reschedule} from './agenda.mjs';
function runTests(reschedule){
 const t=(id,start,end,kind="flex",status="pending",extra={})=>({id,start,end,kind,status,...extra});
 const base=[t("calls",480,540),t("field",540,660),t("lunch",720,840,"fixed"),t("follow",840,900),t("meeting",900,960,"fixed"),t("report",1080,1140)];
 let pass=0;const check=(x)=>{if(!x)throw Error("Test "+(pass+1)+" failed");pass++};
 const result=reschedule(base,{from:"field",delay:90,now:540});const at=(r,id)=>r.scheduled.find(t=>t.id===id);
 check(at(result,"calls").start===480);check(at(result,"lunch").start===720);check(at(result,"meeting").start===900);check(at(result,"field").start===960);check(at(result,"follow").start===1080);check(result.deferred.some(t=>t.id==="report"));check(base[1].start===540);
 let r=reschedule([t("done",480,540,"flex","done"),t("a",540,600),t("b",600,660,"flex","pending",{latest:660})],{from:"a",delay:30,now:540});check(at(r,"done").start===480);check(r.deferred[0].id==="b");
 r=reschedule([t("a",600,660),t("shop",660,690,"flex","pending",{earliest:850,latest:900})],{from:"a",delay:0,now:600});check(at(r,"shop").start===850);
 r=reschedule([t("a",600,660),t("active",610,680,"flex","active")],{from:"a",delay:0,now:600});check(at(r,"a").start===680);
 for(const [tasks,opt] of [[base,{from:"lunch",delay:15}],[base,{from:"field",delay:-1}],[[t("a",600,660),t("f",650,700,"fixed"),t("f2",680,720,"fixed")],{from:"a"}],[[t("a",600,660),t("a",660,720)],{from:"a"}]]){let failed=false;try{reschedule(tasks,opt)}catch{failed=true}check(failed)}
 check(result.scheduled.length+result.deferred.length===base.length);
 check(result.scheduled.every((a,i,arr)=>i===0||arr[i-1].end<=a.start));
 check(result.scheduled.every(a=>a.end-a.start===base.find(b=>b.id===a.id).end-base.find(b=>b.id===a.id).start));
 check(result.scheduled.every(a=>a.end<=1140));
 return pass;
}
console.log(`ZTD agenda: ${runTests(reschedule)} tests passed`);
