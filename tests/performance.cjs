const browserTest=require('./browser.cjs');
browserTest(async page=>console.log(await page.evaluate(()=>{
  function median(fn){
    const times=[];
    for(let i=0;i<8;i++){
      const start=performance.now();
      fn();
      if(i)times.push(performance.now()-start);
    }
    return +times.sort((a,b)=>a-b)[3].toFixed(2);
  }
  state.weightLog=Array.from({length:365},(_,i)=>({date:new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10),weight:70+i%5}));
  const weight=median(computeWeightSeriesWithAvg7);
  state.history=Array.from({length:500},(_,i)=>sample(i));
  const stats=median(()=>{renderStrength();renderAwards()});
  enterSession();
  const exercises=getActiveDraft().exercises.length;
  const card=median(()=>{toggleWarmup(0,0);void exerciseList.offsetHeight});
  return {version:IRONLOG_RELEASE.version,weight,stats,exercises,card};
})));
