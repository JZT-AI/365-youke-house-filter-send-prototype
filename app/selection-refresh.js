// Local prototype only. Production reuse window N is pending confirmation.
(() => {
  const H=window.HousingDemo,storeKey='youke-shared-house-refresh-demo-v1';
  let jobs=[];try{jobs=JSON.parse(localStorage.getItem(storeKey)||'[]')}catch{}
  let windowMinutes=Number(localStorage.getItem('youke-refresh-window-demo')||5);
  const persist=()=>localStorage.setItem(storeKey,JSON.stringify(jobs));
  const latest=key=>jobs.filter(j=>j.key===key).at(-1);
  function begin(key,{manual=false,scenario='normal',index=0,delay}={}){
    const running=jobs.find(j=>j.key===key&&j.status==='pending');if(running){if(manual&&(!running.selectionWaitUntil||Date.now()>=running.selectionWaitUntil)){running.selectionWaitUntil=Date.now()+10000;running.selectionWaitNotified=false;persist()}return running;}
    const state=H.get(),house=state.houses.find(h=>h.key===key),now=Date.now(),external=state.refreshes.find(r=>r.key===key&&r.status==='processing');
    if(external){const j={id:'EXTERNAL-'+external.id,key,manual,status:'pending',created:external.created,due:now,externalRefreshId:external.id,...(manual?{selectionWaitUntil:now+10000}:{})};jobs.push(j);persist();return j;}
    const last=latest(key),latestAttemptUnconfirmed=last?.status==='done'&&last.outcome==='unconfirmed'&&last.finishedAt>=(house?.sourceCheckedAtMs||0);
    if(!manual&&windowMinutes>0&&!latestAttemptUnconfirmed&&house?.sourceCheckedAtMs&&now-house.sourceCheckedAtMs<=windowMinutes*60000)return {id:'fresh:'+key+':'+house.sourceCheckedAtMs,key,status:'done',outcome:'success',house:structuredClone(house),reused:true,finishedAt:house.sourceCheckedAtMs};
    const slow=['slow','lateDelisted'].includes(scenario),duration=delay??(slow?35000:scenario==='requestFail'?500:3000+index*800);
    const j={id:'REFRESH-'+now+'-'+Math.random().toString(36).slice(2,8),key,manual,scenario,index,status:'pending',created:now,due:now+(manual?Math.min(duration,10000):duration),...(manual?{selectionWaitUntil:now+10000}:{})};
    jobs.push(j);persist();return j;
  }
  function advance(){
    for(const j of jobs){if(j.status!=='pending')continue;
      const s=H.get(),h=s.houses.find(h=>h.key===j.key),external=j.externalRefreshId?s.refreshes.find(r=>r.id===j.externalRefreshId):null;
      const waiting=external?.status==='processing'||!j.externalRefreshId&&Date.now()<j.due;
      if(waiting){if(j.selectionWaitUntil&&Date.now()>=j.selectionWaitUntil&&!j.selectionWaitNotified){j.selectionWaitNotified=true;persist();window.dispatchEvent(new CustomEvent('selection-refresh-wait-ended',{detail:{job:j}}))}continue;}
      const fallback=['unknown','requestFail','updateFail'].includes(j.scenario)||j.scenario==='partial'&&j.index===0||j.manual&&j.scenario==='slow';
      j.outcome=j.externalRefreshId?(external?.status==='completed'?'success':'unconfirmed'):['delisted','lateDelisted'].includes(j.scenario)&&j.index===0?'delisted':fallback?'unconfirmed':h?'success':'unconfirmed';
      j.status='done';j.finishedAt=Date.now();
      if(h&&j.outcome==='delisted')h.status='下架';
      if(h&&j.outcome==='success'&&!j.externalRefreshId){if(j.scenario==='priceChange')h.price=Math.max(1,Number(h.price)-5);h.updatedAt=H.stamp();h.lastRefresh=h.updatedAt;h.sourceCheckedAtMs=j.finishedAt;}
      if(h)j.house=structuredClone(h);persist();window.dispatchEvent(new CustomEvent('shared-house-refresh-before-apply',{detail:{job:j}}));H.save(s);
      window.dispatchEvent(new CustomEvent('shared-house-refresh-completed',{detail:{job:j}}));
    }
  }
  const waitingForSelection=key=>{const j=jobs.find(j=>j.key===key&&j.status==='pending');return !!j&&Date.now()<(j.selectionWaitUntil||(j.manual?j.created+10000:0))};
  window.SelectionRefresh={begin,waitingForSelection,get:id=>jobs.find(j=>j.id===id),latest,jobs:()=>jobs,advance,windowMinutes:()=>windowMinutes,setWindow:n=>{windowMinutes=Math.max(0,Number(n)||0);localStorage.setItem('youke-refresh-window-demo',String(windowMinutes))},reset:()=>{jobs=[];persist()}};
  setInterval(advance,100);
})();
