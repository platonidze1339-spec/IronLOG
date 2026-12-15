const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
require('./browser.cjs')(async p=>{
  const result=await p.evaluate(()=>{
    const ex=state.program[0].exercises[0];
    const make=(i,name,sets)=>({id:'day'+i,date:'2026-02-0'+i,createdAt:10-i,exercises:[{exId:ex.id,name,sets}]});
    const empty={weight:'',reps:'',done:false};
    const warm={weight:'20',reps:'10',isWarmup:true};
    const done={weight:'60',reps:'8',done:true};
    state.history=[
      make(3,'Второе имя',[empty,warm,done,{...done,weight:'100',done:false}]),
      make(1,'Старое имя',[warm,empty,{weight:'55',reps:8}]),
      make(2,'Старое имя',[empty,{weight:'',reps:9}])
    ];
    switchTab('progress');
    const points=progressChartInstance.data.datasets[0].data;
    const unique=historyStats(awardData).find(a=>a.label==='Разные упражнения').value;
    switchTab('program');
    return [ex.name,points,unique,state.history.reduce((n,w)=>n+workoutTotals(w).sets,0)];
  });
  assert.deepEqual(result.slice(1),[[55,null,60],1,3]);
  await p.click('#tab-program .export-csv');
  assert.equal(await p.locator('#csvMove option').count(),2);
  await p.selectOption('#csvMove',{label:result[0]});
  assert.match(await p.innerText('#csvCount'),/подходов — 5/);
  await p.uncheck('#csvWarm');
  assert.match(await p.innerText('#csvCount'),/подходов — 3/);
  const event=p.waitForEvent('download');
  await p.click('#csvSave');
  const csv=await fs.readFile(await (await event).path(),'utf8');
  const rows=csv.trim().split('\r\n').slice(1).map(s=>s.slice(1,-1).split('","'));
  assert.deepEqual(rows.map(r=>r[0]),['2026-02-01','2026-02-02','2026-02-03']);
  assert.deepEqual(rows.map(r=>r[5]),['55','','60']);
  assert(rows.every(r=>r[2]===result[0]&&r[4]==='1'&&r[8]==='0'));
  assert.equal(rows.reduce((total,r)=>total+Number(r[5])*Number(r[6]),0),920);
  assert(await p.evaluate(()=>{
    state.volumeWeekOffset=0;
    state.history=[sample(0)];switchTab('volume');
    const before=volumeChartInstance;
    state.history=[];renderVolumeScreen();
    return !!before && volumeChartInstance===null && !Chart.getChart('volumeChart');
  }));
  assert.deepEqual(await p.evaluate(()=>{
    const draft=state.drafts[state.activeDay];
    draft.exercises[0]={...draft.exercises[0],name:'Временная замена',exId:'swap-id'};
    const w=sample(1);
    w.exercises=[
      {name:'Раньше',exId:'swap-id',sets:[{weight:'42',reps:'8',done:true}]},
      {name:'Временная замена',exId:'unrelated',sets:[{weight:'90',reps:'8',done:true}]},
      {name:'Пропущено',exId:'skip',sets:[{weight:'11',reps:'10',done:false}]}
    ];
    state.history=[w];
    switchTab('progress');
    progressExerciseSelect.value='Временная замена';
    updateProgressChartAndPRs();
    return [progressChartInstance.data.datasets[0].data,[...historyStats(exerciseCatalog).names.values()].includes('Пропущено')];
  }),[[42],false]);
  console.log('OK export chronology, counts, renames, awards, chart cleanup');
});
