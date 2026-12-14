const browserTest=require('./browser.cjs');
browserTest(async page=>{
  await page.evaluate(()=>switchTab('history'));
  for(const size of [10,100,500]){
    const result=await page.evaluate(size=>{
      const data=Array.from({length:size},(_,i)=>sample(i));
      const times=[];
      for(let i=0;i<8;i++){
        state.history=structuredClone(data);
        const start=performance.now();
        renderHistoryScreen();
        void historyList.offsetHeight;
        if(i)times.push(+(performance.now()-start).toFixed(1));
      }
      return {size, times, median:[...times].sort((a,b)=>a-b)[3],nodes:historyList.querySelectorAll('*').length};
    },size);
    console.log(JSON.stringify(result));
  }
});
